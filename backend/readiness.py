"""Non-sensitive liveness and readiness checks for the control backend."""
from __future__ import annotations

import os
import plistlib
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Callable

from production_config import RuntimePaths, validate_authorized_subjects
from supabase_auth import SupabaseAuthError, configured_auth


def _launchd_gateway_supervised(
    *,
    home: Path,
    runner: Callable[..., subprocess.CompletedProcess[str]] = subprocess.run,
) -> bool:
    service_file = home / "Library" / "LaunchAgents" / "ai.hermes.gateway.plist"
    try:
        with service_file.open("rb") as stream:
            label = plistlib.load(stream).get("Label")
        if label != "ai.hermes.gateway":
            return False
        result = runner(
            ["/bin/launchctl", "print", f"gui/{os.getuid()}/{label}"],
            capture_output=True,
            text=True,
            timeout=3,
            check=False,
        )
    except (OSError, plistlib.InvalidFileException, subprocess.SubprocessError):
        return False
    output = f"{result.stdout}\n{result.stderr}".lower()
    return result.returncode == 0 and "state = running" in output and "pid =" in output


def gateway_supervised(hermes_root: Path) -> bool:
    if sys.platform == "darwin":
        return _launchd_gateway_supervised(home=Path.home())
    executable = hermes_root / "venv" / "bin" / "hermes"
    if not executable.is_file():
        return False
    try:
        result = subprocess.run(
            [str(executable), "gateway", "status"],
            capture_output=True,
            text=True,
            timeout=4,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    output = f"{result.stdout}\n{result.stderr}".lower()
    return result.returncode == 0 and "not running" not in output and "running" in output


def _kanban_accessible(path: Path) -> bool:
    if not path.is_file():
        return False
    try:
        with sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=2) as connection:
            connection.execute("SELECT 1").fetchone()
        return True
    except sqlite3.Error:
        return False


def readiness_status(
    paths: RuntimePaths,
    *,
    supabase_url: str,
    supabase_publishable_key: str,
    authorized_subjects: str,
    gateway_check: Callable[[Path], bool] = gateway_supervised,
) -> tuple[bool, dict[str, str]]:
    checks = {
        "process": "ready",
        "kanban": "ready" if _kanban_accessible(paths.kanban_db) else "unavailable",
        "profile": "ready" if (paths.profile_dir / "profile.yaml").is_file() else "unavailable",
        "workspace": "ready" if paths.workspace_dir.is_dir() else "unavailable",
        "gateway": "ready" if gateway_check(paths.hermes_root) else "unavailable",
    }
    try:
        auth = configured_auth(supabase_url, supabase_publishable_key)
        checks["authentication"] = "ready" if auth is not None else "unavailable"
    except SupabaseAuthError:
        checks["authentication"] = "unavailable"
    try:
        validate_authorized_subjects(authorized_subjects)
        checks["authorization"] = "ready"
    except (ValueError, AttributeError):
        checks["authorization"] = "unavailable"
    return all(value == "ready" for value in checks.values()), checks
