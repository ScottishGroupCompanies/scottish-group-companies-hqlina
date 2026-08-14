"""Fail-closed Supabase user JWT validation for the HQ control boundary."""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from dataclasses import dataclass
from typing import Any
from urllib.parse import urlparse

import jwt
from jwt.algorithms import ECAlgorithm, RSAAlgorithm


ALLOWED_ALGORITHMS = {"RS256": RSAAlgorithm, "ES256": ECAlgorithm}
EXPECTED_KEY_TYPES = {"RS256": "RSA", "ES256": "EC"}
JWKS_CACHE_SECONDS = 60 * 60
_JWKS_CACHE: dict[str, tuple[dict[str, Any], float]] = {}


class SupabaseAuthError(Exception):
    def __init__(self, status_code: int, code: str):
        super().__init__(code)
        self.status_code = status_code
        self.code = code


@dataclass(frozen=True)
class SupabaseAuthConfig:
    project_url: str
    publishable_key: str

    @property
    def issuer(self) -> str:
        return f"{self.project_url}/auth/v1"

    @property
    def jwks_url(self) -> str:
        return f"{self.issuer}/.well-known/jwks.json"


def configured_auth(supabase_url: str, publishable_key: str) -> SupabaseAuthConfig | None:
    url = str(supabase_url or "").strip().rstrip("/")
    key = str(publishable_key or "").strip()
    if bool(url) != bool(key):
        raise SupabaseAuthError(503, "authentication_configuration_incomplete")
    if not url:
        return None
    parsed = urlparse(url)
    if parsed.scheme != "https" or not parsed.hostname or not parsed.hostname.endswith(".supabase.co"):
        raise SupabaseAuthError(503, "authentication_configuration_invalid")
    if not key.startswith("sb_publishable_"):
        raise SupabaseAuthError(503, "authentication_configuration_invalid")
    return SupabaseAuthConfig(project_url=url, publishable_key=key)


def bearer_token(authorization: str | None) -> str:
    if not authorization:
        raise SupabaseAuthError(401, "authentication_required")
    scheme, separator, token = authorization.partition(" ")
    if separator != " " or scheme.lower() != "bearer" or not token.strip():
        raise SupabaseAuthError(401, "invalid_authorization_header")
    return token.strip()


def _fetch_jwks(config: SupabaseAuthConfig) -> dict[str, Any]:
    cached = _JWKS_CACHE.get(config.jwks_url)
    if cached and time.time() - cached[1] < JWKS_CACHE_SECONDS:
        return cached[0]
    request = urllib.request.Request(
        config.jwks_url,
        headers={"apikey": config.publishable_key, "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            value = json.load(response)
    except (OSError, urllib.error.URLError, json.JSONDecodeError) as exc:
        raise SupabaseAuthError(503, "authentication_keys_unavailable") from exc
    if not isinstance(value, dict) or not isinstance(value.get("keys"), list):
        raise SupabaseAuthError(503, "authentication_keys_unavailable")
    _JWKS_CACHE[config.jwks_url] = (value, time.time())
    return value


def validate_user_jwt(
    token: str,
    config: SupabaseAuthConfig,
    *,
    jwks: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if token == config.publishable_key:
        raise SupabaseAuthError(401, "invalid_user_token")
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as exc:
        raise SupabaseAuthError(401, "invalid_user_token") from exc
    algorithm = header.get("alg")
    key_id = header.get("kid")
    if algorithm not in ALLOWED_ALGORITHMS or not key_id:
        raise SupabaseAuthError(401, "invalid_user_token")
    key_data = next(
        (key for key in (jwks or _fetch_jwks(config)).get("keys", []) if key.get("kid") == key_id),
        None,
    )
    if not key_data:
        raise SupabaseAuthError(401, "invalid_user_token")
    if (
        key_data.get("alg") != algorithm
        or key_data.get("kty") != EXPECTED_KEY_TYPES[algorithm]
        or key_data.get("use") != "sig"
    ):
        raise SupabaseAuthError(401, "invalid_user_token")
    try:
        public_key = ALLOWED_ALGORITHMS[algorithm].from_jwk(json.dumps(key_data))
        claims = jwt.decode(
            token,
            public_key,
            algorithms=[algorithm],
            audience="authenticated",
            issuer=config.issuer,
            options={"require": ["exp", "iat", "sub", "aud", "iss"]},
        )
    except jwt.ExpiredSignatureError as exc:
        raise SupabaseAuthError(401, "session_expired") from exc
    except jwt.PyJWTError as exc:
        raise SupabaseAuthError(401, "invalid_user_token") from exc
    if claims.get("role") != "authenticated" or not claims.get("sub"):
        raise SupabaseAuthError(403, "authenticated_user_required")
    return {"sub": claims["sub"], "role": claims["role"]}
