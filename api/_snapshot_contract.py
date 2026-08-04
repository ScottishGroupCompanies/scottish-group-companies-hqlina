"""Public OperationalSnapshot contract and fail-closed validation.

This module is deliberately dependency-free so it can run in a Vercel Python
function and in the local Hermes exporter. Only fields declared here are
accepted into the public boundary.
"""
from __future__ import annotations

from datetime import datetime, timezone
import json
import re
from typing import Any

SCHEMA_VERSION = "1.0"
MAX_SNAPSHOT_BYTES = 512 * 1024

TOP_LEVEL_FIELDS = {
    "schemaVersion", "generatedAt", "sourceHeartbeat", "freshnessStatus",
    "companies", "agents", "automations", "contentRuns", "approvals",
    "costs", "systemHealth", "activityEvents", "sourceStatuses",
}
REQUIRED_TOP_LEVEL = TOP_LEVEL_FIELDS
FORBIDDEN_PATTERNS = (
    re.compile(r"(?:/Users/|/home/|/root/|/tmp/|/var/folders/|~[/\\])", re.I),
    re.compile(r"(?:localhost|127\.0\.0\.1|0\.0\.0\.0|192\.168\.|10\.|172\.(?:1[6-9]|2\d|3[01])\.)", re.I),
    re.compile(r"(?:authorization|api[_-]?key|application[_-]?password|password|secret|token|cookie|bearer)", re.I),
    re.compile(r"(?:BEGIN (?:RSA|OPENSSH|EC) PRIVATE KEY|ghp_[A-Za-z0-9_]+|sk-[A-Za-z0-9_-]{20,})", re.I),
)

# Public field allowlists. Unknown nested fields are dropped by the exporter
# and rejected by server-side validation if they arrive at ingestion.
FIELD_ALLOWLISTS = {
    "companies": {"id", "displayName", "status", "activeAgents", "upcomingRuns", "currentBlockers", "itemsRequiringAttention"},
    "agents": {"id", "displayName", "brand", "role", "modelLabel", "state", "currentTaskSummary", "lastHeartbeat", "lastSuccessfulRun", "nextAction", "safeCostTotals", "blockerSummary"},
    "automations": {"id", "company", "name", "enabled", "scheduleMountain", "nextRun", "lastRun", "result", "retryBehavior", "healthStatus"},
    "contentRuns": {"company", "runId", "articleTitle", "slug", "workflowStage", "status", "seoBriefStatus", "imageStatus", "publicationDestination", "publicUrl", "approvalRequired", "attributableCost"},
    "approvals": {"company", "contentTitle", "safePreview", "requiredAction", "status", "createdAt", "expectedPublicUrl"},
    "costs": {"company", "provider", "model", "tokens", "actualAttributableCost", "imageCredits", "date", "safeGenerationReference"},
    "systemHealth": {"gatewayStatus", "lastHeartbeat", "integrationStatus", "staleStatus", "publicationSystemStatus"},
    "activityEvents": {"timestamp", "company", "agent", "eventType", "message", "status"},
    "sourceStatuses": {"source", "status", "lastObservedAt", "detail"},
}


def _strings(value: Any):
    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for key, item in value.items():
            yield from _strings(key)
            yield from _strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from _strings(item)


def forbidden_findings(snapshot: Any) -> list[str]:
    findings: list[str] = []
    for value in _strings(snapshot):
        for pattern in FORBIDDEN_PATTERNS:
            if pattern.search(value):
                findings.append(pattern.pattern)
                break
    return sorted(set(findings))


def _is_iso(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
        return True
    except ValueError:
        return False


def validate_snapshot(snapshot: Any, *, max_bytes: int = MAX_SNAPSHOT_BYTES) -> list[str]:
    errors: list[str] = []
    if not isinstance(snapshot, dict):
        return ["snapshot must be an object"]
    try:
        encoded = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")).encode()
        if len(encoded) > max_bytes:
            errors.append("snapshot exceeds maximum payload size")
    except (TypeError, ValueError):
        errors.append("snapshot is not JSON serializable")
    missing = sorted(REQUIRED_TOP_LEVEL - set(snapshot))
    unknown = sorted(set(snapshot) - TOP_LEVEL_FIELDS)
    if missing:
        errors.append("missing top-level fields: " + ",".join(missing))
    if unknown:
        errors.append("unknown top-level fields: " + ",".join(unknown))
    if snapshot.get("schemaVersion") != SCHEMA_VERSION:
        errors.append("unsupported schemaVersion")
    if not _is_iso(snapshot.get("generatedAt")):
        errors.append("generatedAt must be an ISO timestamp")
    if snapshot.get("freshnessStatus") not in {"LIVE", "STALE", "UNAVAILABLE"}:
        errors.append("invalid freshnessStatus")
    for field in TOP_LEVEL_FIELDS - {"schemaVersion", "generatedAt", "sourceHeartbeat", "freshnessStatus", "systemHealth"}:
        if not isinstance(snapshot.get(field), list):
            errors.append(f"{field} must be an array")
    if not isinstance(snapshot.get("sourceHeartbeat"), dict):
        errors.append("sourceHeartbeat must be an object")
    elif set(snapshot["sourceHeartbeat"]) - {"status", "lastHeartbeat", "activeAgents", "detail"}:
        errors.append("sourceHeartbeat has forbidden fields")
    if not isinstance(snapshot.get("systemHealth"), dict):
        errors.append("systemHealth must be an object")
    elif set(snapshot["systemHealth"]) - FIELD_ALLOWLISTS["systemHealth"]:
        errors.append("systemHealth has forbidden fields")
    for collection, allowed in FIELD_ALLOWLISTS.items():
        if collection == "systemHealth":
            continue
        for index, item in enumerate(snapshot.get(collection, [])):
            if not isinstance(item, dict):
                errors.append(f"{collection}[{index}] must be an object")
                continue
            extra = sorted(set(item) - allowed)
            if extra:
                errors.append(f"{collection}[{index}] has forbidden fields: {','.join(extra)}")
    findings = forbidden_findings(snapshot)
    if findings:
        errors.append("forbidden content detected")
    return errors


def public_snapshot(snapshot: dict[str, Any]) -> dict[str, Any]:
    """Return an allowlisted copy; never mutate the caller's object."""
    result: dict[str, Any] = {}
    for field in TOP_LEVEL_FIELDS:
        value = snapshot.get(field)
        if field in FIELD_ALLOWLISTS and field != "systemHealth" and isinstance(value, list):
            result[field] = [
                {key: item[key] for key in FIELD_ALLOWLISTS[field] if key in item}
                for item in value if isinstance(item, dict)
            ]
        elif field in {"sourceHeartbeat", "systemHealth"} and isinstance(value, dict):
            allowed = {"status", "lastHeartbeat", "activeAgents", "detail"} if field == "sourceHeartbeat" else {"gatewayStatus", "lastHeartbeat", "integrationStatus", "staleStatus", "publicationSystemStatus"}
            result[field] = {key: value[key] for key in allowed if key in value}
        else:
            result[field] = value
    return result


def freshness_for(generated_at: str, now: datetime | None = None) -> str:
    now = now or datetime.now(timezone.utc)
    try:
        stamp = datetime.fromisoformat(generated_at.replace("Z", "+00:00"))
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=timezone.utc)
        age_seconds = max(0, (now - stamp.astimezone(timezone.utc)).total_seconds())
    except (TypeError, ValueError):
        return "UNAVAILABLE"
    if age_seconds <= 600:
        return "LIVE"
    if age_seconds <= 3600:
        return "STALE"
    return "UNAVAILABLE"


def validate_json_bytes(raw: bytes) -> tuple[dict[str, Any] | None, list[str]]:
    if len(raw) > MAX_SNAPSHOT_BYTES:
        return None, ["snapshot exceeds maximum payload size"]
    try:
        value = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        return None, ["invalid JSON"]
    errors = validate_snapshot(value)
    return (value if not errors else None), errors
