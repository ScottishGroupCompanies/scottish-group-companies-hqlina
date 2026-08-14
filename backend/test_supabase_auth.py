import json
import time
import unittest
from unittest.mock import patch

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from jwt.algorithms import RSAAlgorithm

import main
from control_policy import AUTHORIZED_SUBJECTS_ENV
from supabase_auth import SupabaseAuthError, bearer_token, configured_auth, validate_user_jwt


PROJECT_URL = "https://project-one.supabase.co"
PUBLISHABLE_KEY = "sb_publishable_public_test_value"


class SupabaseAuthTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        key = json.loads(RSAAlgorithm.to_jwk(cls.private_key.public_key()))
        key.update({"kid": "test-key", "alg": "RS256", "use": "sig"})
        cls.jwks = {"keys": [key]}
        cls.config = configured_auth(PROJECT_URL, PUBLISHABLE_KEY)

    def token(self, **overrides):
        now = int(time.time())
        claims = {
            "sub": "user-1", "role": "authenticated", "aud": "authenticated",
            "iss": f"{PROJECT_URL}/auth/v1", "iat": now - 1, "exp": now + 300,
        }
        claims.update(overrides)
        return jwt.encode(claims, self.private_key, algorithm="RS256", headers={"kid": "test-key"})

    def assert_code(self, code, callback):
        with self.assertRaises(SupabaseAuthError) as caught:
            callback()
        self.assertEqual(caught.exception.code, code)

    def test_missing_and_malformed_bearer_are_rejected(self):
        self.assert_code("authentication_required", lambda: bearer_token(None))
        self.assert_code("invalid_authorization_header", lambda: bearer_token("Token value"))

    def test_invalid_and_publishable_keys_are_not_user_tokens(self):
        self.assert_code("invalid_user_token", lambda: validate_user_jwt("not-a-jwt", self.config, jwks=self.jwks))
        self.assert_code("invalid_user_token", lambda: validate_user_jwt(PUBLISHABLE_KEY, self.config, jwks=self.jwks))

    def test_expired_token_is_rejected(self):
        self.assert_code("session_expired", lambda: validate_user_jwt(self.token(exp=int(time.time()) - 1), self.config, jwks=self.jwks))

    def test_foreign_project_token_is_rejected(self):
        self.assert_code("invalid_user_token", lambda: validate_user_jwt(self.token(iss="https://foreign.supabase.co/auth/v1"), self.config, jwks=self.jwks))

    def test_jwk_algorithm_type_and_use_must_match(self):
        for field, value in (("alg", "RS512"), ("kty", "oct"), ("use", "enc")):
            mismatched = {"keys": [{**self.jwks["keys"][0], field: value}]}
            with self.subTest(field=field):
                self.assert_code("invalid_user_token", lambda: validate_user_jwt(self.token(), self.config, jwks=mismatched))

    def test_valid_authenticated_user_is_accepted(self):
        self.assertEqual(validate_user_jwt(self.token(), self.config, jwks=self.jwks), {"sub": "user-1", "role": "authenticated"})

    def test_ambiguous_configuration_fails_closed(self):
        self.assert_code("authentication_configuration_incomplete", lambda: configured_auth(PROJECT_URL, ""))

    def test_local_token_cannot_bypass_supabase_mode(self):
        with patch.object(main, "SUPABASE_URL", PROJECT_URL), patch.object(main, "SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY):
            with self.assertRaises(main.HTTPException) as caught:
                main.require_control_auth(authorization=None, x_local_token="valid-local-token")
        self.assertEqual(caught.exception.status_code, 401)

    def test_valid_supabase_claims_pass_the_control_auth_boundary(self):
        with patch.object(main, "SUPABASE_URL", PROJECT_URL), patch.object(main, "SUPABASE_PUBLISHABLE_KEY", PUBLISHABLE_KEY), patch.object(main, "validate_user_jwt", return_value={"sub": "user-1", "role": "authenticated"}) as validator:
            claims = main.require_control_auth(authorization="Bearer valid-user-jwt", x_local_token=None)
        self.assertEqual(claims["sub"], "user-1")
        validator.assert_called_once()

    def test_authorized_and_unauthorized_valid_users_are_distinct(self):
        authorized = "11111111-1111-4111-8111-111111111111"
        with patch.dict(main.os.environ, {AUTHORIZED_SUBJECTS_ENV: authorized}, clear=False):
            policy = main.require_keyword_research_authorization(
                {"sub": authorized, "role": "authenticated"},
            )
            self.assertEqual(policy.risk_class, "read_only")
            with self.assertRaises(main.HTTPException) as caught:
                main.require_keyword_research_authorization({
                    "sub": "22222222-2222-4222-8222-222222222222",
                    "role": "authenticated",
                })
        self.assertEqual(caught.exception.status_code, 403)

    def test_missing_authorization_configuration_fails_closed(self):
        with patch.dict(main.os.environ, {}, clear=True):
            with self.assertRaises(main.HTTPException) as caught:
                main.require_keyword_research_authorization({
                    "sub": "11111111-1111-4111-8111-111111111111",
                    "role": "authenticated",
                })
        self.assertEqual(caught.exception.status_code, 503)

    def test_missing_all_authentication_is_rejected_in_local_mode(self):
        with patch.object(main, "SUPABASE_URL", ""), patch.object(main, "SUPABASE_PUBLISHABLE_KEY", ""), patch.object(main, "_local_token", return_value=None):
            with self.assertRaises(main.HTTPException) as caught:
                main.require_control_auth(authorization=None, x_local_token=None)
        self.assertEqual(caught.exception.status_code, 503)


if __name__ == "__main__":
    unittest.main()
