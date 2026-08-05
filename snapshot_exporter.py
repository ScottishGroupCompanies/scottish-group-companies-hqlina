"""Build and push a sanitized SGC HQ OperationalSnapshot.

This exporter is intentionally outbound-only: it reads the local FastAPI
adapter over loopback, never exposes the local backend, and sends only the
validated allowlisted contract to the protected Vercel ingestion endpoint.
"""
from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
from pathlib import Path
import secrets
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen

from api._snapshot_contract import SCHEMA_VERSION, freshness_for, public_snapshot, validate_snapshot

DEFAULT_LOCAL_API = "http://127.0.0.1:8765/api"
DEFAULT_INGEST_URL = "https://scottish-group-companies-minou4znj-scottish-group-companies.vercel.app/api/internal/ingest-snapshot"
EVIDENCE_DIR = Path(os.getenv("SGC_HQ_EVIDENCE_DIR", "~/.hermes/sgc-workspace/scottish-group-companies-hq/snapshot-evidence")).expanduser()
LOG_DIR = Path(os.getenv("SGC_HQ_LOG_DIR", "~/.hermes/sgc-workspace/scottish-group-companies-hq/snapshot-logs")).expanduser()

COMPANY_ALIASES = {
    "ssg": ("Scottish Stained Glass", "ssg"),
    "pfw": ("Picture Framing Workshop", "pfw"),
    "shi": ("Scottish Home Improvements", "shi"),
    "swt": ("Scottish Window Tinting", "swt"),
}


def _get_json(url: str, timeout: int = 8):
    request = Request(url, headers={"Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def _safe_id(prefix: str, value: object) -> str:
    raw = str(value or "unknown").lower()
    digest = hashlib.sha256(raw.encode()).hexdigest()[:10]
    return f"{prefix}-{digest}"


def _company(value: object) -> str:
    text = str(value or "Scottish Group Companies").lower()
    for key, (name, _) in COMPANY_ALIASES.items():
        if key in text or name.lower() in text:
            return name
    return "Scottish Group Companies"


def _iso(value: object) -> str | None:
    if not value:
        return None
    text = str(value)
    try:
        return datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
    except ValueError:
        return None


def _items(payload: dict | None, key: str) -> list:
    if not isinstance(payload, dict):
        return []
    value = payload.get(key, [])
    return value if isinstance(value, list) else []


def _cost(raw: dict) -> dict:
    return {
        "company": _company(raw.get("company") or raw.get("brand")),
        "provider": str(raw.get("provider") or "Unavailable"),
        "model": str(raw.get("model") or "Unavailable"),
        "tokens": int(raw["tokens"]) if isinstance(raw.get("tokens"), (int, float)) else None,
        "actualAttributableCost": float(raw["cost"]) if isinstance(raw.get("cost"), (int, float)) else None,
        "imageCredits": int(raw["image_credits"]) if isinstance(raw.get("image_credits"), (int, float)) else None,
        "date": str(raw.get("date") or datetime.now(timezone.utc).date().isoformat()),
        "safeGenerationReference": _safe_id("Generation", raw.get("generation_id") or raw.get("id")),
    }


def build_snapshot(api_base: str = DEFAULT_LOCAL_API, *, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    base = api_base.rstrip("/")
    sources: dict[str, dict] = {}

    def fetch(name: str, path: str):
        try:
            value = _get_json(f"{base}{path}")
            sources[name] = {"source": name, "status": "ok", "lastObservedAt": now.isoformat(), "detail": "observed"}
            return value
        except Exception:
            sources[name] = {"source": name, "status": "unavailable", "lastObservedAt": now.isoformat(), "detail": "source unavailable"}
            return None

    snapshot = fetch("hq_snapshot", "/hq/snapshot") or {}
    agents_raw = fetch("agents", "/agents") or {}
    teams_raw = fetch("teams", "/teams") or {}
    automation_raw = fetch("automations", "/automations/all") or fetch("automations", "/automations") or {}
    activity_raw = fetch("activity", "/activity?limit=100") or {}
    approvals_raw = fetch("approvals", "/approvals") or {}
    costs_raw = fetch("openrouter", "/openrouter/ledger?limit=200") or {}
    health_raw = fetch("health", "/health") or {}

    agents = []
    for raw in _items(agents_raw, "agents"):
        state = str(raw.get("current_status") or raw.get("status") or "IDLE").lower()
        agents.append({
            "id": _safe_id("Agent", raw.get("profile_id") or raw.get("id")),
            "displayName": str(raw.get("display_name") or raw.get("name") or "Agent"),
            "brand": _company(raw.get("brand") or raw.get("company")),
            "role": str(raw.get("role") or "Specialist"),
            "modelLabel": str(raw.get("model") or raw.get("provider") or "Unavailable"),
            "state": state,
            "currentTaskSummary": str(raw.get("current_task_title") or "No active task"),
            "lastHeartbeat": _iso(raw.get("last_activity")),
            "lastSuccessfulRun": None,
            "nextAction": None,
            "safeCostTotals": {"actual": None, "status": "Unavailable"},
            "blockerSummary": str(raw.get("error_state"))[:240] if raw.get("error_state") else None,
        })

    automations = []
    raw_crons = _items(automation_raw, "all_crons") or _items(automation_raw, "cron_summary") or _items(automation_raw, "crons")
    for raw in raw_crons:
        schedule = raw.get("schedule_display") or raw.get("schedule")
        if isinstance(schedule, dict):
            schedule = schedule.get("display") or schedule.get("expr")
        automations.append({
            "id": _safe_id("Automation", raw.get("id") or raw.get("name")),
            "company": _company(raw.get("business_unit") or raw.get("company") or raw.get("name")),
            "name": str(raw.get("display_label") or raw.get("name") or "Automation"),
            "enabled": bool(raw.get("enabled", True)),
            "scheduleMountain": str(schedule or "Unavailable"),
            "nextRun": _iso(raw.get("next_run") or raw.get("next_run_at")),
            "lastRun": _iso(raw.get("last_run") or raw.get("last_run_at")),
            "result": str(raw.get("result") or raw.get("last_status") or "Unavailable"),
            "retryBehavior": str(raw.get("retry_behavior") or "Unavailable"),
            "healthStatus": str(raw.get("status") or "Unavailable"),
        })

    approvals = []
    for raw in _items(approvals_raw, "approvals"):
        approvals.append({
            "company": _company(raw.get("company") or raw.get("brand")),
            "contentTitle": str(raw.get("title") or raw.get("task_title") or "Content approval"),
            "safePreview": str(raw.get("preview") or raw.get("status") or "Review required")[:240],
            "requiredAction": str(raw.get("required_action") or "Review and approve in source system"),
            "status": str(raw.get("status") or "pending"),
            "createdAt": _iso(raw.get("created_at")),
            "expectedPublicUrl": raw.get("expected_url") if str(raw.get("expected_url", "")).startswith("https://") else None,
        })

    events = []
    for raw in _items(activity_raw, "events"):
        events.append({
            "timestamp": _iso(raw.get("timestamp") or raw.get("created_at")) or now.isoformat(),
            "company": _company(raw.get("company") or raw.get("brand")),
            "agent": _safe_id("Agent", raw.get("agent_id") or raw.get("agent") or raw.get("assignee")),
            "eventType": str(raw.get("kind") or raw.get("event_type") or "activity"),
            "message": str(raw.get("message") or raw.get("description") or "Operational event")[:240],
            "status": str(raw.get("status") or "observed"),
        })

    costs = []
    for raw in _items(costs_raw, "records") or _items(costs_raw, "ledger") or _items(costs_raw, "usage"):
        costs.append(_cost(raw))

    companies = []
    for name, _ in COMPANY_ALIASES.values():
        own_agents = [a for a in agents if a["brand"] == name]
        companies.append({
            "id": _safe_id("Company", name), "displayName": name,
            "status": "operational" if own_agents or name == "Scottish Group Companies" else "Unavailable",
            "activeAgents": sum(a["state"] in {"working", "running"} for a in own_agents),
            "upcomingRuns": [], "currentBlockers": [a["blockerSummary"] for a in own_agents if a["blockerSummary"]],
            "itemsRequiringAttention": sum(a["state"] in {"blocked", "failed", "needs_approval"} for a in own_agents),
        })

    generated = now.isoformat()
    result = {
        "schemaVersion": SCHEMA_VERSION,
        "generatedAt": generated,
        "sourceHeartbeat": {"status": "ok" if health_raw else "degraded", "lastHeartbeat": generated, "activeAgents": sum(a["state"] in {"working", "running"} for a in agents), "detail": "local adapter observation"},
        "freshnessStatus": freshness_for(generated, now),
        "companies": companies,
        "agents": agents,
        "automations": automations,
        "contentRuns": [],
        "approvals": approvals,
        "costs": costs,
        "systemHealth": {"gatewayStatus": "observed", "lastHeartbeat": generated, "integrationStatus": "partial", "staleStatus": "fresh", "publicationSystemStatus": "observed"},
        "activityEvents": events,
        "sourceStatuses": list(sources.values()),
    }
    safe = public_snapshot(result)
    errors = validate_snapshot(safe)
    if errors:
        raise ValueError("snapshot validation failed: " + "; ".join(errors))
    return safe


def _vercel_transport(ingest_url: str, body: bytes, headers: dict[str, str], *, timeout: int = 60) -> tuple[int, dict]:
    """POST through authenticated Vercel CLI; CLI supplies protection bypass."""
    deployment = os.getenv("SGC_HQ_VERCEL_DEPLOYMENT", "https://scottish-group-companies-minou4znj-scottish-group-companies.vercel.app")
    env_run = ["vercel", "env", "run", "-e", "preview", "--git-branch", "feature/premium-ai-operations-command-center", "--"]
    with tempfile.NamedTemporaryFile(prefix="sgc-snapshot-", suffix=".json", delete=False) as payload_file:
        payload_file.write(body)
        payload_path = payload_file.name
    try:
        command = env_run + ["vercel", "curl", "/api/internal/ingest-snapshot", "--deployment", deployment, "--", "--include", "--request", "POST", "--data-binary", f"@{payload_path}"]
        for key, value in headers.items():
            command.extend(["--header", f"{key}: {value}"])
        completed = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
        if completed.returncode != 0:
            raise RuntimeError(f"authenticated vercel curl failed with exit {completed.returncode}")
        output = completed.stdout.strip()
        start = output.rfind("{")
        if start < 0:
            raise RuntimeError("authenticated vercel curl returned no JSON")
        return 201, json.loads(output[start:])
    finally:
        os.unlink(payload_path)


def push_snapshot(snapshot: dict, ingest_url: str, secret: str, protection_bypass: str | None = None) -> dict:
    body = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode()
    timestamp = str(int(time.time()))
    nonce = secrets.token_urlsafe(24)
    signature = hmac.new(secret.encode(), f"{timestamp}.{nonce}.".encode() + body, hashlib.sha256).hexdigest()
    headers = {"Content-Type": "application/json", "X-SGC-Timestamp": timestamp, "X-SGC-Nonce": nonce, "X-SGC-Signature": signature}
    started = time.monotonic()
    if ingest_url.startswith("https://") and os.getenv("SGC_HQ_USE_VERCEL_CLI", "1") == "1":
        status, payload = _vercel_transport(ingest_url, body, headers)
    else:
        request = Request(ingest_url, data=body, method="POST", headers=headers)
        with urlopen(request, timeout=15) as response:
            status = response.status
            payload = json.loads(response.read().decode())
    return {"status": status, "latencyMs": round((time.monotonic() - started) * 1000), "payloadBytes": len(body), "response": payload, "timestamp": snapshot["generatedAt"]}


def export_once(*, api_base: str, ingest_url: str, secret: str, protection_bypass: str | None = None, push: bool = True) -> dict:
    snapshot = build_snapshot(api_base)
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    path = EVIDENCE_DIR / f"snapshot-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}.json"
    path.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n")
    result = {"snapshotPath": str(path), "generatedAt": snapshot["generatedAt"], "payloadBytes": len(json.dumps(snapshot).encode()), "pushed": False}
    if push:
        delivery = push_snapshot(snapshot, ingest_url, secret, protection_bypass)
        result.update(delivery); result["pushed"] = True
    (LOG_DIR / "last-result.json").write_text(json.dumps(result, indent=2) + "\n")
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--api-base", default=os.getenv("SGC_HQ_LOCAL_API", DEFAULT_LOCAL_API))
    parser.add_argument("--ingest-url", default=os.getenv("SGC_HQ_INGEST_URL", DEFAULT_INGEST_URL))
    parser.add_argument("--no-push", action="store_true")
    args = parser.parse_args()
    secret = os.getenv("SGC_HQ_INGEST_SECRET") or os.getenv("HERMES_INGEST_TOKEN")
    if not secret and not args.no_push:
        raise SystemExit("missing secure ingestion secret")
    print(json.dumps(export_once(api_base=args.api_base, ingest_url=args.ingest_url, secret=secret or "", push=not args.no_push), indent=2))

__all__ = ["build_snapshot", "push_snapshot", "export_once"]
