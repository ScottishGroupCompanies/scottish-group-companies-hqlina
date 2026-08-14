"""Fail-closed production configuration for the SGC HQ control backend."""
from __future__ import annotations

import os
import sqlite3
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlparse
from uuid import UUID

from supabase_auth import SupabaseAuthError, configured_auth


PRODUCTION_ENV = "production"
ENVIRONMENT_ENV = "SGC_HQ_ENV"
ALLOWED_ORIGINS_ENV = "SGC_HQ_ALLOWED_ORIGINS"
AUTHORIZED_SUBJECTS_ENV = "HQ_CONTROL_AUTHORIZED_SUBJECTS"

LOCAL_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)
CORS_METHODS = ("POST", "OPTIONS")
CORS_HEADERS = (
    "Authorization",
    "Content-Type",
    "Idempotency-Key",
    "X-Client-Request-ID",
)


class ProductionConfigurationError(RuntimeError):
    """Raised without secret values when production configuration is invalid."""

    def __init__(self, errors: list[str]):
        super().__init__("production_configuration_invalid")
        self.errors = tuple(errors)


@dataclass(frozen=True)
class RuntimePaths:
    kanban_db: Path
    profile_dir: Path
    workspace_dir: Path
    hermes_root: Path


def is_production(environment: dict[str, str] | None = None) -> bool:
    values = environment if environment is not None else os.environ
    return str(values.get(ENVIRONMENT_ENV, "development")).strip().lower() == PRODUCTION_ENV


def parse_allowed_origins(raw: str, *, production: bool) -> tuple[str, ...]:
    values = tuple(dict.fromkeys(item.strip().rstrip("/") for item in str(raw or "").split(",") if item.strip()))
    if not values:
        if production:
            raise ValueError("allowed_origins_missing")
        return LOCAL_ORIGINS
    for value in values:
        parsed = urlparse(value)
        try:
            parsed.port
        except ValueError as exc:
            raise ValueError("allowed_origin_invalid") from exc
        if (
            "*" in value
            or parsed.username
            or parsed.password
            or parsed.path not in ("", "/")
            or parsed.params
            or parsed.query
            or parsed.fragment
        ):
            raise ValueError("allowed_origin_invalid")
        if production:
            if parsed.scheme != "https" or not parsed.hostname:
                raise ValueError("allowed_origin_invalid")
        elif parsed.scheme not in {"http", "https"} or not parsed.hostname:
            raise ValueError("allowed_origin_invalid")
    return values


def validate_authorized_subjects(raw: str) -> None:
    values = [item.strip() for item in str(raw or "").split(",") if item.strip()]
    if not values:
        raise ValueError("authorized_subjects_missing")
    for value in values:
        UUID(value)


def cors_origins(environment: dict[str, str] | None = None) -> tuple[str, ...]:
    values = environment if environment is not None else os.environ
    return parse_allowed_origins(values.get(ALLOWED_ORIGINS_ENV, ""), production=is_production(values))


def _kanban_available(path: Path) -> bool:
    if not path.is_file():
        return False
    try:
        with sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=2) as connection:
            connection.execute("SELECT 1").fetchone()
        return True
    except sqlite3.Error:
        return False


def validate_production_configuration(
    paths: RuntimePaths,
    environment: dict[str, str] | None = None,
) -> None:
    values = environment if environment is not None else os.environ
    if not is_production(values):
        return
    errors: list[str] = []
    try:
        configured_auth(values.get("SUPABASE_URL", ""), values.get("SUPABASE_PUBLISHABLE_KEY", ""))
        if not values.get("SUPABASE_URL") or not values.get("SUPABASE_PUBLISHABLE_KEY"):
            errors.append("supabase_auth_missing")
    except SupabaseAuthError:
        errors.append("supabase_auth_invalid")
    try:
        validate_authorized_subjects(values.get(AUTHORIZED_SUBJECTS_ENV, ""))
    except (ValueError, AttributeError):
        errors.append("authorized_subjects_invalid")
    try:
        parse_allowed_origins(values.get(ALLOWED_ORIGINS_ENV, ""), production=True)
    except ValueError:
        errors.append("allowed_origins_invalid")
    if not _kanban_available(paths.kanban_db):
        errors.append("kanban_unavailable")
    if not (paths.profile_dir / "profile.yaml").is_file():
        errors.append("profile_unavailable")
    if not paths.workspace_dir.is_dir() or not os.access(paths.workspace_dir, os.R_OK | os.W_OK):
        errors.append("workspace_unavailable")
    hermes_executable = paths.hermes_root / "venv" / "bin" / "hermes"
    if not hermes_executable.is_file() or not os.access(hermes_executable, os.X_OK):
        errors.append("hermes_runtime_unavailable")
    if errors:
        raise ProductionConfigurationError(errors)
