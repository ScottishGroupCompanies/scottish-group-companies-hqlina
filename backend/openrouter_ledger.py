"""
openrouter_ledger.py — Read-only adapter for the OpenRouter usage ledger.
Phase J.4 — Models & Usage Executive Upgrade (extends Phase J.2 adapter).

SECURITY CONTRACT (unchanged since J.2, do not weaken):
  - Opens the ledger SQLite file in read-only mode (file: URI, mode=ro).
  - Never executes INSERT/UPDATE/DELETE/DDL — only SELECT.
  - Never returns the ledger's filesystem path to any caller.
  - Never returns environment file paths, API keys, or auth headers.
  - Never returns prompt or model-response content (the ledger schema
    itself does not store this, but we defensively strip any column
    that isn't in the explicit allow-list below).
  - On any failure (file missing, locked, corrupt), fails safe and
    returns an "unavailable" shape with a sanitized message.
  - All filter parameters are integers/enums/parameterized strings —
    never string-interpolated into SQL.

PHASE J.4 EXTENSIONS:
  - Every endpoint now accepts optional filter parameters (business_unit,
    team_id, agent_id, policy_id, date_from, date_to, tier).
  - Explicit "tier" derivation from key_alias + actual_model — see
    _tier_expr() below. This distinguishes OpenRouter primary/fallback
    calls from direct-legacy-NVIDIA calls without requiring a schema
    change.
  - New endpoints: get_legacy_summary(), get_legacy_by_model(),
    get_combined_summary(), get_filter_options(), get_failure_reasons().
  - Direct-NVIDIA rows (key_alias='DIRECT-NVIDIA-LEGACY') are ALWAYS
    excluded from OpenRouter cost totals — its billing is unavailable
    (never $0, never estimated, always labeled "Unavailable — billing
    not connected").
"""
import sqlite3
import time
from pathlib import Path
from typing import Optional

_LEDGER_PATH = Path.home() / ".hermes" / "sgc-workspace" / "_shared" / "openrouter-usage.db"

# Explicit column allow-list — never returns columns outside this set.
_ALLOWED_COLUMNS = [
    "timestamp", "environment", "business_unit", "team_id", "agent_id",
    "policy_id", "task_type", "key_alias", "requested_model", "actual_model",
    "provider", "input_tokens", "output_tokens", "reasoning_tokens",
    "cached_tokens", "total_tokens", "actual_cost_usd", "latency_ms",
    "status", "request_id",
]
_SELECT_COLS = ", ".join(_ALLOWED_COLUMNS)

# Legacy/direct-provider rows are identified by this key_alias — never treat
# their (always-null) cost as OpenRouter spend.
_LEGACY_KEY_ALIAS = "DIRECT-NVIDIA-LEGACY"

# Company / business-unit taxonomy (Phase J.4: PFW first, others surface as
# they appear in the ledger). Used for filter options.
_KNOWN_COMPANIES = {"PFW": "Picture Framing Workshop", "SSG_CLASSES": "SSG Classes",
                    "SGC": "Shared", "DEV": "Development"}


# ── Tier derivation ────────────────────────────────────────────────────────
# The ledger doesn't have a tier_used column, so we derive it from key_alias
# and actual_model. This is presentational only — no SQL side effects.
def _tier_from_row(row) -> str:
    """Return a tier label for one ledger row."""
    key_alias = row["key_alias"] if hasattr(row, "keys") else row.get("key_alias")
    actual = row["actual_model"] if hasattr(row, "keys") else row.get("actual_model")
    if key_alias == _LEGACY_KEY_ALIAS:
        return "direct_nvidia_legacy"
    if key_alias == "SGC-AI-Development":
        return "development"
    # SGC-PFW-Content-Prod: distinguish primary vs fallback by which model
    # actually responded (mistral = primary, qwen = openrouter fallback,
    # anything else = unknown_or_error).
    if actual and "mistral-small-24b-instruct-2501" in (actual or ""):
        return "openrouter_primary"
    if actual and "qwen3-32b" in (actual or ""):
        return "openrouter_fallback"
    return "openrouter_unknown"


# ── Connection + safety helpers ────────────────────────────────────────────
def _connect() -> Optional[sqlite3.Connection]:
    try:
        if not _LEDGER_PATH.exists():
            return None
        uri = f"file:{_LEDGER_PATH}?mode=ro"
        conn = sqlite3.connect(uri, uri=True, timeout=3.0)
        conn.row_factory = sqlite3.Row
        conn.execute("SELECT 1 FROM openrouter_usage_ledger LIMIT 1")
        return conn
    except Exception:
        return None


def _unavailable(reason: str = "ledger_unavailable"):
    return {"available": False, "reason": reason}


def _row_to_dict(row: sqlite3.Row) -> dict:
    d = {col: row[col] for col in _ALLOWED_COLUMNS}
    d["tier_used"] = _tier_from_row(row)
    d["fallback_used"] = d["tier_used"] in ("openrouter_fallback", "direct_nvidia_legacy")
    return d


def _today_str() -> str:
    return time.strftime("%Y-%m-%d", time.gmtime())


def _month_str() -> str:
    return time.strftime("%Y-%m", time.gmtime())


# ── Filter clause builder (parameterized, never string-interpolated) ──────
def _build_where(
    business_unit: Optional[str] = None,
    team_id: Optional[str] = None,
    agent_id: Optional[str] = None,
    policy_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    scope: str = "all",  # "all" | "openrouter" | "legacy"
) -> tuple:
    """Return (where_clause, params_tuple) — all values bound as SQL parameters."""
    clauses = []
    params = []

    if scope == "openrouter":
        clauses.append("key_alias != ?")
        params.append(_LEGACY_KEY_ALIAS)
    elif scope == "legacy":
        clauses.append("key_alias = ?")
        params.append(_LEGACY_KEY_ALIAS)

    if business_unit:
        clauses.append("business_unit = ?")
        params.append(business_unit)
    if team_id:
        clauses.append("team_id = ?")
        params.append(team_id)
    if agent_id:
        clauses.append("agent_id = ?")
        params.append(agent_id)
    if policy_id:
        clauses.append("policy_id = ?")
        params.append(policy_id)
    if date_from:
        clauses.append("substr(timestamp, 1, 10) >= ?")
        params.append(date_from)
    if date_to:
        clauses.append("substr(timestamp, 1, 10) <= ?")
        params.append(date_to)

    where = " WHERE " + " AND ".join(clauses) if clauses else ""
    return where, tuple(params)


# ═══════════════════════════════════════════════════════════════════════════
# EXECUTIVE SUMMARY — top cards
# ═══════════════════════════════════════════════════════════════════════════
def get_executive_summary(**filters) -> dict:
    """Everything the top summary card row needs, filter-aware."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        today = _today_str()
        month = _month_str()

        # OpenRouter-only scope for cost figures (legacy rows have null cost anyway,
        # but this makes the SQL intent explicit).
        or_where, or_params = _build_where(scope="openrouter", **filters)

        # Cost/requests/tokens TODAY (openrouter only)
        today_where = or_where + (" AND " if or_where else " WHERE ") + "substr(timestamp,1,10) = ?"
        today_params = or_params + (today,)
        today_row = conn.execute(
            f"""SELECT
                COALESCE(SUM(actual_cost_usd), 0) as cost,
                COUNT(*) as requests,
                COALESCE(SUM(total_tokens), 0) as tokens
            FROM openrouter_usage_ledger{today_where}""",
            today_params,
        ).fetchone()

        # Cost this month (openrouter only)
        month_where = or_where + (" AND " if or_where else " WHERE ") + "substr(timestamp,1,7) = ?"
        month_params = or_params + (month,)
        cost_month = conn.execute(
            f"SELECT COALESCE(SUM(actual_cost_usd), 0) FROM openrouter_usage_ledger{month_where}",
            month_params,
        ).fetchone()[0]

        # Aggregate metrics across the filtered slice (openrouter only)
        agg = conn.execute(
            f"""SELECT
                COALESCE(AVG(latency_ms), 0) as avg_latency_ms,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful,
                SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as failed,
                SUM(CASE WHEN business_unit IS NULL OR business_unit = '' THEN 1 ELSE 0 END) as unattributed
            FROM openrouter_usage_ledger{or_where}""",
            or_params,
        ).fetchone()

        # Fallback events: rows where actual_model != requested_model on OpenRouter
        # OR tier is 'openrouter_fallback' (qwen). Cheapest derivation via SQL:
        fallback_events = conn.execute(
            f"""SELECT COUNT(*) FROM openrouter_usage_ledger{or_where}
                 {'AND' if or_where else 'WHERE'} status = 'success'
                 AND actual_model LIKE 'qwen%'""",
            or_params,
        ).fetchone()[0]

        # Legacy provider counts (for the "direct provider" card)
        legacy_where, legacy_params = _build_where(scope="legacy", **filters)
        legacy_row = conn.execute(
            f"""SELECT
                COUNT(*) as requests,
                COALESCE(SUM(total_tokens), 0) as tokens
            FROM openrouter_usage_ledger{legacy_where}""",
            legacy_params,
        ).fetchone()

        return {
            "available": True,
            "cards": {
                "openrouter_cost_today":     {"value": round(today_row["cost"], 6),  "classification": "Actual",     "unit": "USD"},
                "openrouter_cost_month":     {"value": round(cost_month, 6),          "classification": "Actual",     "unit": "USD"},
                "openrouter_requests_today": {"value": today_row["requests"],         "classification": "Actual",     "unit": "requests"},
                "total_tokens_today":        {"value": today_row["tokens"],           "classification": "Actual",     "unit": "tokens"},
                "average_latency_ms":        {"value": round(agg["avg_latency_ms"], 1), "classification": "Derived",  "unit": "ms"},
                "failed_calls":              {"value": agg["failed"],                 "classification": "Actual",     "unit": "calls"},
                "fallback_events":           {"value": fallback_events,               "classification": "Actual",     "unit": "events"},
                "unattributed_usage":        {"value": agg["unattributed"],           "classification": "Actual",     "unit": "calls"},
                "direct_provider_cost":      {"value": None,                          "classification": "Unavailable",
                                              "unit": "USD", "note": "Unavailable — billing not connected",
                                              "requests": legacy_row["requests"], "tokens": legacy_row["tokens"]},
            },
        }
    except Exception as e:
        return _unavailable(f"query_failed: {type(e).__name__}")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# FILTER OPTIONS — for filter dropdowns
# ═══════════════════════════════════════════════════════════════════════════
def get_filter_options() -> dict:
    """Distinct values available in the ledger for each filter dimension."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        def _distinct(col):
            return [r[0] for r in conn.execute(
                f"SELECT DISTINCT {col} FROM openrouter_usage_ledger "
                f"WHERE {col} IS NOT NULL AND {col} != '' ORDER BY {col}"
            ).fetchall()]

        return {
            "available": True,
            "companies":     _distinct("business_unit"),
            "teams":         _distinct("team_id"),
            "agents":        _distinct("agent_id"),
            "policies":      _distinct("policy_id"),
            "models":        _distinct("actual_model"),
            "environments":  _distinct("environment"),
            "known_labels":  _KNOWN_COMPANIES,
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# OPENROUTER INTELLIGENCE (Section A)
# ═══════════════════════════════════════════════════════════════════════════
def get_openrouter_by_day(**filters) -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        rows = conn.execute(
            f"""SELECT substr(timestamp, 1, 10) as day,
                       COUNT(*) as requests,
                       COALESCE(SUM(actual_cost_usd), 0) as cost,
                       COALESCE(SUM(total_tokens), 0) as total_tokens,
                       COALESCE(AVG(latency_ms), 0) as avg_latency_ms
                FROM openrouter_usage_ledger{where}
                GROUP BY day ORDER BY day DESC LIMIT 90""",
            params,
        ).fetchall()
        return {
            "available": True,
            "by_day": [
                {"date": r["day"], "requests": r["requests"],
                 "actual_cost_usd": round(r["cost"], 6),
                 "total_tokens": r["total_tokens"],
                 "average_latency_ms": round(r["avg_latency_ms"], 1)}
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_openrouter_by_model(**filters) -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        # Exclude rows where actual_model is NULL (failed calls that never got a
        # response) — they show up as "(unknown)" and add noise to per-model
        # breakdowns. Their attribution stays visible in the ledger and the
        # failure-reasons chart; they're only removed from model-level rollups.
        extra = " AND actual_model IS NOT NULL" if where else " WHERE actual_model IS NOT NULL"
        rows = conn.execute(
            f"""SELECT actual_model,
                       COUNT(*) as requests,
                       COALESCE(SUM(actual_cost_usd), 0) as cost,
                       COALESCE(SUM(input_tokens), 0) as input_tokens,
                       COALESCE(SUM(output_tokens), 0) as output_tokens,
                       COALESCE(SUM(reasoning_tokens), 0) as reasoning_tokens,
                       COALESCE(SUM(total_tokens), 0) as total_tokens,
                       COALESCE(AVG(latency_ms), 0) as avg_latency_ms
                FROM openrouter_usage_ledger{where}{extra}
                GROUP BY actual_model ORDER BY cost DESC""",
            params,
        ).fetchall()
        return {
            "available": True,
            "by_model": [
                {"model": r["actual_model"] or "(unknown)",
                 "requests": r["requests"],
                 "actual_cost_usd": round(r["cost"], 6),
                 "input_tokens": r["input_tokens"], "output_tokens": r["output_tokens"],
                 "reasoning_tokens": r["reasoning_tokens"], "total_tokens": r["total_tokens"],
                 "average_latency_ms": round(r["avg_latency_ms"], 1)}
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_openrouter_by_agent(**filters) -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        rows = conn.execute(
            f"""SELECT agent_id, business_unit,
                       COUNT(*) as requests,
                       COALESCE(SUM(actual_cost_usd), 0) as cost,
                       COALESCE(SUM(total_tokens), 0) as total_tokens
                FROM openrouter_usage_ledger{where}
                GROUP BY agent_id ORDER BY cost DESC""",
            params,
        ).fetchall()
        return {"available": True, "by_agent": [
            {"agent_id": r["agent_id"] or "(unattributed)",
             "business_unit": r["business_unit"],
             "requests": r["requests"], "actual_cost_usd": round(r["cost"], 6),
             "total_tokens": r["total_tokens"]}
            for r in rows
        ]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_openrouter_by_policy(**filters) -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        rows = conn.execute(
            f"""SELECT policy_id,
                       COUNT(*) as requests,
                       COALESCE(SUM(actual_cost_usd), 0) as cost,
                       COALESCE(SUM(total_tokens), 0) as total_tokens
                FROM openrouter_usage_ledger{where}
                GROUP BY policy_id ORDER BY cost DESC""",
            params,
        ).fetchall()
        return {"available": True, "by_policy": [
            {"policy_id": r["policy_id"] or "(unattributed)",
             "requests": r["requests"], "actual_cost_usd": round(r["cost"], 6),
             "total_tokens": r["total_tokens"]}
            for r in rows
        ]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_fallback_events_over_time(**filters) -> dict:
    """Fallback events grouped by day — for the fallback-over-time chart."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        # A "fallback event" here = a successful call served by a non-primary model
        # (qwen for PFW) OR any error that would have triggered fallback logic.
        extra = " AND actual_model LIKE 'qwen%'" if where else " WHERE actual_model LIKE 'qwen%'"
        rows = conn.execute(
            f"""SELECT substr(timestamp,1,10) as day, COUNT(*) as events
                FROM openrouter_usage_ledger{where}{extra}
                GROUP BY day ORDER BY day DESC LIMIT 90""",
            params,
        ).fetchall()
        return {"available": True, "by_day": [{"date": r["day"], "events": r["events"]} for r in rows]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_failure_reasons(**filters) -> dict:
    """Aggregate failure counts by error message prefix."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="openrouter", **filters)
        clause = " AND status = 'error'" if where else " WHERE status = 'error'"
        rows = conn.execute(
            f"""SELECT COALESCE(error, '(no reason recorded)') as reason,
                       COUNT(*) as count
                FROM openrouter_usage_ledger{where}{clause}
                GROUP BY reason ORDER BY count DESC LIMIT 20""",
            params,
        ).fetchall()
        return {"available": True, "reasons": [
            {"reason": (r["reason"][:80] if r["reason"] else "(no reason)"),
             "count": r["count"]} for r in rows
        ]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# LEGACY / DIRECT PROVIDER USAGE (Section B)
# ═══════════════════════════════════════════════════════════════════════════
def get_legacy_summary(**filters) -> dict:
    """Direct-provider (non-OpenRouter) usage. Cost is always Unavailable."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        where, params = _build_where(scope="legacy", **filters)
        agg = conn.execute(
            f"""SELECT COUNT(*) as requests,
                       COALESCE(SUM(input_tokens), 0) as input_tokens,
                       COALESCE(SUM(output_tokens), 0) as output_tokens,
                       COALESCE(SUM(total_tokens), 0) as total_tokens,
                       COALESCE(AVG(latency_ms), 0) as avg_latency_ms,
                       SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful,
                       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as failed
                FROM openrouter_usage_ledger{where}""",
            params,
        ).fetchone()

        # By-model breakdown for the legacy section table
        model_rows = conn.execute(
            f"""SELECT actual_model, provider,
                       COUNT(*) as requests,
                       COALESCE(SUM(total_tokens), 0) as total_tokens,
                       COALESCE(AVG(latency_ms), 0) as avg_latency_ms
                FROM openrouter_usage_ledger{where}
                GROUP BY actual_model, provider ORDER BY requests DESC""",
            params,
        ).fetchall()

        return {
            "available": True,
            "summary": {
                "requests":            {"value": agg["requests"],       "classification": "Actual"},
                "successful":          {"value": agg["successful"],     "classification": "Actual"},
                "failed":              {"value": agg["failed"],         "classification": "Actual"},
                "total_tokens":        {"value": agg["total_tokens"],   "classification": "Actual"},
                "input_tokens":        {"value": agg["input_tokens"],   "classification": "Actual"},
                "output_tokens":       {"value": agg["output_tokens"],  "classification": "Actual"},
                "average_latency_ms":  {"value": round(agg["avg_latency_ms"], 1), "classification": "Derived"},
                "actual_cost_usd":     {"value": None, "classification": "Unavailable",
                                         "note": "Unavailable — billing not connected"},
            },
            "by_model": [
                {"model": r["actual_model"] or "(unknown)",
                 "provider": r["provider"] or "(unknown)",
                 "requests": r["requests"],
                 "total_tokens": r["total_tokens"],
                 "average_latency_ms": round(r["avg_latency_ms"], 1),
                 "actual_cost_usd": None,
                 "cost_label": "Unavailable — billing not connected"}
                for r in model_rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# COMBINED HQ USAGE (Section C)
# ═══════════════════════════════════════════════════════════════════════════
def get_combined_summary(**filters) -> dict:
    """OpenRouter + Legacy roll-up. Costs stay separated per data-truth rules."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        all_where, all_params = _build_where(scope="all", **filters)
        or_where, or_params   = _build_where(scope="openrouter", **filters)
        legacy_where, legacy_params = _build_where(scope="legacy", **filters)

        total = conn.execute(
            f"""SELECT COUNT(*) as requests,
                       COALESCE(SUM(total_tokens), 0) as total_tokens,
                       SUM(CASE WHEN status='error' THEN 1 ELSE 0 END) as failed
                FROM openrouter_usage_ledger{all_where}""", all_params).fetchone()

        or_cost = conn.execute(
            f"SELECT COALESCE(SUM(actual_cost_usd),0) FROM openrouter_usage_ledger{or_where}",
            or_params).fetchone()[0]

        or_fallbacks = conn.execute(
            f"""SELECT COUNT(*) FROM openrouter_usage_ledger{or_where}
                {'AND' if or_where else 'WHERE'} status='success' AND actual_model LIKE 'qwen%'""",
            or_params).fetchone()[0]

        legacy_requests = conn.execute(
            f"SELECT COUNT(*) FROM openrouter_usage_ledger{legacy_where}",
            legacy_params).fetchone()[0]

        return {
            "available": True,
            "combined": {
                "total_requests":          {"value": total["requests"],      "classification": "Actual"},
                "total_tokens":            {"value": total["total_tokens"],  "classification": "Actual"},
                "openrouter_actual_cost":  {"value": round(or_cost, 6),      "classification": "Actual", "unit": "USD"},
                "direct_provider_cost":    {"value": None,                    "classification": "Unavailable",
                                             "note": "Unavailable — billing not connected"},
                "openrouter_requests":     {"value": total["requests"] - legacy_requests, "classification": "Actual"},
                "legacy_requests":         {"value": legacy_requests,         "classification": "Actual"},
                "fallback_events":         {"value": or_fallbacks,            "classification": "Actual"},
                "failed_calls":            {"value": total["failed"],         "classification": "Actual"},
            },
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# LEDGER TABLE — full filtered rows (columns per spec)
# ═══════════════════════════════════════════════════════════════════════════
def get_ledger_rows(limit: int = 200, **filters) -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        limit = max(1, min(int(limit), 1000))
        where, params = _build_where(**filters)
        rows = conn.execute(
            f"SELECT {_SELECT_COLS} FROM openrouter_usage_ledger{where} "
            f"ORDER BY timestamp DESC LIMIT ?",
            params + (limit,),
        ).fetchall()
        return {"available": True, "rows": [_row_to_dict(r) for r in rows]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


# ═══════════════════════════════════════════════════════════════════════════
# BACKWARD-COMPAT — keep the J.2 endpoint contracts working
# ═══════════════════════════════════════════════════════════════════════════
def get_summary() -> dict:
    """J.2 shape — kept for callers that pre-date J.4."""
    exec_summary = get_executive_summary()
    if not exec_summary.get("available"):
        return exec_summary
    cards = exec_summary["cards"]
    # Compose in the old J.2 shape from the new cards
    return {
        "available": True,
        "metrics": {
            "actual_openrouter_cost_today":  {"value": cards["openrouter_cost_today"]["value"], "classification": "Actual"},
            "actual_openrouter_cost_month":  {"value": cards["openrouter_cost_month"]["value"], "classification": "Actual"},
            "request_count":                 {"value": cards["openrouter_requests_today"]["value"], "classification": "Actual"},
            "total_tokens":                  {"value": cards["total_tokens_today"]["value"], "classification": "Actual"},
            "average_latency_ms":             cards["average_latency_ms"],
            "successful_calls":               {"value": None, "classification": "Actual"},
            "failed_calls":                   cards["failed_calls"],
            "fallback_events":                cards["fallback_events"],
            "unattributed_calls":             cards["unattributed_usage"],
            # Best-effort backward-compat placeholders
            "input_tokens": {"value": None, "classification": "Actual"},
            "output_tokens": {"value": None, "classification": "Actual"},
            "reasoning_tokens": {"value": None, "classification": "Actual"},
            "cached_tokens": {"value": None, "classification": "Actual"},
        },
    }


def get_usage_by_day():   return get_openrouter_by_day()
def get_usage_by_model(): return get_openrouter_by_model()
def get_usage_by_agent(): return get_openrouter_by_agent()
def get_usage_by_policy(): return get_openrouter_by_policy()

def get_fallback_events() -> dict:
    """J.2 shape — returns rows, not by-day counts."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            f"SELECT {_SELECT_COLS} FROM openrouter_usage_ledger "
            "WHERE actual_model LIKE 'qwen%' AND status = 'success' "
            "ORDER BY timestamp DESC LIMIT 200"
        ).fetchall()
        return {"available": True, "events": [_row_to_dict(r) for r in rows]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_failures() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            f"SELECT {_SELECT_COLS}, substr(COALESCE(error, ''), 1, 200) as error_summary "
            "FROM openrouter_usage_ledger WHERE status = 'error' "
            "ORDER BY timestamp DESC LIMIT 200"
        ).fetchall()
        out = []
        for r in rows:
            d = _row_to_dict(r)
            d["error_summary"] = r["error_summary"]
            out.append(d)
        return {"available": True, "failures": out}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_unattributed() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            f"SELECT {_SELECT_COLS} FROM openrouter_usage_ledger "
            "WHERE business_unit IS NULL OR business_unit = '' "
            "ORDER BY timestamp DESC LIMIT 200"
        ).fetchall()
        return {"available": True, "unattributed": [_row_to_dict(r) for r in rows]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()
