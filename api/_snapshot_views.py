from __future__ import annotations

from snapshot_routes import _envelope
from _snapshot_storage import read_latest


def current():
    return _envelope(read_latest())


def items(name: str):
    env = current()
    data = env["data"] if isinstance(env["data"], dict) else {}
    return data.get(name, []) if env["freshnessStatus"] != "UNAVAILABLE" else []


def metadata(env: dict):
    return {"freshnessStatus": env["freshnessStatus"], "generatedAt": env["generatedAt"], "sourceHeartbeat": env["sourceHeartbeat"]}


def legacy_agent(agent: dict) -> dict:
    return {
        "id": agent.get("id"),
        "profile_id": agent.get("id"),
        "displayName": agent.get("displayName"),
        "display_name": agent.get("displayName"),
        "brand": agent.get("brand"),
        "role": agent.get("role"),
        "model": agent.get("modelLabel"),
        "current_status": str(agent.get("state") or "unknown").upper(),
        "status": agent.get("state"),
        "current_task_title": agent.get("currentTaskSummary"),
        "last_activity": agent.get("lastHeartbeat"),
        "error_state": agent.get("blockerSummary"),
        "safe_cost_totals": agent.get("safeCostTotals"),
        "_is_primary": True,
    }


def legacy_automation(item: dict) -> dict:
    return {
        "id": item.get("id"),
        "name": item.get("name"),
        "display_label": item.get("name"),
        "business_unit": item.get("company"),
        "company": item.get("company"),
        "enabled": item.get("enabled"),
        "schedule": item.get("scheduleMountain"),
        "schedule_display": item.get("scheduleMountain"),
        "next_run": item.get("nextRun"),
        "last_run": item.get("lastRun"),
        "last_status": item.get("result"),
        "status": item.get("healthStatus"),
        "retry_behavior": item.get("retryBehavior"),
    }


def legacy_cost(item: dict) -> dict:
    return {
        "company": item.get("company"),
        "provider": item.get("provider"),
        "model": item.get("model"),
        "tokens": item.get("tokens"),
        "cost": item.get("actualAttributableCost"),
        "image_credits": item.get("imageCredits"),
        "date": item.get("date"),
        "generation_id": item.get("safeGenerationReference"),
    }
