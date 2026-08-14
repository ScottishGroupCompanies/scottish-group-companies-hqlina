"""Failure-isolated lifecycle hooks for existing Hermes executors.

Hermes Kanban remains the authoritative writer. This module defines the small
adapter boundary an existing executor can call without allowing an observability
failure to corrupt its primary work.
"""
from __future__ import annotations

from collections.abc import Callable
import logging
from typing import Any

LIFECYCLE_STATES = frozenset({
    "started", "working", "heartbeat", "waiting_approval", "blocked",
    "failed", "completed",
})


def emit_safely(
    writer: Callable[[str, dict[str, Any]], None],
    state: str,
    observation: dict[str, Any],
    *,
    logger: logging.Logger | None = None,
) -> bool:
    """Emit a sanitized lifecycle observation without breaking primary work."""
    if state not in LIFECYCLE_STATES:
        raise ValueError(f"unsupported telemetry state: {state}")
    safe = {
        key: observation[key]
        for key in (
            "execution_id", "task_id", "agent_id", "company_id", "team_id",
            "operational_scope_id", "title", "timestamp", "workflow_id",
            "workflow_stage", "provider", "model", "cost_linkage_id",
            "error_category", "error_message", "approval_required",
        )
        if key in observation
    }
    try:
        writer(state, safe)
        return True
    except Exception:
        (logger or logging.getLogger(__name__)).exception(
            "runtime telemetry write failed state=%s execution_id=%s",
            state,
            safe.get("execution_id"),
        )
        return False
