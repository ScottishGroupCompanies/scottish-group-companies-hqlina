"""
openrouter_ledger.py — Read-only adapter for the OpenRouter usage ledger.
Phase J.2 — Headquarters OpenRouter Cost Intelligence Preview.

SECURITY CONTRACT (do not weaken):
  - Opens the ledger SQLite file in read-only mode (file: URI, mode=ro).
  - Never executes INSERT/UPDATE/DELETE/DDL — only SELECT.
  - Never returns the ledger's filesystem path to any caller.
  - Never returns environment file paths, API keys, or auth headers.
  - Never returns prompt or model-response content (the ledger schema
    itself does not store this, but we defensively strip any column
    that isn't in the explicit allow-list below).
  - On any failure (file missing, locked, corrupt), fails safe and
    returns an "unavailable" shape with a sanitized message — never
    raises past this module's boundary into a 500 with a stack trace
    that could leak a path.
"""
import sqlite3
import time
from pathlib import Path
from typing import Optional

# NOTE: path is intentionally a module-private constant. It is never
# serialized into any API response — every function below returns only
# aggregated/row data from the allow-listed columns.
_LEDGER_PATH = Path.home() / ".hermes" / "sgc-workspace" / "_shared" / "openrouter-usage.db"

# Explicit column allow-list — mirrors Task 8 of the J.1/J.2 spec.
# Deliberately excludes any column that isn't in this list, even if the
# underlying table gains one later (defensive against schema drift).
_ALLOWED_COLUMNS = [
    "timestamp", "environment", "business_unit", "team_id", "agent_id",
    "policy_id", "task_type", "key_alias", "requested_model", "actual_model",
    "provider", "input_tokens", "output_tokens", "reasoning_tokens",
    "cached_tokens", "total_tokens", "actual_cost_usd", "latency_ms",
    "status", "request_id",
    # 'error' is intentionally excluded from list/table responses by default
    # since error text could (in theory) echo back request content; it is
    # only surfaced via get_failures() where it's expected and useful, and
    # even there is truncated to keep responses compact.
]

_SELECT_COLS = ", ".join(_ALLOWED_COLUMNS)


def _connect() -> Optional[sqlite3.Connection]:
    """Open the ledger read-only. Returns None if unavailable (fails safe)."""
    try:
        if not _LEDGER_PATH.exists():
            return None
        uri = f"file:{_LEDGER_PATH}?mode=ro"
        conn = sqlite3.connect(uri, uri=True, timeout=3.0)
        conn.row_factory = sqlite3.Row
        # Confirm the expected table exists before handing back the connection.
        conn.execute("SELECT 1 FROM openrouter_usage_ledger LIMIT 1")
        return conn
    except Exception:
        return None


def _unavailable(reason: str = "ledger_unavailable"):
    return {"available": False, "reason": reason}


def _row_to_dict(row: sqlite3.Row) -> dict:
    return {col: row[col] for col in _ALLOWED_COLUMNS}


def _today_str() -> str:
    return time.strftime("%Y-%m-%d", time.gmtime())


def _month_str() -> str:
    return time.strftime("%Y-%m", time.gmtime())


def get_summary() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        today = _today_str()
        month = _month_str()

        cost_today = conn.execute(
            "SELECT COALESCE(SUM(actual_cost_usd), 0) FROM openrouter_usage_ledger "
            "WHERE substr(timestamp, 1, 10) = ? AND actual_cost_usd IS NOT NULL",
            (today,),
        ).fetchone()[0]

        cost_month = conn.execute(
            "SELECT COALESCE(SUM(actual_cost_usd), 0) FROM openrouter_usage_ledger "
            "WHERE substr(timestamp, 1, 7) = ? AND actual_cost_usd IS NOT NULL",
            (month,),
        ).fetchone()[0]

        agg = conn.execute(
            """
            SELECT
                COUNT(*) as request_count,
                COALESCE(SUM(input_tokens), 0) as input_tokens,
                COALESCE(SUM(output_tokens), 0) as output_tokens,
                COALESCE(SUM(reasoning_tokens), 0) as reasoning_tokens,
                COALESCE(SUM(cached_tokens), 0) as cached_tokens,
                COALESCE(SUM(total_tokens), 0) as total_tokens,
                COALESCE(AVG(latency_ms), 0) as average_latency_ms,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as successful_calls,
                SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as failed_calls,
                SUM(CASE WHEN status = 'fallback_used' THEN 1 ELSE 0 END) as fallback_events,
                SUM(CASE WHEN business_unit IS NULL OR business_unit = '' THEN 1 ELSE 0 END) as unattributed_calls
            FROM openrouter_usage_ledger
            """
        ).fetchone()

        return {
            "available": True,
            "metrics": {
                "actual_openrouter_cost_today":  {"value": round(cost_today, 6),  "classification": "Actual"},
                "actual_openrouter_cost_month":  {"value": round(cost_month, 6),  "classification": "Actual"},
                "request_count":                 {"value": agg["request_count"], "classification": "Actual"},
                "input_tokens":                  {"value": agg["input_tokens"],  "classification": "Actual"},
                "output_tokens":                 {"value": agg["output_tokens"], "classification": "Actual"},
                "reasoning_tokens":              {"value": agg["reasoning_tokens"], "classification": "Actual"},
                "cached_tokens":                 {"value": agg["cached_tokens"], "classification": "Actual"},
                "total_tokens":                  {"value": agg["total_tokens"],  "classification": "Actual"},
                "average_latency_ms":            {"value": round(agg["average_latency_ms"], 1), "classification": "Derived"},
                "successful_calls":               {"value": agg["successful_calls"], "classification": "Actual"},
                "failed_calls":                   {"value": agg["failed_calls"], "classification": "Actual"},
                "fallback_events":                {"value": agg["fallback_events"], "classification": "Actual"},
                "unattributed_calls":             {"value": agg["unattributed_calls"], "classification": "Actual"},
            },
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_usage_by_day() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            """
            SELECT substr(timestamp, 1, 10) as day,
                   COUNT(*) as requests,
                   COALESCE(SUM(actual_cost_usd), 0) as cost,
                   COALESCE(SUM(total_tokens), 0) as total_tokens
            FROM openrouter_usage_ledger
            GROUP BY day
            ORDER BY day DESC
            LIMIT 90
            """
        ).fetchall()
        return {
            "available": True,
            "by_day": [
                {"date": r["day"], "requests": r["requests"],
                 "actual_cost_usd": round(r["cost"], 6), "total_tokens": r["total_tokens"]}
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_usage_by_model() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            """
            SELECT actual_model,
                   COUNT(*) as requests,
                   COALESCE(SUM(actual_cost_usd), 0) as cost,
                   COALESCE(SUM(input_tokens), 0) as input_tokens,
                   COALESCE(SUM(output_tokens), 0) as output_tokens,
                   COALESCE(SUM(total_tokens), 0) as total_tokens,
                   COALESCE(AVG(latency_ms), 0) as avg_latency_ms
            FROM openrouter_usage_ledger
            GROUP BY actual_model
            ORDER BY cost DESC
            """
        ).fetchall()
        return {
            "available": True,
            "by_model": [
                {
                    "model": r["actual_model"] or "(unknown)",
                    "requests": r["requests"],
                    "actual_cost_usd": round(r["cost"], 6),
                    "input_tokens": r["input_tokens"],
                    "output_tokens": r["output_tokens"],
                    "total_tokens": r["total_tokens"],
                    "average_latency_ms": round(r["avg_latency_ms"], 1),
                }
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_usage_by_agent() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            """
            SELECT agent_id,
                   COUNT(*) as requests,
                   COALESCE(SUM(actual_cost_usd), 0) as cost,
                   COALESCE(SUM(total_tokens), 0) as total_tokens
            FROM openrouter_usage_ledger
            GROUP BY agent_id
            ORDER BY cost DESC
            """
        ).fetchall()
        return {
            "available": True,
            "by_agent": [
                {"agent_id": r["agent_id"] or "(unattributed)", "requests": r["requests"],
                 "actual_cost_usd": round(r["cost"], 6), "total_tokens": r["total_tokens"]}
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_usage_by_policy() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            """
            SELECT policy_id,
                   COUNT(*) as requests,
                   COALESCE(SUM(actual_cost_usd), 0) as cost,
                   COALESCE(SUM(total_tokens), 0) as total_tokens
            FROM openrouter_usage_ledger
            GROUP BY policy_id
            ORDER BY cost DESC
            """
        ).fetchall()
        return {
            "available": True,
            "by_policy": [
                {"policy_id": r["policy_id"] or "(unattributed)", "requests": r["requests"],
                 "actual_cost_usd": round(r["cost"], 6), "total_tokens": r["total_tokens"]}
                for r in rows
            ],
        }
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()


def get_fallback_events() -> dict:
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        rows = conn.execute(
            f"SELECT {_SELECT_COLS} FROM openrouter_usage_ledger "
            "WHERE status = 'fallback_used' ORDER BY timestamp DESC LIMIT 200"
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


def get_ledger_rows(limit: int = 200) -> dict:
    """Full ledger table for the UI's ledger table (allow-listed columns only)."""
    conn = _connect()
    if conn is None:
        return _unavailable()
    try:
        limit = max(1, min(int(limit), 1000))
        rows = conn.execute(
            f"SELECT {_SELECT_COLS} FROM openrouter_usage_ledger "
            f"ORDER BY timestamp DESC LIMIT ?",
            (limit,),
        ).fetchall()
        return {"available": True, "rows": [_row_to_dict(r) for r in rows]}
    except Exception:
        return _unavailable("query_failed")
    finally:
        conn.close()
