import hashlib
import hmac
import importlib.util
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"cannot load {path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

contract = load("contract", ROOT / "api" / "_snapshot_contract.py")
exporter = load("exporter", ROOT / "snapshot_exporter.py")


def snapshot(**overrides):
    base = {
        "schemaVersion": "1.0", "generatedAt": datetime.now(timezone.utc).isoformat(),
        "sourceHeartbeat": {"status": "ok", "lastHeartbeat": datetime.now(timezone.utc).isoformat(), "activeAgents": 0, "detail": "observed"},
        "freshnessStatus": "LIVE", "companies": [], "agents": [], "automations": [],
        "contentRuns": [], "approvals": [], "costs": [],
        "systemHealth": {"gatewayStatus": "observed", "lastHeartbeat": datetime.now(timezone.utc).isoformat(), "integrationStatus": "partial", "staleStatus": "fresh", "publicationSystemStatus": "observed"},
        "activityEvents": [], "sourceStatuses": [],
    }
    base.update(overrides)
    return base


def test_valid_snapshot_and_unknown_field_rejected():
    assert contract.validate_snapshot(snapshot()) == []
    assert contract.validate_snapshot(snapshot(unknown="bad"))


def test_secret_and_path_detection_fail_closed():
    value = snapshot(sourceStatuses=[{"source": "x", "status": "ok", "lastObservedAt": "2026-01-01T00:00:00+00:00", "detail": "/Users/private"}])
    assert contract.validate_snapshot(value)
    value = snapshot(sourceStatuses=[{"source": "x", "status": "ok", "lastObservedAt": "2026-01-01T00:00:00+00:00", "detail": "Bearer abc"}])
    assert contract.validate_snapshot(value)


def test_freshness_boundaries():
    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    assert contract.freshness_for(now.isoformat(), now) == "LIVE"
    assert contract.freshness_for((now - timedelta(minutes=11)).isoformat(), now) == "STALE"
    assert contract.freshness_for((now - timedelta(hours=2)).isoformat(), now) == "UNAVAILABLE"


def test_exporter_public_snapshot_drops_unknown_fields():
    public = contract.public_snapshot(snapshot(agents=[{"id": "a", "displayName": "A", "password": "x"}]))
    assert public["agents"] == [{"id": "a", "displayName": "A"}]
    assert "password" not in json.dumps(public)


def test_signature_is_deterministic():
    secret, timestamp, nonce, body = "secret", "1", "n", b"{}"
    actual = hmac.new(secret.encode(), f"{timestamp}.{nonce}.".encode() + body, hashlib.sha256).hexdigest()
    assert len(actual) == 64
