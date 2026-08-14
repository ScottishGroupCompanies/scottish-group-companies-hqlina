"""Read-only canonical OperationsSnapshot adapter for the local Hermes stores."""
from __future__ import annotations

from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sqlite3
from typing import Any

SCHEMA_VERSION = "2.0"
ACTIVE_TASK_STATES = {"running", "working", "in_progress", "blocked", "failed"}
APPROVAL_KINDS = {"awaiting_approval", "approval_required", "karel_review"}
FAILED_RUN_OUTCOMES = {"crashed", "timed_out", "spawn_failed", "gave_up", "failed"}
HEARTBEAT_STALE_SECONDS = 15 * 60
SECRET_KEY = re.compile(r"(?:authorization|cookie|password|secret|token|api[_-]?key|prompt|body|result)", re.I)

IDENTITIES = {
    "sgc-director": {"organizationId": "sgc", "teamId": "sgc-leadership", "agentId": "sgc-director", "displayName": "SGC Director", "kind": "primary_agent"},
    "ssg-brand-lead": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes"},
    "ssg-church-restoration": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes"},
    "ssg-classes": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes"},
    "ssg-classes-keyword-research": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes", "agentId": "ssg-classes-keyword-research", "displayName": "SSG Keyword Research", "kind": "pipeline_worker"},
    "ssg-classes-blog-writer": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes", "agentId": "ssg-classes-blog-writer", "displayName": "SSG Blog Writer", "kind": "pipeline_worker"},
    "ssg-classes-hero-image": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes", "agentId": "ssg-classes-hero-image", "displayName": "SSG Visual Producer", "kind": "pipeline_worker"},
    "ssg-classes-seo-qa": {"organizationId": "sgc", "companyId": "ssg", "teamId": "ssg-classes", "agentId": "ssg-classes-seo-qa", "displayName": "SSG SEO QA", "kind": "pipeline_worker"},
    "swt-brand-lead": {"organizationId": "sgc", "companyId": "swt", "teamId": "swt-operations", "agentId": "swt-brand-lead", "displayName": "SWT Brand Lead", "kind": "primary_agent"},
    "shi-brand-lead": {"organizationId": "sgc", "companyId": "shi", "teamId": "shi-content-team", "agentId": "shi-brand-lead", "displayName": "SHI Brand Lead", "kind": "primary_agent"},
    "pfwks-seo-creator": {"operationalScopeId": "pfw", "teamId": "pfw-content-team", "agentId": "pfw-seo-writer", "displayName": "PFW SEO Writer", "kind": "pipeline_worker"},
    "pfwks-fb-poster": {"operationalScopeId": "pfw", "teamId": "pfw-content-team", "agentId": "pfw-meta-publisher", "displayName": "Meta Publishing Integration", "kind": "service_integration"},
    "pfwks-ig-poster": {"operationalScopeId": "pfw", "teamId": "pfw-content-team", "agentId": "pfw-meta-publisher", "displayName": "Meta Publishing Integration", "kind": "service_integration"},
    "picture-framing-brand-lead": {"operationalScopeId": "pfw", "teamId": "pfw-content-team"},
}

COMPANIES = {
    "ssg": {"id": "ssg", "displayName": "Scottish Stained Glass"},
    "swt": {"id": "swt", "displayName": "Scottish Window Tinting"},
    "shi": {"id": "shi", "displayName": "Scottish Home Improvements"},
}
TEAMS = {
    "sgc-leadership": {"id": "sgc-leadership", "organizationId": "sgc", "displayName": "SGC Leadership"},
    "ssg-classes": {"id": "ssg-classes", "organizationId": "sgc", "companyId": "ssg", "displayName": "SSG Classes"},
    "swt-operations": {"id": "swt-operations", "organizationId": "sgc", "companyId": "swt", "displayName": "SWT Operations"},
    "shi-content-team": {"id": "shi-content-team", "organizationId": "sgc", "companyId": "shi", "displayName": "SHI Content Team"},
    "pfw-content-team": {"id": "pfw-content-team", "operationalScopeId": "pfw", "displayName": "PFW Content Team"},
}


def _iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        try:
            return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()
        except (ValueError, OSError, OverflowError):
            return None
    try:
        return datetime.fromisoformat(str(value).replace("Z", "+00:00")).astimezone(timezone.utc).isoformat()
    except (TypeError, ValueError):
        return None


def _status(value: Any) -> str:
    raw = str(value or "unknown").strip().lower().replace("-", "_").replace(" ", "_")
    return {"running": "working", "in_progress": "working", "awaiting_approval": "waiting_approval"}.get(raw, raw)


def _runtime_status(task: dict, run: dict | None, now: datetime) -> tuple[str, Any]:
    source_status = str(task.get("status") or "").lower()
    heartbeat = task.get("last_heartbeat_at") or (run or {}).get("last_heartbeat_at")
    started = task.get("started_at") or (run or {}).get("started_at")
    if source_status == "running":
        observed_at = heartbeat or started
        try:
            recent = observed_at is not None and now.timestamp() - float(observed_at) <= HEARTBEAT_STALE_SECONDS
        except (TypeError, ValueError, OverflowError):
            recent = False
        return ("working" if recent else "unknown", heartbeat or started)
    if source_status == "review":
        return "waiting_approval", heartbeat or started
    if run and run.get("outcome") in FAILED_RUN_OUTCOMES and source_status not in {"done", "archived"}:
        return "failed", heartbeat or run.get("ended_at") or started
    return source_status, heartbeat or started


def _safe_id(prefix: str, value: Any) -> str:
    return f"{prefix}-{hashlib.sha256(str(value).encode()).hexdigest()[:16]}"


def _identity(source_id: Any) -> dict[str, Any] | None:
    return IDENTITIES.get(str(source_id or ""))


def _source_status(source: str, value: list | dict | None, observed_at: str) -> dict:
    available = value is not None
    count = len(value) if isinstance(value, list) else None
    detail = "available" if available else "unavailable"
    if available and count == 0:
        detail = "available_empty"
    return {"source": source, "status": "ok" if available else "unavailable", "lastObservedAt": observed_at, "detail": detail}


def _read_sqlite(path: Path, query: str, params: tuple = ()) -> list[dict] | None:
    if not path.exists():
        return None
    try:
        connection = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=3)
        connection.row_factory = sqlite3.Row
        try:
            return [dict(row) for row in connection.execute(query, params).fetchall()]
        finally:
            connection.close()
    except sqlite3.Error:
        return None


def read_local_sources(*, kanban_db: Path, cron_jobs: Path, cron_output: Path,
                       ledger_db: Path, workflow_root: Path) -> dict:
    tasks = _read_sqlite(
        kanban_db,
        "SELECT id,title,assignee,status,created_at,started_at,completed_at,last_heartbeat_at,"
        "workflow_template_id,current_step_key,block_kind FROM tasks "
        "WHERE title NOT LIKE 'DUMMY%' ORDER BY created_at DESC LIMIT 500",
    )
    events = _read_sqlite(
        kanban_db,
        "SELECT e.id,e.task_id,e.kind,e.created_at,t.assignee,t.title,t.status "
        "FROM task_events e JOIN tasks t ON t.id=e.task_id "
        "WHERE t.title NOT LIKE 'DUMMY%' ORDER BY e.created_at DESC LIMIT 500",
    )
    runs = _read_sqlite(
        kanban_db,
        "SELECT r.id,r.task_id,r.profile,r.step_key,r.status,r.last_heartbeat_at,"
        "r.started_at,r.ended_at,r.outcome,t.title,t.assignee,t.status AS task_status,t.block_kind "
        "FROM task_runs r JOIN tasks t ON t.id=r.task_id "
        "WHERE t.title NOT LIKE 'DUMMY%' ORDER BY r.started_at DESC,r.id DESC LIMIT 500",
    )
    costs = _read_sqlite(
        ledger_db,
        "SELECT timestamp,business_unit,team_id,agent_id,policy_id,task_type,provider,actual_model,"
        "total_tokens,actual_cost_usd,status,request_id FROM openrouter_usage_ledger "
        "ORDER BY timestamp DESC LIMIT 500",
    )
    jobs = None
    if cron_jobs.exists():
        try:
            value = json.loads(cron_jobs.read_text())
            jobs = value.get("jobs", []) if isinstance(value, dict) and isinstance(value.get("jobs", []), list) else []
        except (OSError, json.JSONDecodeError):
            jobs = None
    observed_jobs = []
    for job in jobs or []:
        job_id = str(job.get("id") or "") if isinstance(job, dict) else ""
        output_dir = cron_output / job_id
        if not job_id or not output_dir.is_dir():
            continue
        files = sorted((item for item in output_dir.iterdir() if item.is_file()), key=lambda item: item.name, reverse=True)
        if files:
            observed_jobs.append({**job, "observedRun": files[0].name})
    workflows = None
    if workflow_root.is_dir():
        workflows = []
        for state_file in sorted(workflow_root.glob("*/workflow-state.json"), reverse=True)[:100]:
            try:
                state = json.loads(state_file.read_text())
                if isinstance(state, dict):
                    workflows.append(state)
            except (OSError, json.JSONDecodeError):
                continue
    return {"tasks": tasks, "runs": runs, "events": events, "costs": costs, "automations": observed_jobs if jobs is not None else None, "workflows": workflows}


def _owner_fields(identity: dict[str, Any] | None) -> dict:
    if not identity:
        return {}
    return {key: identity[key] for key in ("organizationId", "companyId", "operationalScopeId", "teamId") if identity.get(key)}


def _cost_owner(raw: dict) -> dict | None:
    business = str(raw.get("business_unit") or "").strip().lower()
    mappings = {
        "ssg": IDENTITIES["ssg-classes"], "ssg_classes": IDENTITIES["ssg-classes"],
        "swt": IDENTITIES["swt-brand-lead"], "shi": IDENTITIES["shi-brand-lead"],
        "pfw": IDENTITIES["pfwks-seo-creator"], "sgc": IDENTITIES["sgc-director"],
    }
    return mappings.get(business)


def build_canonical_snapshot(source: dict[str, Any], *, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    generated_at = now.astimezone(timezone.utc).isoformat()
    unresolved = []
    raw_tasks = source.get("tasks") if isinstance(source.get("tasks"), list) else []
    raw_runs = source.get("runs") if isinstance(source.get("runs"), list) else []
    raw_events = source.get("events") if isinstance(source.get("events"), list) else []
    raw_costs = source.get("costs") if isinstance(source.get("costs"), list) else []
    raw_automations = source.get("automations") if isinstance(source.get("automations"), list) else []
    raw_workflows = source.get("workflows") if isinstance(source.get("workflows"), list) else []

    tasks = []
    task_by_id = {}
    observations = {}
    latest_run_by_task = {}
    for raw in raw_runs:
        if not isinstance(raw, dict) or raw.get("id") is None or not raw.get("task_id"):
            unresolved.append({"collection": "runs", "id": None, "reason": "malformed_source_record"})
            continue
        task_id = str(raw["task_id"])
        if task_id not in latest_run_by_task:
            latest_run_by_task[task_id] = raw
    for raw in raw_tasks:
        if not isinstance(raw, dict) or not raw.get("id"):
            unresolved.append({"collection": "tasks", "id": None, "reason": "malformed_source_record"})
            continue
        identity = _identity(raw.get("assignee"))
        latest_run = latest_run_by_task.get(str(raw["id"]))
        runtime_status, last_observed_at = _runtime_status(raw, latest_run, now)
        item = {
            "id": str(raw["id"]), "title": str(raw.get("title") or "Untitled task")[:240],
            "status": _status(runtime_status), "taskType": raw.get("task_type"),
            "workflowId": raw.get("workflow_template_id"), "workflowStage": raw.get("current_step_key"),
            "assigneeAgentId": identity.get("agentId") if identity else None,
            **_owner_fields(identity),
        }
        tasks.append(item)
        task_by_id[item["id"]] = item
        if not identity:
            unresolved.append({"collection": "tasks", "id": item["id"], "reason": "unknown_owner"})
        if identity and identity.get("agentId") and runtime_status in ACTIVE_TASK_STATES | {"waiting_approval", "unknown"}:
            previous = observations.get(identity["agentId"])
            stamp = last_observed_at or raw.get("created_at") or 0
            if not previous or stamp > previous[0]:
                observations[identity["agentId"]] = (stamp, raw, identity, runtime_status, last_observed_at)

    agents = []
    for _, raw, identity, runtime_status, last_activity in observations.values():
        agents.append({
            "id": identity["agentId"], "displayName": identity["displayName"], "kind": identity["kind"],
            "status": _status(runtime_status), "state": _status(runtime_status),
            "currentTaskId": str(raw.get("id")), "currentTaskTitle": str(raw.get("title") or "")[:240] or None,
            "lastActivity": _iso(last_activity),
            **_owner_fields(identity),
        })

    approvals = []
    for raw in raw_tasks:
        if not isinstance(raw, dict):
            continue
        source_status = str(raw.get("status") or "").lower()
        if not (source_status == "review" or (source_status == "blocked" and raw.get("block_kind") in APPROVAL_KINDS)):
            continue
        task = task_by_id.get(str(raw.get("id")))
        if not task or not task.get("teamId"):
            continue
        approvals.append({
            "id": f"approval-{task['id']}", "subjectType": "task", "subjectId": task["id"], "taskId": task["id"],
            "status": "pending", "requestedByAgentId": task.get("assigneeAgentId"),
            **{key: task[key] for key in ("organizationId", "companyId", "operationalScopeId", "teamId") if task.get(key)},
        })

    activity = []
    for raw in raw_events:
        if not isinstance(raw, dict) or raw.get("id") is None:
            unresolved.append({"collection": "activity", "id": None, "reason": "malformed_source_record"})
            continue
        identity = _identity(raw.get("assignee"))
        event = {
            "id": f"event-{raw['id']}", "taskId": str(raw.get("task_id")) if raw.get("task_id") else None,
            "agentId": identity.get("agentId") if identity else None,
            "eventType": str(raw.get("kind") or "activity"),
            "message": f"{str(raw.get('kind') or 'Activity').replace('_', ' ').title()}: {str(raw.get('title') or 'Operational task')[:180]}",
            "status": _status(raw.get("status") or "observed"), "occurredAt": _iso(raw.get("created_at")),
            **_owner_fields(identity),
        }
        activity.append(event)

    costs = []
    for raw in raw_costs:
        if not isinstance(raw, dict):
            unresolved.append({"collection": "costs", "id": None, "reason": "malformed_source_record"})
            continue
        owner = _cost_owner(raw)
        record_id = _safe_id("cost", raw.get("request_id") or json.dumps(raw, sort_keys=True, default=str))
        costs.append({
            "id": record_id, "agentId": (_identity(raw.get("agent_id")) or {}).get("agentId"),
            "workflowId": raw.get("policy_id") or raw.get("task_type"), "provider": raw.get("provider"),
            "model": raw.get("actual_model"), "tokens": raw.get("total_tokens") if isinstance(raw.get("total_tokens"), (int, float)) else None,
            "actualCostUsd": raw.get("actual_cost_usd") if isinstance(raw.get("actual_cost_usd"), (int, float)) else None,
            "occurredAt": _iso(raw.get("timestamp")), **_owner_fields(owner),
        })
        if not owner:
            unresolved.append({"collection": "costs", "id": record_id, "reason": "unknown_owner"})

    automations = []
    for raw in raw_automations:
        if not isinstance(raw, dict) or not raw.get("id") or not raw.get("observedRun"):
            continue
        owner = _cost_owner({"business_unit": raw.get("business_unit") or raw.get("company")})
        if not owner:
            unresolved.append({"collection": "automations", "id": str(raw.get("id")), "reason": "unknown_owner"})
            continue
        schedule = raw.get("schedule")
        if isinstance(schedule, dict):
            schedule = schedule.get("display") or schedule.get("expr")
        automations.append({
            "id": str(raw["id"]), "displayName": str(raw.get("name") or "Observed automation")[:180],
            "enabled": raw.get("enabled") if isinstance(raw.get("enabled"), bool) else None,
            "status": "observed", "schedule": schedule, "lastRunAt": _iso(str(raw["observedRun"])[:19].replace("_", " ")),
            **_owner_fields(owner),
        })

    content_runs = []
    outputs = []
    for raw in raw_workflows:
        if not isinstance(raw, dict) or not raw.get("workflow_id"):
            continue
        identity = IDENTITIES["ssg-classes"]
        run_id = str(raw["workflow_id"])
        content_runs.append({
            "id": run_id, "title": str(raw.get("topic") or "Untitled content run")[:240],
            "status": _status(raw.get("status") or raw.get("current_stage")), "workflowStage": raw.get("current_stage"),
            **_owner_fields(identity),
        })
        public_url = raw.get("public_url")
        if isinstance(public_url, str) and public_url.startswith("https://"):
            outputs.append({"id": f"output-{run_id}", "contentRunId": run_id, "publicUrl": public_url})

    observed_company_ids = sorted({item.get("companyId") for item in tasks + costs + content_runs if item.get("companyId")})
    observed_team_ids = sorted({item.get("teamId") for item in tasks + costs + content_runs if item.get("teamId")})
    has_sgc = any(item.get("organizationId") == "sgc" for item in tasks + costs + content_runs)
    has_pfw = any(item.get("operationalScopeId") == "pfw" for item in tasks + costs + content_runs)

    source_statuses = [
        _source_status("kanban_tasks", source.get("tasks"), generated_at),
        _source_status("kanban_runs", source.get("runs"), generated_at),
        _source_status("kanban_events", source.get("events"), generated_at),
        _source_status("cron_observations", source.get("automations"), generated_at),
        _source_status("openrouter_ledger", source.get("costs"), generated_at),
        _source_status("workflow_state", source.get("workflows"), generated_at),
    ]
    return {
        "schemaVersion": SCHEMA_VERSION, "generatedAt": generated_at, "freshnessStatus": "LIVE",
        "organizations": ([{"id": "sgc", "displayName": "Scottish Group Companies"}] if has_sgc else []),
        "companies": [{**COMPANIES[item], "status": "observed"} for item in observed_company_ids if item in COMPANIES],
        "operationalScopes": ([{"id": "pfw", "displayName": "Picture Framing Workshop", "official": False, "status": "compatibility"}] if has_pfw else []),
        "teams": [{**TEAMS[item], "status": "observed"} for item in observed_team_ids if item in TEAMS],
        "agents": agents, "tasks": tasks, "approvals": approvals, "automations": automations,
        "pipelines": [], "contentRuns": content_runs, "costs": costs, "activity": activity, "outputs": outputs,
        "systemHealth": {"status": "available", "readOnly": True, "sourceStatuses": source_statuses},
        "sourceStatuses": source_statuses, "unresolvedIds": unresolved,
    }


def default_snapshot(*, now: datetime | None = None, home: Path | None = None) -> dict:
    home = home or Path.home()
    source = read_local_sources(
        kanban_db=home / ".hermes" / "kanban.db",
        cron_jobs=home / ".hermes" / "cron" / "jobs.json",
        cron_output=home / ".hermes" / "cron" / "output",
        ledger_db=home / ".hermes" / "sgc-workspace" / "_shared" / "openrouter-usage.db",
        workflow_root=home / ".hermes" / "sgc-workspace" / "scottish-stained-glass" / "classes" / "blog" / "workflows",
    )
    return build_canonical_snapshot(source, now=now)


def contains_secret_like_fields(value: Any) -> bool:
    if isinstance(value, dict):
        return any(SECRET_KEY.search(str(key)) or contains_secret_like_fields(item) for key, item in value.items())
    if isinstance(value, list):
        return any(contains_secret_like_fields(item) for item in value)
    return False
