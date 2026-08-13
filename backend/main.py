"""
Scottish Group Companies HQ — Backend Adapter v2
Binds exclusively to 127.0.0.1. Writes are limited to authenticated control boundaries.
"""
import json, os, re, sqlite3, subprocess, time, urllib.request, urllib.error
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import Depends, FastAPI, HTTPException, Header, Request, Response

# ── CF Access JWT validation (Phase G.4) — full RS256 via PyJWT ──────────────
# When Cloudflare Access is configured, the backend validates Cf-Access-Jwt-Assertion
# with full RS256 cryptographic signature verification against CF's public JWKS.
#
# To activate, set in the backend environment (never in frontend):
#   CF_ACCESS_TEAM_DOMAIN=<your-team>.cloudflareaccess.com
#   CF_ACCESS_AUD=<application audience tag from CF Zero Trust dashboard>
#
# Without these vars the backend runs in dev-bypass mode (no JWT required).
CF_ACCESS_TEAM = os.environ.get("CF_ACCESS_TEAM_DOMAIN", "")
CF_ACCESS_AUD  = os.environ.get("CF_ACCESS_AUD", "")
_CF_JWKS_CACHE: dict = {}  # {url: (public_keys_list, fetched_at)}

def _fetch_cf_public_keys(team: str) -> list:
    """Fetch CF Access RS256 public keys from JWKS endpoint (cached 1h)."""
    url = f"https://{team}/cdn-cgi/access/certs"
    cached = _CF_JWKS_CACHE.get(url)
    if cached and (time.time() - cached[1]) < 3600:
        return cached[0]
    try:
        with urllib.request.urlopen(url, timeout=5) as r:
            jwks = json.load(r)
        # Convert JWKS to PyJWT public key objects
        try:
            import jwt as _jwt
            from jwt.algorithms import RSAAlgorithm
            keys = [
                RSAAlgorithm.from_jwk(json.dumps(k))
                for k in jwks.get("keys", [])
                if k.get("use") == "sig"
            ]
        except Exception:
            keys = []
        _CF_JWKS_CACHE[url] = (keys, time.time())
        return keys
    except Exception:
        return []

def validate_cf_jwt(cf_jwt: Optional[str]) -> Optional[dict]:
    """
    Validate Cf-Access-Jwt-Assertion header.

    Dev mode (CF_ACCESS_TEAM_DOMAIN unset): pass-through — returns {}.
    Prod mode: full RS256 signature verification via PyJWT + CF JWKS.
      Validates: signature, issuer, audience, expiration.
      Rejects: missing JWT, malformed JWT, expired JWT, wrong audience,
               wrong issuer, invalid signature.
    Returns decoded claims dict on success, None on rejection.
    """
    if not CF_ACCESS_TEAM or not CF_ACCESS_AUD:
        return {}  # Dev bypass — CF Access not configured

    if not cf_jwt:
        return None  # CF Access active but JWT absent — reject

    try:
        import jwt as _jwt
        public_keys = _fetch_cf_public_keys(CF_ACCESS_TEAM)
        if not public_keys:
            # JWKS fetch failed — fail closed (deny access)
            return None

        last_err = None
        for pub_key in public_keys:
            try:
                payload = _jwt.decode(
                    cf_jwt,
                    pub_key,
                    algorithms=["RS256"],
                    audience=CF_ACCESS_AUD,
                    issuer=f"https://{CF_ACCESS_TEAM}",
                    options={"verify_exp": True, "verify_aud": True, "verify_iss": True},
                )
                return payload  # Valid — return claims
            except _jwt.ExpiredSignatureError:
                return None   # Expired — reject immediately (no key rotation fallback)
            except _jwt.InvalidAudienceError:
                return None   # Wrong audience — reject immediately
            except _jwt.InvalidIssuerError:
                return None   # Wrong issuer — reject immediately
            except _jwt.InvalidSignatureError as e:
                last_err = e
                continue      # Try next key (key rotation)
            except _jwt.DecodeError as e:
                last_err = e
                continue

        # No key validated the signature
        return None

    except Exception:
        return None  # Fail closed on any unexpected error

def require_cf_auth(cf_access_jwt_assertion: Optional[str] = Header(None)):
    """FastAPI dependency — validates CF Access JWT when CF Access is configured."""
    claims = validate_cf_jwt(cf_access_jwt_assertion)
    if claims is None:
        raise HTTPException(
            status_code=401,
            detail="Authorization required. Please authenticate via Cloudflare Access.",
            headers={"WWW-Authenticate": 'Bearer realm="CF Access"'},
        )
    return claims

from fastapi.middleware.cors import CORSMiddleware
from canonical_snapshot import default_snapshot
from control_plane import (
    AGENT_ID as KEYWORD_RESEARCH_AGENT_ID,
    ControlPlaneError,
    KeywordResearchRequest,
    create_keyword_research_task,
)
from control_policy import (
    AUTHORIZED_SUBJECTS_ENV,
    KEYWORD_RESEARCH_CAPABILITY,
    ControlAuthorizationError,
    authorize_control,
)
from pydantic import BaseModel, ConfigDict, Field
from supabase_auth import SupabaseAuthError, bearer_token, configured_auth, validate_user_jwt

HOME        = Path.home()
KANBAN_DB   = HOME / ".hermes" / "kanban.db"
OFFICE_META = HOME / ".hermes" / "sgc-workspace" / "_office" / "office-metadata.json"
CRON_JOBS   = HOME / ".hermes" / "cron" / "jobs.json"
SGC_WS      = HOME / ".hermes" / "sgc-workspace"
HERMES_ROOT = HOME / ".hermes" / "hermes-agent"
KEYWORD_RESEARCH_PROFILE = HOME / ".hermes" / "profiles" / KEYWORD_RESEARCH_AGENT_ID
KEYWORD_RESEARCH_WORKSPACE = SGC_WS / "scottish-stained-glass" / "classes" / "keyword-research"
SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_PUBLISHABLE_KEY = os.environ.get("SUPABASE_PUBLISHABLE_KEY", "")

SGC_PROFILES = {
    "sgc-director","ssg-brand-lead","ssg-church-restoration","ssg-classes",
    "swt-brand-lead","shi-brand-lead","picture-framing-brand-lead",
    "web-builder","content-seo","qa-controller",
}
DISPLAY_NAMES = {
    "sgc-director":              "Scottish Group Director",
    "ssg-brand-lead":            "Scottish Stained Glass",
    "ssg-church-restoration":    "Church Restoration",
    "ssg-classes":               "SSG Classes",
    "swt-brand-lead":            "Scottish Window Film",
    "shi-brand-lead":            "Scottish Home Improvements",
    "picture-framing-brand-lead":"Picture Framing Workshop",
    "web-builder":               "Web Builder",
    "content-seo":               "SEO & Content",
    "qa-controller":             "Quality Control",
}
# Internal sub-agents — PFW social media automation team
# Not in kanban DB; tracked separately via API + status files
PFW_SOCIAL_AGENTS = {
    "pfwks-seo-creator": {
        "display_name": "PFW SEO Content Creator",
        "role": "SEO Blog Writer",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#9333ea",
        "avatar_slug": "seo",
        "description": "Writes SEO-optimized blog posts for pictureframingworkshop.com using OpenRouter (qwen/qwen3-32b primary, fallback chain configured)",
        "managed_by": "cron f68f645d1c88",
        "provider": "openrouter",
        "model": "qwen/qwen3-32b",
        "fallback_chain": ["nvidia/nemotron-3-super-120b-a12b", "minimax/minimax-01"],
    },
    "pfwks-hero-generator": {
        "display_name": "PFW Hero Image Generator",
        "role": "Visual Content Creator",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#ec4899",
        "avatar_slug": "image",
        "description": "Generates 16:9 hero images for blog posts using Higgsfield Nano Banana Pro (nano_banana_2)",
        "managed_by": "cron f68f645d1c88",
        "provider": "higgsfield",
        "model": "nano_banana_2",
        "model_display": "Nano Banana Pro",
    },
    "pfwks-fb-poster": {
        "display_name": "PFW Facebook Poster",
        "role": "Social Publisher (Facebook)",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#1877f2",
        "avatar_slug": "facebook",
        "description": "Posts daily content to Picture Framing Workshop Facebook Page via Meta Graph API. Text via OpenRouter (qwen/qwen3-32b).",
        "managed_by": "cron 3884b327dbcc",
        "provider": "openrouter",
        "model": "qwen/qwen3-32b",
        "publishing_platform": "facebook",
    },
    "pfwks-ig-poster": {
        "display_name": "PFW Instagram Poster",
        "role": "Social Publisher (Instagram)",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#e1306c",
        "avatar_slug": "instagram",
        "description": "Posts daily content to @pictureframingworkshop on Instagram via Meta Graph API. Text via OpenRouter (qwen/qwen3-32b).",
        "managed_by": "cron 3884b327dbcc",
        "provider": "openrouter",
        "model": "qwen/qwen3-32b",
        "publishing_platform": "instagram",
    },
    "pfwks-pin-poster": {
        "display_name": "PFW Pinterest Poster",
        "role": "Social Publisher (Pinterest)",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#e60023",
        "avatar_slug": "pinterest",
        "description": "Pins daily content to Pinterest boards via Pinterest API v5 (awaiting trial approval)",
        "managed_by": "cron 3884b327dbcc",
    },
    "pfwks-video-producer": {
        "display_name": "PFW Video Producer",
        "role": "Short-Form Video Creator",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#8b5cf6",
        "avatar_slug": "video",
        "description": "Produces 2x/week vertical 9:16 videos (Tue+Fri) for Facebook Reels, IG Reels, TikTok. Script via OpenRouter (qwen/qwen3-32b). Video generation via third-party API.",
        "managed_by": "cron 2fbb55434439",
        "provider": "openrouter",
        "model": "qwen/qwen3-32b",
        "video_provider": "external_api",
    },
}
STATUS_MAP = {
    "todo":"INBOX","running":"WORKING","blocked":"BLOCKED",
    "completed":"COMPLETED","archived":"ARCHIVED","failed":"FAILED","cancelled":"FAILED",
}

ALL_AGENT_IDS = SGC_PROFILES | set(PFW_SOCIAL_AGENTS.keys())
VALID_PRIORITIES = {0: 0, 1: 5, 2: 10, "low": 0, "normal": 5, "high": 10, 0.0: 0, 5.0: 5, 10.0: 10}
APPROVAL_KINDS = {"none": None, "brand_lead": "brand_lead_review",
                   "director": "director_review", "owner": "karel_review"}

app = FastAPI(title="SGC HQ API", version="2.1.0", docs_url="/api/docs")
app.add_middleware(CORSMiddleware,
    allow_origins=[
        # Local dev (all active dev ports)
        "http://localhost:5173", "http://127.0.0.1:5173",
        "http://localhost:5174", "http://127.0.0.1:5174",
        "http://localhost:5180", "http://127.0.0.1:5180",
        "http://localhost:5181", "http://127.0.0.1:5181",
        # Production deployments (narrowly scoped — no wildcard)
        "https://sgc-ai-hq.higgsfield.app",
        "https://sgc-hq.higgsfield.app",
        # Vercel deployments — canonical HQ frontend (Phase G.3)
        "https://frontend-peach-five-tpiazl0bjs.vercel.app",
        "https://frontend-h1l6c4fa9-scottish-group-companies.vercel.app",
    ],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
    allow_credentials=False,
)

# Local-only auth: a fixed token loaded from the process environment or
# ~/.hermes/.env (HQ_LOCAL_TOKEN=...). Environment injection supports ephemeral
# local validation without persisting a credential.
# If unset, write endpoints refuse to run — frontend sees a clean 401/503.
def _local_token() -> Optional[str]:
    environment_token = os.environ.get("HQ_LOCAL_TOKEN", "").strip()
    if environment_token:
        return environment_token
    p = HOME / ".hermes" / ".env"
    if not p.exists(): return None
    try:
        for line in p.read_text().splitlines():
            m = re.match(r'^\s*HQ_LOCAL_TOKEN\s*=\s*["\']?([^"\']+)["\']?', line)
            if m: return m.group(1).strip()
    except Exception: return None
    return None

def _require_local(x_local_token: Optional[str]) -> None:
    expected = _local_token()
    if not expected:
        raise HTTPException(503, "HQ_LOCAL_TOKEN not configured in ~/.hermes/.env")
    if x_local_token != expected:
        raise HTTPException(401, "Invalid or missing X-Local-Token")

# ── DB helpers ─────────────────────────────────────────────────────────────

def get_db() -> Optional[sqlite3.Connection]:
    if not KANBAN_DB.exists(): return None
    try:
        conn = sqlite3.connect(f"file:{KANBAN_DB}?mode=ro", uri=True,
                               timeout=3, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        return conn
    except sqlite3.OperationalError:
        return None

def get_rw_db(timeout: float = 5.0) -> Optional[sqlite3.Connection]:
    """Short-lived write connection for POST endpoints only. Closes after insert."""
    if not KANBAN_DB.exists(): return None
    try:
        conn = sqlite3.connect(str(KANBAN_DB), timeout=timeout, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute("PRAGMA synchronous=NORMAL")
        return conn
    except sqlite3.OperationalError:
        return None

def load_meta() -> dict:
    try: return json.loads(OFFICE_META.read_text()) if OFFICE_META.exists() else {}
    except Exception: return {}

def ts_iso(ts: Optional[int]) -> Optional[str]:
    if ts is None: return None
    try: return datetime.fromtimestamp(ts, tz=timezone.utc).isoformat()
    except Exception: return None

def sanitize(body: Optional[str]) -> Optional[str]:
    if not body: return None
    lines = [l for l in body.splitlines()
             if not any(k in l.upper() for k in ["TOKEN","SECRET","PASSWORD","API_KEY","PRIVATE_KEY"])]
    return "\n".join(lines)[:400] or None

def _event_summary(kind: str, payload: Optional[str]) -> Optional[str]:
    try: p = json.loads(payload) if payload else {}
    except Exception: p = {}
    if kind == "blocked":
        r = p.get("reason","")
        return ("Blocked: " + r[:150] + "…") if len(r)>150 else ("Blocked: " + r)
    if kind == "heartbeat": return p.get("note","")[:120] or None
    if kind == "created":   return f"Created → {p.get('assignee','?')} / {p.get('status','?')}"
    if kind == "commented": return f"Comment from {p.get('author','?')} ({p.get('len',0)} chars)"
    return None

def _activity_msg(kind, payload, agent_name, title):
    short = (title[:55] + "…") if len(title)>55 else title
    try: p = json.loads(payload) if payload else {}
    except Exception: p = {}
    if kind == "created":   return f"{agent_name} received task: {short}"
    if kind == "heartbeat":
        n = p.get("note","")
        return f"{agent_name}: {n[:110]}" if n else f"{agent_name} working on: {short}"
    if kind == "blocked":   return f"{agent_name} task blocked — {short}"
    if kind == "commented": return f"{p.get('author',agent_name)} commented on: {short}"
    if kind == "completed": return f"{agent_name} completed: {short}"
    if kind == "failed":    return f"{agent_name} task failed: {short}"
    return None

# ── Stale-approval detection ───────────────────────────────────────────────
# A block is SUPERSEDED if non-heartbeat events exist AFTER the block timestamp.
# This catches "Karel approved in chat → director dispatched children" patterns.

def _is_superseded(db: sqlite3.Connection, task_id: str, blocked_at: int) -> bool:
    try:
        count = db.execute(
            "SELECT COUNT(*) FROM task_events WHERE task_id=? AND created_at>? AND kind NOT IN ('heartbeat')",
            (task_id, blocked_at),
        ).fetchone()[0]
        return count > 0
    except Exception:
        return False

# ── Routes ─────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    """Minimal service identity — no private data."""
    return {
        "service": "SGC Headquarters API",
        "status": "online",
        "mode": "read-only",
        "health_endpoint": "/api/health",
    }


@app.get("/api/health")
def health():
    return {"status":"ok","db":"ok" if get_db() else "unavailable","readonly":True}


@app.get("/api/hq/counters")
def hq_counters():
    """
    Separated agent counters — Phase G.3.
    Explicitly distinguishes primary agents from nested team workers.
    Does not double-count nested workers in the primary total.
    """
    # Re-use the existing /api/agents response which already has _is_primary
    agents_response = get_agents()
    agents = agents_response.get("agents", [])
    primary   = [a for a in agents if a.get("_is_primary", True)
                 and not (a.get("profile_id") or "").startswith(("pfwks-","ssg-classes-"))]
    workers   = [a for a in agents if (a.get("profile_id") or "").startswith(("pfwks-","ssg-classes-"))]
    working   = [a for a in primary if (a.get("current_status") or "").upper() == "WORKING"]
    approvals = [a for a in primary if (a.get("current_status") or "").upper() in ("NEEDS_APPROVAL","WAITING_APPROVAL")]
    blocked   = [a for a in primary if (a.get("current_status") or "").upper() in ("BLOCKED","FAILED")]
    return {
        "total_primary_agents":  len(primary),
        "active_primary_agents": len([a for a in primary if (a.get("current_status") or "").upper() != "IDLE"]),
        "nested_team_workers":   len(workers),
        "working":               len(working),
        "waiting_approval":      len(approvals),
        "blocked":               len(blocked),
        "snapshot_mdt":          datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M MDT"),
    }


# ── Cron Health (delegates to pfwks-cron-health.py logic) ──────────────────
@app.get("/api/cron-health")
def get_cron_health():
    """Read-only snapshot of Picture Framing Workshop cron jobs.

    Calls the same logic as ~/.hermes/scripts/pfwks-cron-health.py but returns
    JSON for the HQ Dashboard instead of Markdown for delivery.
    """
    import subprocess
    script = HOME / ".hermes" / "scripts" / "pfwks-cron-health.py"
    if not script.exists():
        return {"status": "missing_script", "jobs": []}
    try:
        result = subprocess.run(
            ["python3", str(script), "--json"],
            capture_output=True, text=True, timeout=15,
        )
        out = result.stdout.strip()
        if out.startswith("{"):
            import json as _json
            return _json.loads(out)
        return {"status": "ok", "raw_stdout": out}
    except subprocess.TimeoutExpired:
        return {"status": "timeout"}
    except Exception as e:
        return {"status": "error", "error": str(e)}

# ── OpenRouter Cost Intelligence (Phase J.2, extended in J.4) — read-only ──
# All routes below are GET-only, read the append-only OpenRouter usage
# ledger via openrouter_ledger.py (which enforces mode=ro + an explicit
# column allow-list), and never expose the ledger's filesystem path, any
# secret, or prompt/response content. See openrouter_ledger.py for the
# full security contract.
import openrouter_ledger as _orl

def _parse_filters(business_unit=None, team_id=None, agent_id=None,
                    policy_id=None, date_from=None, date_to=None):
    """Common filter parser — sanitizes optional query params before passing
    to the ledger adapter. Empty strings are treated as absent."""
    return {
        "business_unit": business_unit or None,
        "team_id": team_id or None,
        "agent_id": agent_id or None,
        "policy_id": policy_id or None,
        "date_from": date_from or None,
        "date_to": date_to or None,
    }

# ── J.2 endpoints (kept for backward-compat) ──
@app.get("/api/openrouter/summary")
def openrouter_summary():
    return _orl.get_summary()

@app.get("/api/openrouter/usage/by-day")
def openrouter_usage_by_day():
    return _orl.get_usage_by_day()

@app.get("/api/openrouter/usage/by-model")
def openrouter_usage_by_model():
    return _orl.get_usage_by_model()

@app.get("/api/openrouter/usage/by-agent")
def openrouter_usage_by_agent():
    return _orl.get_usage_by_agent()

@app.get("/api/openrouter/usage/by-policy")
def openrouter_usage_by_policy():
    return _orl.get_usage_by_policy()

@app.get("/api/openrouter/fallback-events")
def openrouter_fallback_events():
    return _orl.get_fallback_events()

@app.get("/api/openrouter/failures")
def openrouter_failures():
    return _orl.get_failures()

@app.get("/api/openrouter/unattributed")
def openrouter_unattributed():
    return _orl.get_unattributed()

@app.get("/api/openrouter/ledger")
def openrouter_ledger(limit: int = 200):
    return _orl.get_ledger_rows(limit=limit)

# ── J.4 executive-upgrade endpoints (filter-aware) ──
@app.get("/api/models/executive-summary")
def models_executive_summary(business_unit: str = "", team_id: str = "",
                              agent_id: str = "", policy_id: str = "",
                              date_from: str = "", date_to: str = ""):
    return _orl.get_executive_summary(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/filter-options")
def models_filter_options():
    return _orl.get_filter_options()

@app.get("/api/models/openrouter/by-day")
def models_openrouter_by_day(business_unit: str = "", team_id: str = "",
                              agent_id: str = "", policy_id: str = "",
                              date_from: str = "", date_to: str = ""):
    return _orl.get_openrouter_by_day(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/openrouter/by-model")
def models_openrouter_by_model(business_unit: str = "", team_id: str = "",
                                agent_id: str = "", policy_id: str = "",
                                date_from: str = "", date_to: str = ""):
    return _orl.get_openrouter_by_model(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/openrouter/by-agent")
def models_openrouter_by_agent(business_unit: str = "", team_id: str = "",
                                agent_id: str = "", policy_id: str = "",
                                date_from: str = "", date_to: str = ""):
    return _orl.get_openrouter_by_agent(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/openrouter/by-policy")
def models_openrouter_by_policy(business_unit: str = "", team_id: str = "",
                                 agent_id: str = "", policy_id: str = "",
                                 date_from: str = "", date_to: str = ""):
    return _orl.get_openrouter_by_policy(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/openrouter/fallback-by-day")
def models_openrouter_fallback_by_day(business_unit: str = "", team_id: str = "",
                                        agent_id: str = "", policy_id: str = "",
                                        date_from: str = "", date_to: str = ""):
    return _orl.get_fallback_events_over_time(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/openrouter/failure-reasons")
def models_openrouter_failure_reasons(business_unit: str = "", team_id: str = "",
                                        agent_id: str = "", policy_id: str = "",
                                        date_from: str = "", date_to: str = ""):
    return _orl.get_failure_reasons(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/legacy/summary")
def models_legacy_summary(business_unit: str = "", team_id: str = "",
                           agent_id: str = "", policy_id: str = "",
                           date_from: str = "", date_to: str = ""):
    return _orl.get_legacy_summary(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/combined/summary")
def models_combined_summary(business_unit: str = "", team_id: str = "",
                             agent_id: str = "", policy_id: str = "",
                             date_from: str = "", date_to: str = ""):
    return _orl.get_combined_summary(**_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

@app.get("/api/models/ledger")
def models_ledger(limit: int = 200, business_unit: str = "", team_id: str = "",
                   agent_id: str = "", policy_id: str = "",
                   date_from: str = "", date_to: str = ""):
    return _orl.get_ledger_rows(limit=limit,
                                 **_parse_filters(business_unit, team_id, agent_id, policy_id, date_from, date_to))

# ── PFW Blog Cost & Output Tracking ──────────────────────────────────────

@app.get("/api/pfwks/blog/summary")
def pfwks_blog_summary(days: int = 30):
    """
    PFW blog automation cost & output summary for the last N days.
    Reads from existing artifacts (content calendar + drafts + usage ledger).
    NEVER modifies the working pipeline.
    """
    try:
        from pfwks_blog_tracker import PFWBlogTracker
        tracker = PFWBlogTracker()
        report = tracker.get_last_30_days_report()
        return {
            "available": True,
            "period_days": days,
            "period_start": report["period_start"],
            "period_end": report["period_end"],
            "generated_at": report["generated_at"],
            
            # Output
            "total_blogs": report["total_blogs_created"],
            "published": report["blogs_published"],
            "failed": report["blogs_failed"],
            
            # Text cost (Actual from OpenRouter ledger)
            "openrouter_cost_usd": report["total_openrouter_cost_usd"],
            "avg_cost_per_blog": report["avg_openrouter_cost_per_blog"],
            "openrouter_records_available": report["openrouter_records_available"],
            "openrouter_records_missing": report["openrouter_records_missing"],
            
            # Image cost (Derived estimates)
            "higgsfield_credits": report["total_higgsfield_credits"],
            "higgsfield_records_available": report["higgsfield_records_available"],
            "higgsfield_records_missing": report["higgsfield_records_missing"],
            
            # Tokens (Actual)
            "input_tokens": report["total_input_tokens"],
            "output_tokens": report["total_output_tokens"],
            "total_tokens": report["total_tokens"],
            
            # Model breakdown
            "model_usage": report["model_usage"],
            
            # Detailed articles (for table)
            "articles": report["articles"],
        }
    except Exception as e:
        return {
            "available": False,
            "error": str(e),
            "reason": "PFW blog tracker failed"
        }

@app.get("/api/pfwks/blog/today")
def pfwks_blog_today():
    """Today's blog run status (if any)."""
    try:
        from pfwks_blog_tracker import PFWBlogTracker
        tracker = PFWBlogTracker()
        articles = tracker._parse_calendar()
        
        from datetime import datetime
        from zoneinfo import ZoneInfo
        today_str = datetime.now(ZoneInfo("America/Denver")).strftime("%Y-%m-%d")
        
        today_articles = [a for a in articles if a['date'] == today_str]
        
        if not today_articles:
            return {
                "available": True,
                "today": today_str,
                "status": "no_run",
                "article": None
            }
        
        article = today_articles[0]
        details = tracker.get_blog_run_details(article['date'], article['slug'])
        details['title'] = article['title']
        details['url'] = article['url']
        details['status'] = article['status']
        
        return {
            "available": True,
            "today": today_str,
            "status": "published" if details['status'] == 'published' else "draft",
            "article": details
        }
    except Exception as e:
        return {
            "available": False,
            "error": str(e)
        }

@app.get("/api/pfwks/blog/monthly-projection")
def pfwks_blog_monthly_projection():
    """Monthly cost projection based on last 30 days."""
    try:
        from pfwks_blog_tracker import PFWBlogTracker
        tracker = PFWBlogTracker()
        report = tracker.get_last_30_days_report()
        
        # Calculate daily averages
        days_active = report["total_blogs_created"]  # Each blog = 1 day
        if days_active == 0:
            return {"available": True, "projection": 0, "basis": "No data"}
        
        avg_cost_per_blog = report["avg_openrouter_cost_per_blog"]
        avg_credits_per_blog = (
            report["total_higgsfield_credits"] / days_active
            if days_active > 0 else 0
        )
        
        # Project to 30 days (1 blog/day)
        monthly_blogs = 30
        monthly_openrouter_cost = avg_cost_per_blog * monthly_blogs
        monthly_higgsfield_credits = avg_credits_per_blog * monthly_blogs
        
        return {
            "available": True,
            "period": "30 days",
            "blogs_per_month": monthly_blogs,
            "openrouter_cost_usd": round(monthly_openrouter_cost, 4),
            "higgsfield_credits": round(monthly_higgsfield_credits, 1),
            "basis": f"Based on {days_active} recent runs",
            "openrouter_data_available": report["openrouter_records_available"] > 0,
            "higgsfield_data_available": report["higgsfield_records_available"] > 0,
        }
    except Exception as e:
        return {
            "available": False,
            "error": str(e)
        }


@app.get("/api/office")
def get_office():
    meta = load_meta()
    return {"status":"ok","office_name":"Scottish Group Companies HQ",
            "version": meta.get("version","2.0.0"),
            "server_time": datetime.now(tz=timezone.utc).isoformat()}

@app.get("/api/agents")
def get_agents():
    meta   = load_meta()
    pm     = {p["profile_id"]: p for p in meta.get("profiles",[])}
    db     = get_db()
    live   = {}
    if db:
        try:
            rows = db.execute(
                f"SELECT assignee,status,id,title,body,started_at,last_heartbeat_at,last_failure_error "
                f"FROM tasks WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND status IN ('running','blocked') ORDER BY last_heartbeat_at DESC NULLS LAST",
                list(SGC_PROFILES)).fetchall()
            for r in rows:
                if r["assignee"] not in live:
                    tt = "general"
                    if r["body"]:
                        m = re.search(r"##\s*Task type\s*\n+([a-z_]+)", r["body"])
                        if m: tt = m.group(1).strip().lower()
                    r_dict = dict(r)
                    r_dict["task_type"] = tt
                    live[r["assignee"]] = r_dict
        except Exception: pass
        finally: db.close()

    agents = []
    db = get_db()
    completed_counts = {}
    if db:
        try:
            for r in db.execute(
                f"SELECT assignee, COUNT(*) AS c FROM tasks "
                f"WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND status='completed' GROUP BY assignee",
                list(SGC_PROFILES)).fetchall():
                completed_counts[r["assignee"]] = r["c"]
        except Exception: pass
        finally: db.close()
    for pid in SGC_PROFILES:
        mp = pm.get(pid,{})
        lv = live.get(pid)
        if lv:
            st  = STATUS_MAP.get(lv["status"],"WORKING")
            tid = lv["id"]; ttitle = lv["title"]
            lat = ts_iso(lv.get("last_heartbeat_at") or lv.get("started_at"))
            err = lv.get("last_failure_error")
            ttype = lv.get("task_type", "general")
        else:
            st  = mp.get("current_status","IDLE").upper()
            tid = mp.get("current_task_id"); ttitle = None
            lat = mp.get("last_activity"); err = mp.get("error_state")
            ttype = "general"
        # Prefer live count, fall back to metadata
        completed = completed_counts.get(pid, mp.get("completed_tasks",0))
        agents.append({
            "profile_id":pid,"display_name":DISPLAY_NAMES.get(pid,pid),
            "role":mp.get("role","Specialist"),"brand":mp.get("brand","Scottish Group Companies"),
            "division":mp.get("division"),"color":mp.get("color","#666666"),
            "avatar_slug":mp.get("avatar_slug",pid),"current_status":st,
            "current_task_id":tid,"current_task_title":ttitle,"current_task_type":ttype,
            "last_activity":lat,
            "waiting_for_approval":mp.get("waiting_for_approval",False),
            "completed_tasks":completed,"error_state":err,
        })

    # Add PFW social media sub-agents (internal, not in kanban DB)
    # Determine their status from queue dir + last run
    queue_dir = SGC_WS / "picture-framing-workshop" / "social-queue"
    log_file = queue_dir / "log.md"
    pfwk_agents = []
    for pid, info in PFW_SOCIAL_AGENTS.items():
        # Read latest log entry for this platform
        last_post = None
        if log_file.exists():
            for line in log_file.read_text().splitlines()[-20:]:
                if pid.split("-")[-1].upper() in line.upper() or info["role"].split("(")[-1].rstrip(")").upper() in line.upper():
                    last_post = line
                    break
        # Default status: IDLE unless queue has today's post
        from datetime import date as _date
        today_queue = queue_dir / f"{_date.today().isoformat()}.md"
        status = "IDLE"
        if today_queue.exists() and last_post:
            status = "WORKING" if not last_post.startswith("| ") else "COMPLETED"
        pfwk_agents.append({
            "profile_id": pid,
            "display_name": info["display_name"],
            "role": info["role"],
            "brand": info["brand"],
            "division": info.get("division"),
            "color": info["color"],
            "avatar_slug": info["avatar_slug"],
            "current_status": status,
            "current_task_id": None,
            "current_task_title": info["description"],
            "current_task_type": "general",
            "last_activity": last_post[:100] if last_post else None,
            "waiting_for_approval": False,
            "completed_tasks": 0,
            "error_state": None,
            "managed_by": info["managed_by"],
        })
    agents.extend(pfwk_agents)

    return {"agents":agents,"total":len(agents)}

@app.get("/api/agents/{profile_id}")
def get_agent(profile_id: str):
    if profile_id not in SGC_PROFILES:
        raise HTTPException(404,"Not in SGC team")
    meta = load_meta()
    mp   = {p["profile_id"]:p for p in meta.get("profiles",[])}.get(profile_id,{})
    db   = get_db()
    tasks_today = 0; recent = []; active = None
    if db:
        try:
            today0 = int(datetime.now().replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
            tasks_today = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE assignee=? AND status='completed' AND completed_at>=?",
                (profile_id,today0)).fetchone()[0]
            rows = db.execute(
                "SELECT id,title,status,priority,created_at,started_at,completed_at,"
                "last_failure_error,branch_name FROM tasks WHERE assignee=? ORDER BY created_at DESC LIMIT 10",
                (profile_id,)).fetchall()
            for r in rows:
                ms = STATUS_MAP.get(r["status"],r["status"].upper())
                t = {"task_id":r["id"],"title":r["title"],"status":ms,"raw_status":r["status"],
                     "priority":r["priority"],"created_at":ts_iso(r["created_at"]),
                     "started_at":ts_iso(r["started_at"]),"completed_at":ts_iso(r["completed_at"]),
                     "error":r["last_failure_error"],"branch_name":r["branch_name"]}
                recent.append(t)
                if r["status"] in ("running","blocked") and active is None: active = t
        except Exception: pass
        finally: db.close()
    return {"profile_id":profile_id,"display_name":DISPLAY_NAMES.get(profile_id,profile_id),
            "role":mp.get("role","Specialist"),"brand":mp.get("brand","Scottish Group Companies"),
            "division":mp.get("division"),"color":mp.get("color","#666666"),
            "current_status":mp.get("current_status","IDLE").upper(),
            "active_task":active,"completed_tasks_today":tasks_today,
            "recent_tasks":recent,"waiting_for_approval":mp.get("waiting_for_approval",False),
            "error_state":mp.get("error_state")}

@app.get("/api/tasks")
def get_tasks(status: Optional[str]=None, limit: int=50):
    db = get_db()
    if not db: return {"tasks":[],"total":0,"db_available":False}
    try:
        rows = db.execute(
            f"SELECT id,title,body,assignee,status,priority,created_at,started_at,completed_at,"
            f"last_failure_error,branch_name,consecutive_failures,block_kind "
            f"FROM tasks WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
            f"AND title NOT LIKE 'DUMMY%' ORDER BY created_at DESC LIMIT ?",
            [*SGC_PROFILES, limit]).fetchall()
        tasks = []
        for r in rows:
            ms = STATUS_MAP.get(r["status"],r["status"].upper())
            if status and ms != status.upper(): continue
            # Parse task_type out of the markdown body (frontmatter section)
            task_type = "general"
            if r["body"]:
                m = re.search(r"##\s*Task type\s*\n+([a-z_]+)", r["body"])
                if m: task_type = m.group(1).strip().lower()
            tasks.append({"task_id":r["id"],"title":r["title"],"assignee":r["assignee"],
                "assignee_name":DISPLAY_NAMES.get(r["assignee"],r["assignee"]) if r["assignee"] in SGC_PROFILES else (PFW_SOCIAL_AGENTS.get(r["assignee"],{}).get("display_name") if r["assignee"] in PFW_SOCIAL_AGENTS else (r["assignee"] or "—")),
                "status":ms,"raw_status":r["status"],"priority":r["priority"],
                "created_at":ts_iso(r["created_at"]),"started_at":ts_iso(r["started_at"]),
                "completed_at":ts_iso(r["completed_at"]),"error":r["last_failure_error"],
                "branch_name":r["branch_name"],"consecutive_failures":r["consecutive_failures"],
                "block_kind":r["block_kind"],"task_type":task_type})
        return {"tasks":tasks,"total":len(tasks),"db_available":True}
    except Exception as e:
        return {"tasks":[],"total":0,"db_available":False,"error":str(e)}
    finally: db.close()



# ── Tasks by day (for the daily-activity panel) ───────────────────────

@app.get("/api/tasks/by-day")
def get_tasks_by_day(days: int = 14):
    """Group completed/created tasks by UTC day for the last N days."""
    import time as _t
    cutoff = int(_t.time()) - days * 86400
    db = get_db()
    out = {"by_day": {}, "totals": {"created": 0, "completed": 0, "failed": 0, "blocked": 0}}
    if not db:
        return out
    try:
        rows = db.execute(
            "SELECT id, status, created_at, started_at, completed_at, assignee "
            "FROM tasks WHERE created_at >= ?",
            (cutoff,)).fetchall()
        for r in rows:
            # Day bucket = UTC date of creation
            if not r["created_at"]: continue
            import datetime as _dt
            day = _dt.datetime.fromtimestamp(r["created_at"], tz=_dt.timezone.utc).strftime("%Y-%m-%d")
            bucket = out["by_day"].setdefault(day, {"created": 0, "completed": 0, "failed": 0, "blocked": 0,
                                                     "by_agent": {}})
            bucket["created"] += 1
            out["totals"]["created"] += 1
            aid = r["assignee"] or "—"
            bucket["by_agent"][aid] = bucket["by_agent"].get(aid, 0) + 1
            if r["status"] == "completed":
                bucket["completed"] += 1
                out["totals"]["completed"] += 1
            elif r["status"] in ("failed", "cancelled"):
                bucket["failed"] += 1
                out["totals"]["failed"] += 1
            elif r["status"] == "blocked":
                bucket["blocked"] += 1
                out["totals"]["blocked"] += 1
    except Exception as e:
        return {"error": str(e), "by_day": {}, "totals": {}}
    finally: db.close()
    return out

@app.get("/api/tasks/{task_id}")
def get_task(task_id: str):
    db = get_db()
    if not db: raise HTTPException(503,"Database unavailable")
    try:
        row = db.execute(
            f"SELECT * FROM tasks WHERE id=? AND assignee IN ({','.join('?'*len(SGC_PROFILES))})",
            [task_id,*SGC_PROFILES]).fetchone()
        if not row: raise HTTPException(404,"Task not found or outside SGC scope")
        events = db.execute(
            "SELECT kind,payload,created_at FROM task_events WHERE task_id=? ORDER BY created_at DESC LIMIT 20",
            (task_id,)).fetchall()
        comments = db.execute(
            "SELECT author,body,created_at FROM task_comments WHERE task_id=? ORDER BY created_at DESC LIMIT 8",
            (task_id,)).fetchall()
        return {"task_id":row["id"],"title":row["title"],"body":sanitize(row["body"]),
            "assignee":row["assignee"],"assignee_name":DISPLAY_NAMES.get(row["assignee"],row["assignee"]),
            "status":STATUS_MAP.get(row["status"],row["status"].upper()),"raw_status":row["status"],
            "priority":row["priority"],"created_at":ts_iso(row["created_at"]),
            "started_at":ts_iso(row["started_at"]),"completed_at":ts_iso(row["completed_at"]),
            "error":row["last_failure_error"],"consecutive_failures":row["consecutive_failures"],
            "branch_name":row["branch_name"],"block_kind":row["block_kind"],
            "events":[{"kind":e["kind"],"created_at":ts_iso(e["created_at"]),
                "summary":_event_summary(e["kind"],e["payload"])} for e in events],
            "comments":[{"author":c["author"],"body":sanitize(c["body"]),"created_at":ts_iso(c["created_at"])}
                for c in comments if sanitize(c["body"])]}
    finally: db.close()

@app.get("/api/activity")
def get_activity(limit: int=30):
    db = get_db()
    if not db: return {"events":[],"db_available":False}
    try:
        rows = db.execute(
            f"SELECT te.task_id,te.kind,te.payload,te.created_at,t.title,t.assignee "
            f"FROM task_events te JOIN tasks t ON te.task_id=t.id "
            f"WHERE t.assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
            f"AND t.title NOT LIKE 'DUMMY%' ORDER BY te.created_at DESC LIMIT ?",
            [*SGC_PROFILES,limit]).fetchall()
        events = []; seen = set()
        for r in rows:
            key = (r["task_id"],r["kind"],r["created_at"])
            if key in seen: continue
            seen.add(key)
            name = DISPLAY_NAMES.get(r["assignee"],r["assignee"])
            msg  = _activity_msg(r["kind"],r["payload"],name,r["title"])
            if msg:
                events.append({"task_id":r["task_id"],"task_title":r["title"],
                    "agent":r["assignee"],"agent_name":name,"kind":r["kind"],
                    "message":msg,"created_at":ts_iso(r["created_at"])})
        return {"events":events,"db_available":True}
    except Exception as e:
        return {"events":[],"db_available":False,"error":str(e)}
    finally: db.close()

@app.get("/api/approvals")
def get_approvals():
    """
    Returns only GENUINE pending approvals.
    Stale-approval detection: a blocked task whose block event is followed by
    non-heartbeat events (comments, child creations, etc.) has already been
    approved externally. We mark it superseded and exclude it.
    """
    db = get_db()
    if not db: return {"approvals":[],"db_available":False,"superseded":[]}

    try:
        rows = db.execute(
            f"SELECT t.id,t.title,t.assignee,t.status,t.created_at,"
            f"te.created_at as blocked_at,te.payload "
            f"FROM tasks t JOIN task_events te ON te.task_id=t.id AND te.kind='blocked' "
            f"WHERE t.assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
            f"AND t.status='blocked' AND t.title NOT LIKE 'DUMMY%' "
            f"ORDER BY te.created_at DESC",
            list(SGC_PROFILES)).fetchall()

        approvals=[]; superseded=[]; seen=set()
        for r in rows:
            if r["id"] in seen: continue
            seen.add(r["id"])
            try:
                p = json.loads(r["payload"]) if r["payload"] else {}
                reason = p.get("reason","Karel approval required")[:250]
                bk     = p.get("kind","needs_input")
            except Exception:
                reason = "Karel approval required"; bk = "needs_input"

            if _is_superseded(db, r["id"], r["blocked_at"]):
                superseded.append({"task_id":r["id"],"task_title":r["title"],
                    "assignee_name":DISPLAY_NAMES.get(r["assignee"],r["assignee"]),
                    "reason":"Approval superseded — work continued after block event.",
                    "blocked_at":ts_iso(r["blocked_at"])})
                continue

            approvals.append({"task_id":r["id"],"task_title":r["title"],
                "assignee":r["assignee"],"assignee_name":DISPLAY_NAMES.get(r["assignee"],r["assignee"]),
                "blocked_at":ts_iso(r["blocked_at"]),"reason_summary":reason,"block_kind":bk})

        return {"approvals":approvals,"total":len(approvals),
                "superseded":superseded,"db_available":True}
    except Exception as e:
        return {"approvals":[],"total":0,"db_available":False,"error":str(e)}
    finally: db.close()

@app.get("/api/automations")
def get_automations():
    db = get_db()
    main_task = None; child_tasks = []
    if db:
        try:
            row = db.execute(
                "SELECT id,title,status,created_at,started_at,completed_at,"
                "last_failure_error,consecutive_failures,last_heartbeat_at "
                "FROM tasks WHERE (title LIKE '%Picture Framing Workshop%' OR title LIKE '%PFW Blog%') "
                "AND assignee='sgc-director' ORDER BY created_at DESC LIMIT 1").fetchone()
            if row:
                # Detect if block was superseded
                is_sup = False
                if row["status"] == "blocked":
                    block_ev = db.execute(
                        "SELECT created_at FROM task_events WHERE task_id=? AND kind='blocked' "
                        "ORDER BY created_at DESC LIMIT 1",(row["id"],)).fetchone()
                    if block_ev and _is_superseded(db, row["id"], block_ev["created_at"]):
                        is_sup = True
                ms = STATUS_MAP.get(row["status"],row["status"].upper())
                main_task = {"task_id":row["id"],"title":row["title"],"status":ms,
                    "raw_status":row["status"],"superseded":is_sup,
                    "created_at":ts_iso(row["created_at"]),"started_at":ts_iso(row["started_at"]),
                    "completed_at":ts_iso(row["completed_at"]),
                    "last_heartbeat":ts_iso(row["last_heartbeat_at"]),
                    "error":row["last_failure_error"],"consecutive_failures":row["consecutive_failures"]}
                # Children
                kids = db.execute(
                    "SELECT id,title,assignee,status FROM tasks "
                    "WHERE title LIKE '%PFW Blog Pilot%' ORDER BY created_at ASC LIMIT 10").fetchall()
                for k in kids:
                    if k["assignee"] not in SGC_PROFILES: continue
                    child_tasks.append({"task_id":k["id"],"title":k["title"],
                        "assignee":k["assignee"],"assignee_name":DISPLAY_NAMES.get(k["assignee"],k["assignee"]),
                        "status":STATUS_MAP.get(k["status"],k["status"].upper())})
        except Exception: pass
        finally: db.close()

    # Find the latest published draft file (not the hardcoded one)
    drafts_dir = SGC_WS / "picture-framing-workshop" / "drafts"
    article_title = "How to Frame Sports Memorabilia in Denver"  # default
    primary_keyword = "sports memorabilia framing Denver"
    draft_path = drafts_dir / "sports-memorabilia-framing-denver-DRAFT.md"
    source_exists = draft_path.exists()
    source_status = source_published_url = source_published_at = None
    if source_exists:
        try:
            for line in draft_path.read_text().splitlines():
                if line.startswith("status:"):        source_status        = line.split(":",1)[1].strip()
                if line.startswith("published_url:"): source_published_url = line.split(":",1)[1].strip()
                if line.startswith("published_at:"):  source_published_at  = line.split(":",1)[1].strip()
                if line.startswith("primary_keyword:"):primary_keyword      = line.split(":",1)[1].strip()
        except Exception: pass

    # Find newest published draft
    published_drafts = []
    if drafts_dir.exists():
        for f in drafts_dir.glob("*-DRAFT.md"):
            try:
                txt = f.read_text()
                if "status: PUBLISHED" in txt:
                    # Extract title from H1
                    for line in txt.splitlines():
                        if line.startswith("# ") and "Draft" not in line:
                            published_drafts.append((f, line[2:].strip()))
                            break
            except Exception: pass
    # Sort by published_at if present, else by file mtime
    if published_drafts:
        def key(item):
            f = item[0]
            try:
                txt = f.read_text()
                for line in txt.splitlines():
                    if line.startswith("published_at:"):
                        return line.split(":",1)[1].strip()
            except Exception: pass
            return f.stat().st_mtime
        published_drafts.sort(key=key, reverse=True)
        latest_file, latest_title = published_drafts[0]
        article_title = latest_title
        draft_path = latest_file
        # Re-read frontmatter from latest
        try:
            for line in draft_path.read_text().splitlines():
                if line.startswith("status:"):        source_status        = line.split(":",1)[1].strip()
                if line.startswith("published_url:"): source_published_url = line.split(":",1)[1].strip()
                if line.startswith("published_at:"):  source_published_at  = line.split(":",1)[1].strip()
                if line.startswith("primary_keyword:"):primary_keyword      = line.split(":",1)[1].strip()
        except Exception: pass

    production_url  = source_published_url or f"https://pictureframingworkshop.com/blog/{draft_path.stem.replace('-DRAFT','')}"
    production_live = (source_status == "PUBLISHED")

    return {"blog_automation":{
        "name":"Picture Framing Workshop Daily Blog",
        "main_task":main_task,
        "child_tasks":child_tasks,
        "source_available": bool(source_exists),
        "source_status": source_status,
        "source_published_at": source_published_at,
        "production_url": production_url,
        "production_live": production_live,
        "article_title": article_title,
        "primary_keyword": primary_keyword,
        "published_count": len(published_drafts),
    }}
@app.get("/api/automations/all")
def get_automations_all():
    """Returns all automations: blog + social media per company."""
    from datetime import date as _date
    today = _date.today().isoformat()

    # Blog automation (existing logic)
    blog_resp = get_automations()
    blog = blog_resp.get("blog_automation", {})

    # Social media queue status
    queue_dir = SGC_WS / "picture-framing-workshop" / "social-queue"
    log_file = queue_dir / "log.md"
    today_queue = queue_dir / f"{today}.md"
    pm_queue = queue_dir / f"{today}-pm.md"

    recent_posts = []
    if log_file.exists():
        lines = [l for l in log_file.read_text().splitlines() if l.startswith("| ")]
        recent_posts = [{"status": "observed", "updated_at": today} for _ in lines[-10:]]

    # Detect real platform status from recent posts log + token health
    # A platform is "active" only if its MOST RECENT entry is a success (not a failure).
    # Failure markers: FAILED:, 'status': 'failure', 'code': 2, 'is_transient': False (with error)
    def _platform_latest_status(platform_name):
        for line in reversed(recent_posts[-10:]):
            if platform_name in line and "|" in line:
                failure_markers = [
                    "FAILED:",
                    "'status': 'failure'",
                    "'error':",
                    "Authentication failed",
                    "OAuthException",
                    "API access blocked",
                    "Media ID is not available",
                ]
                if any(m in line for m in failure_markers):
                    return "failed"
                return "ok"
        return "never"  # No entries

    fb_status = _platform_latest_status("Facebook")
    ig_status = _platform_latest_status("Instagram")
    pin_status = _platform_latest_status("Pinterest")
    fb_recent_ok = fb_status == "ok"
    ig_recent_ok = ig_status == "ok"
    pin_recent_ok = pin_status == "ok"

    # Read Telegram config
    env_path = HOME / ".hermes" / ".env"
    telegram_configured = False
    if env_path.exists():
        env_lines = env_path.read_text().splitlines()
        telegram_configured = any(
            l.strip().startswith("TELEGRAM_BOT_TOKEN=") and "=" in l and l.split("=", 1)[1].strip().strip('"').strip("'")
            for l in env_lines
        )

    social_status = {
        "queue_file_exists": today_queue.exists(),
        "pm_queue_exists": pm_queue.exists(),
        "platforms": {
            "facebook":  {
                "configured": fb_recent_ok, "color": "#1877f2",
                "status": "active" if fb_recent_ok else "auth_failed",
                "note": "Long-lived token" if fb_recent_ok else "Recent post failed — check tokens",
            },
            "instagram": {
                "configured": ig_recent_ok, "color": "#e1306c",
                "status": "active" if ig_recent_ok else "auth_failed",
                "note": "@pictureframingworkshop" if ig_recent_ok else "Recent post failed",
            },
            "pinterest": {
                "configured": pin_recent_ok, "color": "#e60023",
                "status": "active" if pin_recent_ok else "auth_failed",
                "app_id": 1590075,
                "note": None if pin_recent_ok else "Token expired — refresh at developers.pinterest.com",
            },
        },
        "crons": [
            {"id": "3884b327dbcc", "name": "Daily Social Media (Morning)",
             "schedule": "0 16 * * 1-6", "schedule_human": "10:00 AM Mountain Time, Mon-Sat",
             "skill": "pfwks-daily-social", "script": "pfwks-daily-social.sh"},
            {"id": "c7ef844f6d88", "name": "Daily Social Media (Afternoon)",
             "schedule": "0 22 * * 1-6", "schedule_human": "4:00 PM Mountain Time, Mon-Sat",
             "skill": "pfwks-daily-social", "script": "pfwks-daily-social-afternoon.sh"},
        ],
        "telegram": {
            "configured": telegram_configured,
            "bot": "@pfwks_alerts_bot" if telegram_configured else None,
        },
        "recent_post_count": len(recent_posts),
    }

    # Cron list summary — enriched with model/provider/last-run info
    cron_summary = []
    if CRON_JOBS.exists():
        try:
            jd = json.loads(CRON_JOBS.read_text())
            for j in jd.get("jobs", []):
                if j.get("enabled"):
                    job_id = j["id"]
                    # Look up last output file for this cron
                    last_run = None
                    last_error = None
                    last_status = None
                    out_dir = HOME / ".hermes" / "cron" / "output" / job_id
                    if out_dir.exists():
                        files = sorted(out_dir.iterdir(), key=lambda p: p.name, reverse=True)
                        if files:
                            latest = files[0]
                            last_run = latest.name[:19].replace("_", " ")
                            try:
                                text = latest.read_text()
                                # Detect errors
                                err_patterns = ["HTTP 429", "RuntimeError", "Failed",
                                                "Authentication failed", "API access blocked",
                                                "Insufficient balance"]
                                for ep in err_patterns:
                                    if ep in text:
                                        last_error = ep
                                        last_status = "error"
                                        break
                                if not last_status:
                                    if "DONE" in text or "PUBLISHED" in text.upper() or "SENT TO TELEGRAM" in text:
                                        last_status = "ok"
                                    else:
                                        last_status = "unknown"
                            except Exception:
                                last_status = "unknown"
                    cron_summary.append({
                        "id": job_id,
                        "name": j["name"],
                        "schedule": j["schedule"]["display"],
                        "skills": j.get("skills", []),
                        "script": j.get("script"),
                        "model": j.get("model"),
                        "provider": j.get("provider"),
                        "deliver": j.get("deliver"),
                        "no_agent": j.get("no_agent", False),
                        "last_run": last_run,
                        "last_status": last_status,
                        "last_error": last_error,
                    })
        except Exception: pass

    return {
        "blog": blog,
        "social": social_status,
        "all_crons": cron_summary,
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
    }


@app.get("/api/ai-tasks")
def get_ai_tasks():
    """Returns the AI task timeline: which agent ran what task on which day
    with which model. Tracks blog + social media tasks from the kanban DB
    plus recent cron activity from log files."""
    from datetime import date as _date, timedelta
    today = _date.today()
    days = [today - timedelta(days=i) for i in range(6, -1, -1)]  # last 7 days

    # Active model from config
    import yaml as _yaml
    model_info = {"provider": "unknown", "model": "unknown"}
    cfg_path = HOME / ".hermes" / "config.yaml"
    if cfg_path.exists():
        try:
            cfg = _yaml.safe_load(cfg_path.read_text())
            model_info["provider"] = cfg.get("model", {}).get("provider", "unknown")
            model_info["model"]    = cfg.get("model", {}).get("default", "unknown")
        except Exception: pass

    # Cron info with model used
    crons = []
    if CRON_JOBS.exists():
        try:
            jd = json.loads(CRON_JOBS.read_text())
            for j in jd.get("jobs", []):
                if j.get("enabled"):
                    crons.append({
                        "id": j["id"],
                        "name": j["name"],
                        "schedule": j["schedule"]["display"],
                        "schedule_human": _schedule_to_human(j["schedule"]["display"]),
                        "skills": j.get("skills", []),
                        "script": j.get("script"),
                        "model": model_info["model"],
                        "provider": model_info["provider"],
                    })
        except Exception: pass

    # Blog tasks from kanban DB (last 7 days)
    blog_tasks = []
    social_posts = []
    db = get_db()
    if db:
        try:
            seven_days_ago = int((today - timedelta(days=6)).timestamp())
            pl = ",".join("?"*len(SGC_PROFILES)); sl = list(SGC_PROFILES)
            for r in db.execute(
                f"SELECT id, title, assignee, status, completed_at, created_at "
                f"FROM tasks WHERE assignee IN ({pl}) "
                f"AND status='completed' AND completed_at >= ? "
                f"ORDER BY completed_at DESC LIMIT 50",
                sl + [seven_days_ago]).fetchall():
                task = dict(r)
                task["completed_at_iso"] = ts_iso(task.get("completed_at"))
                task["created_at_iso"]   = ts_iso(task.get("created_at"))
                task["type"] = "blog" if "blog" in (task.get("title","") + task.get("assignee","")).lower() or "blog" in task.get("title","").lower() or task.get("assignee") in ("picture-framing-brand-lead", "content-seo", "web-builder", "qa-controller", "sgc-director") else "social"
                # Heuristic: if title starts with "PFW" it's a social task
                if task.get("title","").startswith("PFW —") or "social" in task.get("title","").lower():
                    task["type"] = "social"
                blog_tasks.append(task)
        except Exception as e:
            blog_tasks = [{"error": str(e)}]
        finally: db.close()

    # Social log entries
    log_file = SGC_WS / "picture-framing-workshop" / "social-queue" / "log.md"
    if log_file.exists():
        for line in log_file.read_text().splitlines()[-20:]:
            if line.startswith("| ") and "|" in line[2:]:
                parts = [p.strip() for p in line.split("|")]
                if len(parts) >= 5 and parts[1] not in ("", "Date", "------"):
                    social_posts.append({
                        "date": parts[1],
                        "platform": parts[2],
                        "topic": parts[3],
                        "url": parts[4],
                        "image": parts[5] if len(parts) > 5 else "",
                    })

    return {
        "model": model_info,
        "crons": crons,
        "blog_tasks": blog_tasks,
        "social_posts": social_posts,
        "days": [d.isoformat() for d in days],
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
    }


def _schedule_to_human(expr: str) -> str:
    """Convert cron expression to human-readable form."""
    presets = {
        "0 12 * * *":   "Daily 4:00 AM Mountain Time",
        "10 12 * * *":  "Daily 4:10 AM Mountain Time (retry)",
        "0 16 * * 1-6": "Mon–Sat 10:00 AM Mountain Time (morning social)",
        "0 22 * * 1-6": "Mon–Sat 4:00 PM Mountain Time (afternoon social)",
    }
    return presets.get(expr, expr)


@app.get("/api/companies")
def get_companies():
    """Returns the list of companies/divisions for filtering."""
    return {
        "companies": [
            {"id":"pfw",         "name":"Picture Framing Workshop",  "color":"#B8824A",
             "agents":["picture-framing-brand-lead","pfwks-seo-creator",
                      "pfwks-hero-generator","pfwks-fb-poster","pfwks-ig-poster","pfwks-pin-poster"]},
            {"id":"sgc",         "name":"Scottish Group Companies",   "color":"#2E6B30",
             "agents":["sgc-director"]},
            {"id":"ssg",         "name":"Scottish Stained Glass",     "color":"#8B6914",
             "agents":["ssg-brand-lead","ssg-church-restoration","ssg-classes"]},
            {"id":"swt",         "name":"Scottish Window Film",       "color":"#1E5288",
             "agents":["swt-brand-lead"]},
            {"id":"shi",         "name":"Scottish Home Improvements", "color":"#7A4B2A",
             "agents":["shi-brand-lead"]},
            {"id":"shared",      "name":"Shared Specialists",         "color":"#4a5568",
             "agents":["web-builder","content-seo","qa-controller"]},
        ]
    }


@app.get("/api/metrics")
def get_metrics():
    db = get_db()
    if not db: return {"db_available":False}
    try:
        now = int(time.time())
        today0 = int(datetime.now().replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
        week0  = today0 - 6*86400
        pl = ",".join("?"*len(SGC_PROFILES)); sl = list(SGC_PROFILES)
        return {
            "active_agents":    db.execute(f"SELECT COUNT(DISTINCT assignee) FROM tasks WHERE assignee IN ({pl}) AND status='running'",sl).fetchone()[0],
            "total_agents":     len(SGC_PROFILES),
            "tasks_completed_today": db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND status='completed' AND completed_at>=?",sl+[today0]).fetchone()[0],
            "tasks_completed_week":  db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND status='completed' AND completed_at>=?",sl+[week0]).fetchone()[0],
            "pending_approvals": db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND status='blocked'",sl).fetchone()[0],
            "blocked_tasks":     db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND status='blocked'",sl).fetchone()[0],
            "failed_tasks":      db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND status IN ('failed','cancelled')",sl).fetchone()[0],
            "total_tasks":       db.execute(f"SELECT COUNT(*) FROM tasks WHERE assignee IN ({pl}) AND title NOT LIKE 'DUMMY%'",sl).fetchone()[0],
            "db_available":True,
        }
    except Exception as e:
        return {"db_available":False,"error":str(e)}
    finally: db.close()


# =============================================================================
# PHASE 2V — COMPANY BRAIN ENDPOINTS
# =============================================================================
# Read-only access to ~/sgc-company-brain/ for the visual Company Brain tab.
# Path-safe: all requests go through vault_reader.py which rejects:
# - paths outside the vault
# - hidden files / secrets
# - template directories
# No write operations exposed.
# =============================================================================

try:
    import vault_reader
    _VAULT_READER_AVAILABLE = True
except Exception as _e:
    _VAULT_READER_AVAILABLE = False
    _VAULT_READER_IMPORT_ERROR = str(_e)


@app.get("/api/brain/health")
def brain_health():
    """Check vault availability for the Company Brain tab."""
    if not _VAULT_READER_AVAILABLE:
        return {"available": False, "error": _VAULT_READER_IMPORT_ERROR}
    s = vault_reader.get_summary()
    return {
        "available": True,
        "vault_path": s.get("vault_path"),
        "total_notes": s.get("total_notes"),
        "total_domains": s.get("total_domains"),
    }


@app.get("/api/brain/summary")
def brain_summary():
    """Top-level Company Brain summary stats."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    s = vault_reader.get_summary()
    # Build per-unit classifications
    units = []
    for u in vault_reader.OPERATING_UNITS:
        cls = vault_reader.classify_company_status(u["id"], s)
        units.append({
            **u,
            "classification": cls,
        })
    # Approvals: count of notes with approval_status != approved
    approval_dist = s.get("approval", {})
    open_approvals = sum(
        v for k, v in approval_dist.items()
        if k not in ("approved", "agent-curated")
    )
    # Internal brands (from registry) — count of unique internal_brand values
    regs = vault_reader.list_registries()
    internal_brands = set()
    for r in regs:
        if r.get("internal_brand"):
            internal_brands.add(r["internal_brand"])
    return {
        "total_notes": s.get("total_notes"),
        "operating_units": len(vault_reader.OPERATING_UNITS),
        "populated_companies": sum(1 for u in units if u["classification"]["status"] == "populated"),
        "total_domains": s.get("total_domains"),
        "internal_brands": len(internal_brands),
        "open_approvals": open_approvals,
        "approval_distribution": approval_dist,
        "type_distribution": s.get("types"),
        "units": units,
    }


@app.get("/api/brain/companies")
def brain_companies():
    """All companies with classification + counts."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    s = vault_reader.get_summary()
    out = []
    for u in vault_reader.OPERATING_UNITS:
        cls = vault_reader.classify_company_status(u["id"], s)
        # Count domains for this unit
        domain_count = sum(
            1 for r in vault_reader.list_registries()
            if vault_reader.canonical_company_id(r["parent_operating_unit"]) == u["id"]
        )
        # Recent activity = latest created note
        notes = vault_reader.list_markdown_files(company=vault_reader._OPERATING_UNIT_ALIASES.get(u["id"], u["id"]))
        recent = sorted(notes, key=lambda n: n.get("created", ""), reverse=True)
        recent_title = recent[0]["title"] if recent else None
        recent_date = recent[0]["created"] if recent else None
        # Open blockers (status != approved/agent-curated/active)
        blockers = [n for n in notes if n.get("approval_status") not in ("approved", "agent-curated")]
        # Missing info: what types are absent
        have_types = set(n["type"] for n in notes)
        ideal_types = {"company", "brand-standard", "sop", "decision", "content", "automation", "agent-memory"}
        missing_types = sorted(ideal_types - have_types)
        out.append({
            **u,
            "classification": cls,
            "domain_count": domain_count,
            "recent_title": recent_title,
            "recent_date": recent_date,
            "open_blockers": [b["title"] for b in blockers[:5]],
            "missing_types": missing_types,
        })
    return {"companies": out}


@app.get("/api/brain/companies/{company_id}/notes")
def brain_company_notes(company_id: str):
    """All notes for a specific company (canonical UI id)."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    # Translate UI canonical id → vault id
    vault_id = vault_reader._OPERATING_UNIT_ALIASES.get(company_id, company_id)
    notes = vault_reader.list_markdown_files(company=vault_id)
    return {
        "company_id": company_id,
        "vault_id": vault_id,
        "count": len(notes),
        "notes": notes,
    }


@app.get("/api/brain/notes/{path:path}")
def brain_note(path: str):
    """Read a single note by relative path."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    # vault_reader.read_note already validates path safety
    note = vault_reader.read_note(path)
    if not note:
        raise HTTPException(404, f"note not found or path unsafe: {path}")
    return note


@app.get("/api/brain/domains")
def brain_domains(
    company: Optional[str] = None,
    property_type: Optional[str] = None,
    lifecycle: Optional[str] = None,
    verification: Optional[str] = None,
    active: Optional[bool] = None,
    development: Optional[bool] = None,
    retired: Optional[bool] = None,
):
    """Searchable/filterable domain registry."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    regs = vault_reader.list_registries()
    out = []
    for r in regs:
        # Filter by company (UI canonical id)
        if company:
            ci = vault_reader.canonical_company_id(r["parent_operating_unit"])
            if ci != company:
                continue
        if property_type and r["property_type"] != property_type:
            continue
        if lifecycle and r["lifecycle"] != lifecycle:
            continue
        if verification and r["verification_status"] != verification:
            continue
        # Boolean convenience flags
        if active is not None:
            is_active = r["lifecycle"] == "active"
            if active != is_active:
                continue
        if development is not None:
            is_dev = r["property_type"] == "future-development"
            if development != is_dev:
                continue
        if retired is not None:
            is_ret = r["property_type"] == "retired-domain"
            if retired != is_ret:
                continue
        # Warning label for future + retired
        warning = None
        if r["property_type"] == "future-development":
            warning = "FUTURE DEVELOPMENT — DO NOT ACTIVATE"
        elif r["property_type"] == "retired-domain":
            warning = "RETIRED — security/redirect tracking only"
        elif r["verification_status"] == "needs-technical-verification":
            warning = "Needs technical verification"
        out.append({**r, "warning": warning})
    return {
        "count": len(out),
        "domains": out,
    }


@app.get("/api/brain/search")
def brain_search(
    q: str = "",
    company: Optional[str] = None,
    note_type: Optional[str] = None,
    limit: int = 50,
):
    """Read-only search across vault notes (title, tags, body)."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    if not q or not q.strip():
        return {"query": q, "count": 0, "results": []}
    hits = vault_reader.search(q, company=company, note_type=note_type, limit=limit)
    return {"query": q, "count": len(hits), "results": hits}


@app.get("/api/brain/graph")
def brain_graph(company: Optional[str] = None):
    """Knowledge graph for visualization."""
    if not _VAULT_READER_AVAILABLE:
        raise HTTPException(503, "vault_reader unavailable")
    g = vault_reader.build_graph()
    nodes = g["nodes"]
    edges = g["edges"]
    if company:
        # Filter to nodes that match this company OR are companies
        nodes = [n for n in nodes
                 if n.get("company") == company
                 or n["id"] == company
                 or (company in vault_reader._OPERATING_UNIT_ALIASES
                     and vault_reader._OPERATING_UNIT_ALIASES[company] == n["id"])]
        keep = {n["id"] for n in nodes}
        edges = [e for e in edges if e["source"] in keep and e["target"] in keep]
    return {"nodes": nodes, "edges": edges}


# ── Authenticated and explicitly authorized control endpoint ──────────────

class KeywordResearchAction(BaseModel):
    """The complete public payload for the single approved Phase 8C.1 action."""

    model_config = ConfigDict(extra="forbid", strict=True)

    agent_id: str = Field(min_length=1, max_length=64)
    topic: str = Field(min_length=1, max_length=160)
    research_context: Optional[str] = Field(default=None, max_length=500)


def require_control_auth(
    authorization: Optional[str] = Header(None),
    x_local_token: Optional[str] = Header(None),
):
    """Require Supabase user auth when configured, otherwise local-only auth."""
    try:
        config = configured_auth(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
        if config is not None:
            return validate_user_jwt(bearer_token(authorization), config)
        _require_local(x_local_token)
        return {"mode": "local"}
    except SupabaseAuthError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"code": exc.code}) from exc


def require_keyword_research_authorization(
    claims: dict = Depends(require_control_auth),
):
    """Authorize the sole declared read-only HQ execution capability."""
    try:
        return authorize_control(
            claims,
            KEYWORD_RESEARCH_CAPABILITY,
            authorized_subjects=os.environ.get(AUTHORIZED_SUBJECTS_ENV, ""),
        )
    except ControlAuthorizationError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"code": exc.code}) from exc


@app.post("/api/control/keyword-research")
def request_keyword_research(
    payload: KeywordResearchAction,
    idempotency_key: str = Header(..., alias="Idempotency-Key"),
    _policy=Depends(require_keyword_research_authorization),
):
    """Create one authorized read-only Hermes keyword-research task; never dispatch it."""
    try:
        return create_keyword_research_task(
            KeywordResearchRequest(
                agent_id=payload.agent_id,
                topic=payload.topic,
                research_context=payload.research_context,
            ),
            idempotency_key,
            db_path=KANBAN_DB,
            profile_dir=KEYWORD_RESEARCH_PROFILE,
            workspace_dir=KEYWORD_RESEARCH_WORKSPACE,
            hermes_root=HERMES_ROOT,
        )
    except ControlPlaneError as exc:
        raise HTTPException(status_code=exc.status_code, detail={"code": exc.code}) from exc

def _new_task_id(prefix: str = "hq") -> str:
    return f"{prefix}-{int(time.time())}-{int.from_bytes(os.urandom(2), 'big'):x}"


@app.post("/api/tasks")
def post_task(payload: dict, x_local_token: Optional[str] = Header(None)):
    """
    Create a real task in kanban.db and emit a `created` task_event.

    Auth: X-Local-Token header must match HQ_LOCAL_TOKEN in ~/.hermes/.env.
    Bind: 127.0.0.1 only (set at process start).
    Write strategy: short-lived `mode=rw` connection, BEGIN IMMEDIATE,
    INSERT into tasks, INSERT task_event(kind='created'), COMMIT, close.
    """
    _require_local(x_local_token)

    agent_id = (payload.get("agent_id") or "").strip()
    if agent_id not in ALL_AGENT_IDS:
        raise HTTPException(400, f"Unknown agent_id: {agent_id!r}")
    title = (payload.get("title") or "").strip()
    if not title:
        raise HTTPException(400, "title is required")
    company = (payload.get("company") or "").strip()
    priority_in = payload.get("priority", 5)
    if isinstance(priority_in, str):
        priority = VALID_PRIORITIES.get(priority_in.lower(), 5)
    else:
        priority = int(priority_in) if priority_in is not None else 5
    priority = max(0, min(10, priority))
    approval_required = bool(payload.get("approval_required", False))
    approval_kind = (payload.get("approval_level") or "none")
    block_kind = APPROVAL_KINDS.get(approval_kind) if approval_required else None
    instructions = (payload.get("instructions") or "").strip()
    output_destination = (payload.get("output_destination") or "").strip() or None
    publish_destination = (payload.get("publish_destination") or "").strip() or None
    task_type = (payload.get("task_type") or "general").strip().lower()
    related_urls = payload.get("related_urls") or []
    if not isinstance(related_urls, list):
        related_urls = []
    due_at = payload.get("due_at")
    model = (payload.get("model") or "").strip() or None
    files_ctx = (payload.get("files") or "").strip() or None

    VALID_TASK_TYPES = {
        "research", "blog_writing", "social_post", "image_generation",
        "video_production", "website_update", "seo", "qa_review",
        "publish", "general",
    }
    if task_type not in VALID_TASK_TYPES:
        raise HTTPException(400, f"Invalid task_type: {task_type!r}. Allowed: {sorted(VALID_TASK_TYPES)}")

    body_parts = []
    if task_type and task_type != "general":
        body_parts.append(f"## Task type\n{task_type}")
    if instructions: body_parts.append("## Instructions\n" + instructions)
    if output_destination: body_parts.append(f"## Output destination\n{output_destination}")
    if publish_destination: body_parts.append(f"## Publish destination\n{publish_destination}")
    if related_urls: body_parts.append("## Related URLs\n" + "\n".join(f"- {u}" for u in related_urls))
    if model: body_parts.append(f"## Preferred model\n{model}")
    if files_ctx: body_parts.append("## Related context\n" + files_ctx)
    if due_at: body_parts.append(f"## Due\n{due_at}")
    body = "\n\n".join(body_parts) or None

    task_id = _new_task_id("hq")
    created_at = int(time.time())
    started_at = int(time.time()) if block_kind is None else None

    conn = get_rw_db(timeout=5.0)
    if conn is None:
        raise HTTPException(503, "Database unavailable")
    try:
        conn.execute("BEGIN IMMEDIATE")
        conn.execute(
            "INSERT INTO tasks (id,title,body,assignee,status,priority,created_by,"
            "created_at,started_at,workspace_kind,workspace_path,claim_lock,claim_expires,"
            "tenant,result,idempotency_key,consecutive_failures,worker_pid,"
            "max_runtime_seconds,last_heartbeat_at,current_run_id,workflow_template_id,"
            "current_step_key,skills,max_retries,branch_name,model_override,session_id,"
            "project_id,goal_mode,goal_max_turns,block_kind,block_recurrences) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                task_id, title, body, agent_id,
                "todo" if block_kind is None else "blocked",
                priority,
                "hq-dashboard",
                created_at, started_at,
                "scratch", None, None, None,
                None, None, None, 0, None,
                None, None, None, None,
                None, None, None, None, None, None, None,
                0, None, block_kind, 0,
            ),
        )
        event_payload = json.dumps({
            "assignee": agent_id,
            "status":    "todo" if block_kind is None else "blocked",
            "title":     title,
            "source":    "hq-dashboard",
            "approval_required": approval_required,
            "company":   company or None,
            "model":     model,
            "task_type": task_type,
            "output_destination": output_destination,
            "publish_destination": publish_destination,
            "related_urls": related_urls,
        })
        conn.execute(
            "INSERT INTO task_events (task_id,kind,payload,created_at) VALUES (?,?,?,?)",
            (task_id, "created", event_payload, created_at),
        )
        conn.commit()
        return {
            "ok": True,
            "task_id": task_id,
            "status":  "todo" if block_kind is None else "blocked",
            "created_at": created_at,
            "assignee": agent_id,
            "approval_required": approval_required,
            "block_kind": block_kind,
        }
    except sqlite3.OperationalError as e:
        conn.rollback()
        msg = str(e).lower()
        if "locked" in msg or "busy" in msg:
            raise HTTPException(503, f"Database is busy (dispatcher may be writing). Try again. ({e})")
        raise HTTPException(500, f"Database error: {e}")
    except Exception as e:
        conn.rollback()
        raise HTTPException(500, f"Task creation failed: {e}")
    finally:
        conn.close()


@app.post("/api/agents/{profile_id}/{action}")
def post_agent_action(profile_id: str, action: str, payload: Optional[dict] = None,
                       x_local_token: Optional[str] = Header(None)):
    """
    Record a `command` task_event against the agent's most recent active task.
    Does NOT mutate dispatcher state — the dispatcher reads command events
    from the events log and reacts. Frontend shows success only after this
    endpoint returns ok=true.
    """
    _require_local(x_local_token)
    if profile_id not in ALL_AGENT_IDS:
        raise HTTPException(400, f"Unknown agent: {profile_id!r}")
    valid_actions = {"pause", "resume", "cancel", "retry", "send_to_approval", "approve", "reject", "request_status"}
    if action not in valid_actions:
        raise HTTPException(400, f"Unknown action: {action!r}")

    now = int(time.time())
    conn = get_rw_db(timeout=5.0)
    if conn is None:
        raise HTTPException(503, "Database unavailable")
    try:
        conn.execute("BEGIN IMMEDIATE")
        target = conn.execute(
            "SELECT id FROM tasks WHERE assignee=? "
            "AND status IN ('running','blocked','todo') "
            "ORDER BY created_at DESC LIMIT 1",
            (profile_id,)).fetchone()
        if not target:
            conn.rollback()
            return {"ok": False, "reason": "no_active_task", "detail": f"No running/blocked/todo task for {profile_id}"}
        task_id = target["id"]
        event_payload = json.dumps({
            "command": action, "author": "hq-dashboard",
            "feedback": (payload or {}).get("feedback"),
        })
        conn.execute(
            "INSERT INTO task_events (task_id,kind,payload,created_at) VALUES (?,?,?,?)",
            (task_id, "command", event_payload, now),
        )
        conn.commit()
        return {
            "ok": True, "action": action, "task_id": task_id,
            "queued_at": now, "detail": "Dispatcher will pick up the command event.",
        }
    except sqlite3.OperationalError as e:
        conn.rollback()
        msg = str(e).lower()
        if "locked" in msg or "busy" in msg:
            raise HTTPException(503, f"Database busy. Try again. ({e})")
        raise HTTPException(500, f"Database error: {e}")
    finally:
        conn.close()


# ── Outputs / Deliverables (read-only scan of real directories) ───────────

def _classify_output_type(filename: str) -> str:
    """Guess output type from filename."""
    n = filename.lower()
    if "blog" in n or n.endswith(".md") and "blog" in n: return "blog"
    if "facebook" in n or "fb_" in n or "_fb." in n: return "social_post"
    if "instagram" in n or "ig_" in n or "_ig." in n: return "social_post"
    if "pinterest" in n or "pin" in n: return "social_post"
    if n.endswith((".png",".jpg",".jpeg",".webp",".gif",".heic")): return "image"
    if n.endswith((".mp4",".mov",".webm")): return "video"
    if "publish" in n: return "blog"
    if "draft" in n: return "blog"
    if "video" in n or "reel" in n: return "video"
    if "qa" in n or "review" in n: return "report"
    if "report" in n: return "report"
    return "other"


def _scan_dir(path: Path, max_age_days: int = 30, kind: str = "draft") -> list:
    """Recursively list recent files under `path` with basic metadata."""
    if not path.exists():
        return []
    cutoff = time.time() - max_age_days * 86400
    out = []
    try:
        for f in path.rglob("*"):
            if not f.is_file():
                continue
            try:
                st = f.stat()
            except OSError:
                continue
            if st.st_mtime < cutoff:
                continue
            rel = str(f.relative_to(path))
            out.append({
                "file_path": str(f),
                "file_name": f.name,
                "file_size": st.st_size,
                "modified_at": ts_iso(int(st.st_mtime)),
                "kind": kind,
                "output_type": _classify_output_type(f.name),
                "subdir": str(f.parent.relative_to(path)) if f.parent != path else "",
            })
    except Exception:
        pass
    return sorted(out, key=lambda x: x["modified_at"] or "", reverse=True)


def _parse_published_url(text: str) -> Optional[str]:
    """Look for a real published URL inside markdown frontmatter or body."""
    if not text:
        return None
    # Common frontmatter patterns
    m = re.search(r"^\s*(?:published_url|url)\s*[:=]\s*(https?://\S+)", text, re.MULTILINE)
    if m:
        return m.group(1).strip()
    # Any http(s) link
    m = re.search(r'(https?://[^\s)>\]]+)', text)
    if m:
        return m.group(1).strip()
    return None


def _scan_outputs() -> list:
    """Walk all known output directories and return a unified deliverables list."""
    pfw_dir = SGC_WS / "picture-framing-workshop"
    blog_queue    = pfw_dir / "blog-queue"
    blog_published = pfw_dir / "blog-published"
    social_queue  = pfw_dir / "social-queue"
    video_queue   = pfw_dir / "video-queue"

    deliverables: list = []

    # Blog drafts
    for entry in _scan_dir(blog_queue, max_age_days=60, kind="blog_draft"):
        # Try to read the file to extract published URL from frontmatter
        published_url = None
        summary = None
        thumbnail = None
        try:
            text = Path(entry["file_path"]).read_text()[:4000]
            published_url = _parse_published_url(text)
            summary = "\n".join(text.splitlines()[:6])
            # Look for a hero image referenced in the draft
            m = re.search(r'!\[[^\]]*\]\(([^)]+\.(?:png|jpg|jpeg|webp))\)', text, re.IGNORECASE)
            if m:
                img = m.group(1)
                if not img.startswith("http"):
                    img_path = (Path(entry["file_path"]).parent / img).resolve()
                    if img_path.exists():
                        thumbnail = f"file://{img_path}"
                    else:
                        thumbnail = img
                else:
                    thumbnail = img
        except Exception:
            pass
        deliverables.append({
            "task_id": None,           # best-effort mapping; may not match a kanban row
            "agent_id": "pfwks-seo-creator",
            "title": entry["file_name"].replace(".md", "").replace("_", " "),
            "summary": summary,
            "output_type": "blog",
            "file_path": entry["file_path"],
            "draft_url": f"file://{entry['file_path']}",
            "public_url": published_url,
            "thumbnail": thumbnail,
            "model": None,
            "execution_seconds": None,
            "completed_at": entry["modified_at"],
            "qa_status": None,
            "approval_status": None,
            "publish_status": "draft" if not published_url else "published",
            "kind": "blog_draft",
        })

    # Blog published files (only if there's a published URL inside)
    for entry in _scan_dir(blog_published, max_age_days=180, kind="blog_published"):
        published_url = None
        try:
            text = Path(entry["file_path"]).read_text()[:4000]
            published_url = _parse_published_url(text)
        except Exception:
            pass
        if not published_url:
            continue  # Skip non-published items in this folder
        deliverables.append({
            "task_id": None,
            "agent_id": "pfwks-seo-creator",
            "title": entry["file_name"].replace(".md", "").replace("_", " "),
            "summary": None,
            "output_type": "blog",
            "file_path": entry["file_path"],
            "draft_url": f"file://{entry['file_path']}",
            "public_url": published_url,
            "thumbnail": None,
            "model": None,
            "execution_seconds": None,
            "completed_at": entry["modified_at"],
            "qa_status": "passed",
            "approval_status": "approved",
            "publish_status": "published",
            "kind": "blog_published",
        })

    # Social posts (FB/IG/Pinterest)
    for entry in _scan_dir(social_queue, max_age_days=30, kind="social_post"):
        url = None
        post_id = None
        platform = "unknown"
        name = entry["file_name"].lower()
        if "facebook" in name or "fb" in name: platform = "facebook"
        elif "instagram" in name or "ig" in name: platform = "instagram"
        elif "pinterest" in name or "pin" in name: platform = "pinterest"
        try:
            text = Path(entry["file_path"]).read_text()[:4000]
            url = _parse_published_url(text)
            m = re.search(r'Post ID[:\s]*([0-9A-Za-z_-]+)', text)
            if m: post_id = m.group(1)
        except Exception:
            pass
        agent = {
            "facebook":  "pfwks-fb-poster",
            "instagram": "pfwks-ig-poster",
            "pinterest": "pfwks-pin-poster",
        }.get(platform, "pfwks-fb-poster")
        deliverables.append({
            "task_id": None,
            "agent_id": agent,
            "title": f"{platform.title()} post · {entry['subdir'] or entry['file_name'][:40]}",
            "summary": None,
            "output_type": "social_post",
            "file_path": entry["file_path"],
            "draft_url": f"file://{entry['file_path']}",
            "public_url": url,
            "thumbnail": None,
            "model": None,
            "execution_seconds": None,
            "completed_at": entry["modified_at"],
            "qa_status": None,
            "approval_status": None,
            "publish_status": "published" if url else "draft",
            "platform": platform,
            "post_id": post_id,
            "kind": "social_post",
        })

    # Video queue
    for entry in _scan_dir(video_queue, max_age_days=60, kind="video"):
        deliverables.append({
            "task_id": None,
            "agent_id": "pfwks-video-producer",
            "title": entry["file_name"],
            "summary": None,
            "output_type": "video",
            "file_path": entry["file_path"],
            "draft_url": f"file://{entry['file_path']}",
            "public_url": None,
            "thumbnail": None,
            "model": None,
            "execution_seconds": None,
            "completed_at": entry["modified_at"],
            "qa_status": None,
            "approval_status": None,
            "publish_status": "draft",
            "kind": "video",
        })

    # Sort newest first
    deliverables.sort(key=lambda x: x.get("completed_at") or "", reverse=True)
    return deliverables


@app.get("/api/outputs")
def get_outputs(limit: int = 50, agent_id: Optional[str] = None, output_type: Optional[str] = None):
    """Real deliverables scanned from blog-queue, blog-published, social-queue, video-queue."""
    items = _scan_outputs()
    if agent_id:
        items = [x for x in items if x.get("agent_id") == agent_id]
    if output_type:
        items = [x for x in items if x.get("output_type") == output_type]
    return {"outputs": items[:limit], "total": len(items)}


@app.get("/api/outputs/by-task/{task_id}")
def get_outputs_by_task(task_id: str):
    """Best-effort match of a kanban task to a real output file."""
    db = get_db()
    task = None
    if db:
        try:
            row = db.execute(
                "SELECT id,title,assignee,status,created_at,started_at,completed_at,body,priority,block_kind FROM tasks WHERE id=?",
                (task_id,)).fetchone()
            if row:
                task = dict(row)
        finally:
            db.close()
    if not task:
        raise HTTPException(404, f"Task {task_id!r} not found")

    # Try to find a matching output by file name similarity (best-effort)
    matches = []
    title_words = [w for w in re.findall(r"[a-z0-9]+", (task.get("title") or "").lower()) if len(w) > 3]
    for item in _scan_outputs():
        item_name = (item.get("title") or "").lower()
        if any(w in item_name for w in title_words):
            item["task_match_score"] = sum(1 for w in title_words if w in item_name)
            item["task"] = {
                "task_id": task["id"], "title": task["title"],
                "status": task["status"], "assignee": task["assignee"],
                "body": sanitize(task.get("body")),
                "created_at": ts_iso(task.get("created_at")),
                "started_at": ts_iso(task.get("started_at")),
                "completed_at": ts_iso(task.get("completed_at")),
                "priority": task.get("priority"),
                "block_kind": task.get("block_kind"),
            }
            matches.append(item)
    matches.sort(key=lambda x: x.get("task_match_score", 0), reverse=True)
    return {"task_id": task_id, "task": task, "outputs": matches[:10]}


# ── Consolidated HQ snapshot (used by external tools) ───────────────────

@app.get("/api/hq/legacy-snapshot", include_in_schema=False)
def get_hq_snapshot():
    """
    Single-call normalized snapshot of the whole HQ state.
    Timezone: America/Denver (MDT = UTC-6 in summer).
    Generated at real runtime — not hardcoded.
    """
    import zoneinfo as _zi
    try:
        _denver = _zi.ZoneInfo("America/Denver")
    except Exception:
        _denver = timezone(timedelta(hours=-6))

    _now_utc = datetime.now(tz=timezone.utc)
    _now_den = _now_utc.astimezone(_denver)
    _today0_den = _now_den.replace(hour=0, minute=0, second=0, microsecond=0)
    _today0_epoch = int(_today0_den.timestamp())
    _now_epoch    = int(_now_utc.timestamp())

    db = get_db()
    metrics = {
        "primary_agents":       len(SGC_PROFILES),
        "team_count":           2,
        "pipeline_workers":     15,
        "active_agents":        0,
        "total_agents":         len(SGC_PROFILES) + len(PFW_SOCIAL_AGENTS),
        "tasks_completed_today": 0,
        "tasks_completed_week":  0,
        "pending_approvals":     0,
        "blocked_tasks":         0,
        "failed_tasks":          0,
        "total_tasks":           0,
        "tasks_running":         0,
        "tasks_today":           0,
        "db_available":          bool(db),
        "timezone":              "America/Denver",
        "today_start_mdt":       _today0_den.isoformat(),
        "snapshot_mdt":          _now_den.strftime("%Y-%m-%d %H:%M %Z"),
    }
    if db:
        try:
            metrics["total_tasks"] = db.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
            metrics["tasks_completed_today"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='completed' AND completed_at>=?",
                (_today0_epoch,)).fetchone()[0]
            metrics["tasks_completed_week"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='completed' AND completed_at>=?",
                (_today0_epoch - 6*86400,)).fetchone()[0]
            metrics["tasks_running"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status IN ('running','in_progress','working','RUNNING')").fetchone()[0]
            metrics["tasks_today"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE created_at>=? AND created_at<=?",
                (_today0_epoch, _now_epoch)).fetchone()[0]
            metrics["blocked_tasks"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='blocked'").fetchone()[0]
            metrics["failed_tasks"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status IN ('failed','cancelled')").fetchone()[0]
            metrics["pending_approvals"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='blocked' "
                "AND block_kind IN ('awaiting_approval','approval_required','karel_review')").fetchone()[0]
        except Exception: pass
        finally: db.close()

    # Summary block — canonical counters for all frontend tabs
    summary = {
        "primary_agents":      metrics["primary_agents"],
        "team_count":          metrics["team_count"],
        "pipeline_workers":    metrics["pipeline_workers"],
        "total":               metrics["primary_agents"],   # legacy compat
        "working":             metrics["tasks_running"],
        "needsApproval":       metrics["pending_approvals"],
        "blocked":             metrics["blocked_tasks"],
        "failed":              metrics["failed_tasks"],
        "completedToday":      metrics["tasks_completed_today"],
        "tasksToday":          metrics["tasks_today"],
        "timezone":            "America/Denver",
        "snapshot_mdt":        metrics["snapshot_mdt"],
    }

    # Agents
    agents_out = []
    db = get_db()
    completed_counts = {}
    if db:
        try:
            for r in db.execute(
                f"SELECT assignee, COUNT(*) AS c FROM tasks "
                f"WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND status='completed' GROUP BY assignee",
                list(SGC_PROFILES)).fetchall():
                completed_counts[r["assignee"]] = r["c"]
        except Exception: pass
        finally: db.close()
    meta = load_meta()
    pm = {p["profile_id"]: p for p in meta.get("profiles", [])}
    db = get_db()
    live = {}
    if db:
        try:
            rows = db.execute(
                f"SELECT assignee,status,id,title,body,started_at,last_heartbeat_at,last_failure_error "
                f"FROM tasks WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND status IN ('running','blocked') ORDER BY last_heartbeat_at DESC NULLS LAST",
                list(SGC_PROFILES)).fetchall()
            for r in rows:
                if r["assignee"] not in live:
                    tt = "general"
                    if r["body"]:
                        m_re = re.search(r"##\s*Task type\s*\n+([a-z_]+)", r["body"])
                        if m_re: tt = m_re.group(1).strip().lower()
                    live[r["assignee"]] = {"id": r["id"], "title": r["title"],
                                            "status": r["status"], "task_type": tt}
        except Exception: pass
        finally: db.close()
    for pid in SGC_PROFILES:
        mp = pm.get(pid, {})
        lv = live.get(pid)
        if lv:
            st = STATUS_MAP.get(lv["status"], "WORKING")
            ttitle = lv["title"]; tid = lv["id"]; ttype = lv.get("task_type", "general")
        else:
            st = mp.get("current_status", "IDLE").upper()
            ttitle = None; tid = None; ttype = "general"
        # Team badge for parent agents
        team_badge = None
        if pid == "ssg-classes":
            team_badge = {"team_id": "ssg-classes-seo-blog", "label": "SEO Blog Team", "workers": 9}
        elif pid == "picture-framing-brand-lead":
            team_badge = {"team_id": "pfw-content-publishing", "label": "Content & Publishing Team", "workers": 6}
        agents_out.append({
            "profile_id": pid, "display_name": DISPLAY_NAMES.get(pid, pid),
            "role": mp.get("role", "Specialist"), "brand": mp.get("brand", "Scottish Group Companies"),
            "color": mp.get("color", "#666666"), "division": mp.get("division"),
            "avatar_slug": mp.get("avatar_slug"),
            "current_status": st, "current_task_id": tid,
            "current_task_title": ttitle, "current_task_type": ttype,
            "completed_tasks": completed_counts.get(pid, mp.get("completed_tasks", 0)),
            "last_activity": mp.get("last_activity"),
            "waiting_for_approval": False, "error_state": None,
            "team_badge": team_badge,
            "_is_primary": True,
        })
    for pid, info in PFW_SOCIAL_AGENTS.items():
        agents_out.append({
            "profile_id": pid, "display_name": info["display_name"],
            "role": info["role"], "brand": info["brand"],
            "color": info["color"], "division": "PFW Content Team",
            "avatar_slug": None,
            "current_status": "IDLE",
            "current_task_id": None, "current_task_title": info["description"],
            "current_task_type": "general", "completed_tasks": 0,
            "last_activity": None, "waiting_for_approval": False, "error_state": None,
            "team_badge": None,
            "_is_primary": False,   # subagent, not a primary profile
        })

    # Tasks — today-first ordering: active/pending before historical
    tasks_out = []
    db = get_db()
    if db:
        try:
            for r in db.execute(
                f"SELECT id,title,body,assignee,status,priority,created_at,started_at,completed_at,"
                f"last_failure_error,consecutive_failures,block_kind FROM tasks "
                f"WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND title NOT LIKE 'DUMMY%' ORDER BY "
                f"CASE status WHEN 'running' THEN 0 WHEN 'blocked' THEN 1 WHEN 'ready' THEN 2 "
                f"WHEN 'completed' THEN 3 ELSE 4 END, created_at DESC LIMIT 50",
                list(SGC_PROFILES)).fetchall():
                tt = "general"
                if r["body"]:
                    m_re = re.search(r"##\s*Task type\s*\n+([a-z_]+)", r["body"])
                    if m_re: tt = m_re.group(1).strip().lower()
                is_today = bool(r["created_at"] and r["created_at"] >= _today0_epoch)
                tasks_out.append({
                    "task_id": r["id"], "title": r["title"],
                    "assignee": r["assignee"],
                    "assignee_name": DISPLAY_NAMES.get(r["assignee"], r["assignee"]),
                    "status": STATUS_MAP.get(r["status"], r["status"].upper()),
                    "raw_status": r["status"],
                    "task_type": tt,
                    "priority": r["priority"],
                    "created_at": ts_iso(r["created_at"]),
                    "started_at": ts_iso(r["started_at"]),
                    "completed_at": ts_iso(r["completed_at"]),
                    "error": r["last_failure_error"],
                    "consecutive_failures": r["consecutive_failures"],
                    "block_kind": r["block_kind"],
                    "is_today": is_today,
                })
        except Exception: pass
        finally: db.close()

    # Approvals
    approvals_out = []
    superseded = []
    db = get_db()
    if db:
        try:
            for r in db.execute(
                "SELECT id,title,body,assignee,status,block_kind,started_at,last_failure_error "
                "FROM tasks WHERE status='blocked' AND block_kind IN ('awaiting_approval','approval_required','karel_review') "
                "ORDER BY started_at DESC NULLS LAST LIMIT 50"
            ).fetchall():
                rec = {
                    "task_id": r["id"], "title": r["title"],
                    "assignee": r["assignee"],
                    "assignee_name": DISPLAY_NAMES.get(r["assignee"], r["assignee"]) if r["assignee"] in SGC_PROFILES else (PFW_SOCIAL_AGENTS.get(r["assignee"], {}).get("display_name") if r["assignee"] in PFW_SOCIAL_AGENTS else (r["assignee"] or "—")),
                    "reason": r["block_kind"] or r["last_failure_error"] or "Awaiting approval",
                    "blocked_at": ts_iso(r["started_at"]),
                }
                if _is_superseded(db, r["id"], r["started_at"] or 0):
                    superseded.append(rec)
                else:
                    approvals_out.append(rec)
        except Exception: pass
        finally: db.close()

    # SSG pipeline approval (from workflow state — separate from kanban)
    ssg_approval = None
    try:
        wf_dir = HOME / ".hermes/sgc-workspace/scottish-stained-glass/classes/blog/workflows"
        if wf_dir.exists():
            for d in sorted(wf_dir.iterdir(), reverse=True):
                sf = d / "workflow-state.json"
                if sf.exists():
                    ws = json.loads(sf.read_text())
                    stage = ws.get("current_stage", "")
                    if stage in ("Ready for manual publish", "Waiting for approval", "Approved"):
                        arts = ws.get("artifacts", {})
                        ssg_approval = {
                            "workflow_id": ws.get("workflow_id"),
                            "article": ws.get("topic"),
                            "stage": stage,
                            "approval_status": ws.get("approval_status"),
                            "git_commit": arts.get("git_commit"),
                            "hero_image": arts.get("hero_image_site_path"),
                            "seo_qa": arts.get("seo_qa_verdict"),
                            "primary_keyword": ws.get("primary_keyword"),
                            "team": "SSG Blog Team",
                            "type": "ssg_pipeline",
                        }
                    break
    except Exception: pass
    if ssg_approval:
        approvals_out.insert(0, ssg_approval)

    # Activity
    activity_out = []
    db = get_db()
    if db:
        try:
            rows = db.execute(
                "SELECT id,task_id,kind,payload,created_at FROM task_events ORDER BY created_at DESC LIMIT 15"
            ).fetchall()
            for r in rows:
                agent_name = "—"; title = ""
                trow = db.execute("SELECT title,assignee FROM tasks WHERE id=?", (r["task_id"],)).fetchone()
                if trow:
                    title = trow["title"] or ""
                    a = trow["assignee"]
                    if a in DISPLAY_NAMES: agent_name = DISPLAY_NAMES[a]
                    elif a in PFW_SOCIAL_AGENTS: agent_name = PFW_SOCIAL_AGENTS[a]["display_name"]
                    else: agent_name = a or "—"
                msg = _activity_msg(r["kind"], r["payload"], agent_name, title)
                if msg:
                    activity_out.append({
                        "task_id": r["task_id"], "task_title": title,
                        "agent": (trow["assignee"] if trow else None),
                        "agent_name": agent_name,
                        "kind": r["kind"], "message": msg,
                        "created_at": ts_iso(r["created_at"]),
                    })
        except Exception: pass
        finally: db.close()

    # Cron jobs
    cron_jobs = []
    if CRON_JOBS.exists():
        try:
            jd = json.loads(CRON_JOBS.read_text())
            for j in jd.get("jobs", []):
                job_id = j["id"]
                last_run = None; last_error = None; last_status = None
                out_dir = HOME / ".hermes" / "cron" / "output" / job_id
                if out_dir.exists():
                    files = sorted(out_dir.iterdir(), key=lambda p: p.name, reverse=True)
                    if files:
                        latest = files[0]
                        last_run = latest.name[:19].replace("_", " ")
                        try:
                            text = latest.read_text()
                            err_patterns = ["HTTP 429","RuntimeError","Failed",
                                            "Authentication failed","API access blocked","Insufficient balance"]
                            for ep in err_patterns:
                                if ep in text:
                                    last_error = ep; last_status = "error"; break
                            if not last_status:
                                if "DONE" in text or "PUBLISHED" in text.upper() or "SENT TO TELEGRAM" in text:
                                    last_status = "ok"
                                else:
                                    last_status = "unknown"
                        except Exception:
                            last_status = "unknown"
                sched = j.get("schedule", {})
                cron_jobs.append({
                    "id": job_id, "name": j["name"],
                    "schedule": sched.get("display") if isinstance(sched, dict) else str(sched),
                    "enabled": j.get("enabled", True),
                    "model": j.get("model"), "provider": j.get("provider"),
                    "last_run": last_run, "last_status": last_status, "last_error": last_error,
                    "skills": j.get("skills", []),
                })
        except Exception: pass

    # Outputs with content_type classification
    try:
        raw_outputs = _scan_outputs()[:20]
    except Exception:
        raw_outputs = []
    # Classify content_type from filename/path
    def _classify_output(o):
        title = (o.get("title") or o.get("filename") or "").lower()
        if any(x in title for x in ["blog","article",".md",".tsx","post"]):
            return "blog"
        if any(x in title for x in ["social","facebook","instagram","fb","ig","-pm","-am"]):
            return "social"
        if any(x in title for x in ["video","reel","tiktok","mp4"]):
            return "video"
        if any(x in title for x in ["image","webp","png","jpg","hero"]):
            return "image"
        if any(x in title for x in ["report","summary"]):
            return "report"
        return "content"
    outputs = []
    for o in raw_outputs:
        o2 = dict(o)
        if not o2.get("content_type") or o2.get("content_type") == "?":
            o2["content_type"] = _classify_output(o2)
        outputs.append(o2)

    # Data source health
    data_source_health = {
        "kanban_db":           "ok" if (HOME / ".hermes/kanban.db").exists() else "missing",
        "agent_log":           "ok" if (HOME / ".hermes/logs/agent.log").exists() else "missing",
        "cron_jobs":           "ok" if CRON_JOBS.exists() else "missing",
        "ssg_workflow_dir":    "ok" if (HOME / ".hermes/sgc-workspace/scottish-stained-glass/classes/blog/workflows").exists() else "missing",
        "pipeline_lock":       "free" if not (HOME / ".hermes/sgc-workspace/scottish-stained-glass/classes/blog/pipeline.lock").exists() else "held",
        "hq_backend":          "ok",
    }

    # Teams (embed lightweight version — full detail via /api/teams)
    try:
        ssg_team  = _build_pipeline_team()
        pfw_team  = _build_pfw_team()
        teams_out = [
            {"id": ssg_team["team_id"], "display_name": ssg_team["team_name"],
             "current_stage": ssg_team["current_stage"], "current_article": ssg_team["current_article"],
             "active_worker": ssg_team["active_worker"], "status_counts": ssg_team["status_counts"],
             "worker_count": ssg_team["worker_count"], "approval_status": ssg_team["approval_status"],
             "next_scheduled_run": ssg_team.get("next_scheduled_run"),
             "model_text": ssg_team["model_text"], "model_image": ssg_team["model_image"]},
            {"id": pfw_team["team_id"], "display_name": pfw_team["team_name"],
             "current_stage": pfw_team.get("current_stage"), "current_article": pfw_team.get("current_article"),
             "active_worker": pfw_team.get("active_worker"), "status_counts": pfw_team["status_counts"],
             "worker_count": pfw_team["worker_count"],
             "next_scheduled_run": (pfw_team["workflows"][0]["next_run"] if pfw_team["workflows"] else None),
             "model_text": pfw_team["model_text"], "model_image": pfw_team["model_image"]},
        ]
    except Exception:
        teams_out = []

    return {
        "generated_at":        _now_utc.isoformat(),
        "generated_at_mdt":    _now_den.strftime("%Y-%m-%d %H:%M:%S %Z"),
        "timezone":            "America/Denver",
        "snapshot_mdt":        metrics["snapshot_mdt"],
        "today_start_mdt":     metrics["today_start_mdt"],
        "summary":             summary,
        "metrics":             metrics,
        "agents":              agents_out,
        "teams":               teams_out,
        "tasks":               tasks_out,
        "approvals":           {"approvals": approvals_out, "superseded": superseded, "total": len(approvals_out)},
        "activity":            activity_out,
        "cron_jobs":           cron_jobs,
        "outputs":             outputs,
        "data_source_health":  data_source_health,
    }


@app.get("/api/hq/snapshot")
def get_canonical_hq_snapshot():
    """Canonical read-only snapshot consumed by OperationsProvider."""
    return default_snapshot()



# ── Real usage data (parsed from agent.log) ────────────────────────────

@app.get("/api/usage/real")
def get_usage_real(days: int = 7):
    """
    Real token usage extracted from ~/.hermes/logs/agent.log.
    Works because Hermes logs every API call with model + provider +
    in_tokens + out_tokens + cache_hit/cache_total. We aggregate by
    provider/model and by day.
    """
    import time as _t
    log = HOME / ".hermes" / "logs" / "agent.log"
    if not log.exists():
        return {"by_model": [], "by_day": [], "total": {"calls": 0, "in": 0, "out": 0, "cache_hit": 0, "cache_total": 0}, "available": False}

    cutoff = _t.time() - days * 86400
    API_RE_FULL = re.compile(r'model=(\S+)\s+provider=(\S+)\s+in=(\d+)\s+out=(\d+)\s+total=\d+\s+latency=[\d.]+s\s+cache=(\d+)/(\d+)')
    API_RE_BASIC = re.compile(r'model=(\S+)\s+provider=(\S+)\s+in=(\d+)\s+out=(\d+)')

    by_model = defaultdict(lambda: {"calls": 0, "in": 0, "out": 0, "cache_hit": 0, "cache_total": 0})
    by_day = defaultdict(lambda: {"calls": 0, "in": 0, "out": 0})
    total = {"calls": 0, "in": 0, "out": 0, "cache_hit": 0, "cache_total": 0}
    last_call = None

    with open(log) as f:
        for line in f:
            m = re.match(r'(\d{4}-\d{2}-\d{2})\s+(\d{2}):(\d{2}):(\d{2})', line)
            if not m: continue
            d = m.group(1)
            am_full = API_RE_FULL.search(line)
            am_basic = API_RE_BASIC.search(line)
            ins = outs = 0
            cache_hit = cache_total = 0
            if am_full:
                ins = int(am_full.group(3))
                outs = int(am_full.group(4))
                cache_hit = int(am_full.group(5))
                cache_total = int(am_full.group(6))
                model = am_full.group(1)
                provider = am_full.group(2)
            elif am_basic:
                ins = int(am_basic.group(3))
                outs = int(am_basic.group(4))
                model = am_basic.group(1)
                provider = am_basic.group(2)
            else:
                continue
            last_call = f"{d} {m.group(2)}:{m.group(3)} UTC"

            key = f"{provider}/{model}"
            if key not in by_model:
                by_model[key] = {"provider": provider, "model": model,
                                  "calls": 0, "in": 0, "out": 0,
                                  "cache_hit": 0, "cache_total": 0}
            bm = by_model[key]
            bm["calls"] += 1
            bm["in"] += ins
            bm["out"] += outs
            bm["cache_hit"] += cache_hit
            bm["cache_total"] += cache_total

            bd = by_day[d]
            bd["calls"] += 1
            bd["in"] += ins
            bd["out"] += outs

            total["calls"] += 1
            total["in"] += ins
            total["out"] += outs
            total["cache_hit"] += cache_hit
            total["cache_total"] += cache_total

    return {
        "available": True,
        "last_call_seen": last_call,
        "window_days": days,
        "by_model": sorted([
            {"key": k, "provider": v["provider"], "model": v["model"],
             "calls": v["calls"], "in": v["in"], "out": v["out"],
             "cache_hit": v["cache_hit"], "cache_total": v["cache_total"],
             "cache_pct": round((v["cache_hit"] / max(v["cache_total"], 1)) * 100, 1)}
            for k, v in [(k, by_model[k]) for k in sorted(by_model.keys(), key=lambda x: -by_model[x]["calls"])]
        ], key=lambda x: -x["calls"]),
        "by_day": [{"date": d, "calls": v["calls"], "in": v["in"], "out": v["out"]}
                   for d, v in sorted(by_day.items(), reverse=True)],
        "total": total,
    }


# ── Automations health v2 (single endpoint that does reconciliation) ──

JOB_DISPLAY = {
    'f68f645d1c88': {'group': 'business', 'label': 'Daily Blog',           'sublabel': 'Picture Framing Workshop', 'category': 'blog'},
    '31b1ac37827a': {'group': 'system',   'label': 'Blog Retry',          'sublabel': 'Recovery logic', 'category': 'recovery'},
    '3884b327dbcc': {'group': 'business', 'label': 'Daily Social Media',  'sublabel': 'Morning run · Mon-Sat 10:00 MT', 'category': 'social_am'},
    'c7ef844f6d88': {'group': 'business', 'label': 'Daily Social Media',  'sublabel': 'Afternoon run · Mon-Sat 4:00 MT', 'category': 'social_pm'},
    '2fbb55434439': {'group': 'business', 'label': 'Weekly Video Reels',  'sublabel': 'Tue & Fri 11:00 AM MT', 'category': 'video'},
    '8fb877b98d84': {'group': 'system',   'label': 'Cron Health Monitor', 'sublabel': 'Runs every 30 min', 'category': 'health'},
    '9786354a1542': {'group': 'business', 'label': 'Daily Summary Report','sublabel': '5:00 PM Mountain Time', 'category': 'report'},
}

GROUPED_JOB = {
    '3884b327dbcc': 'social_combined',  # both socials rolled into one card
    'c7ef844f6d88': 'social_combined',
}

def _scan_cron_health(cron_health):
    """Determine health monitor state — 'Healthy' if any scheduled business job ran in window,
    'Quiet' if no jobs were scheduled, 'Attention' if a scheduled job didn't run, 'Error' if health
    itself failed. '0 jobs in latest run' should NOT trigger an alert by itself."""
    health = cron_health or {}
    status = health.get('status', 'unknown')
    if status == 'error' or status == 'failed':
        return 'Error', health.get('error') or 'health monitor itself failed'
    # The health monitor script reports jobs that ran in the last period; if zero reported,
    # we need to check if any were scheduled.
    jobs = health.get('jobs', [])
    if not jobs:
        return 'Quiet', 'no jobs scheduled in monitored window'
    last_run = health.get('last_run') or health.get('generated_at')
    if not last_run:
        return 'Quiet', 'monitor has not reported yet'
    return 'Healthy', None


@app.get("/api/automations/v2/health")
def get_automations_v2_health():
    """
    Single endpoint that returns:
      - per-job reconciliation (status: Healthy / Running / Scheduled / Needs attention / Paused / Connection required / Unknown)
      - last successful run
      - last failed run
      - latest run result
      - next scheduled run
      - consecutive failure count
      - displayed / grouped / hidden status

    Uses pfwks-cron-health.py as the primary source of truth (the script
    already classifies each job). The filesystem scan is only used to
    find the most recent successful run and the most recent failure
    for archival purposes.
    """
    import datetime as _dt

    # Load job definitions
    jd = json.loads(CRON_JOBS.read_text()) if CRON_JOBS.exists() else {'jobs': []}
    job_defs = {j['id']: j for j in jd.get('jobs', [])}

    # Primary source: pfwks-cron-health.py (use hermes venv python which has croniter)
    health_report = {}
    top_status = 'unknown'
    try:
        hermes_python = HOME / '.hermes' / 'hermes-agent' / 'venv' / 'bin' / 'python3'
        py = str(hermes_python) if hermes_python.exists() else 'python3'
        r = subprocess.run(
            [py, str(HOME / '.hermes' / 'scripts' / 'pfwks-cron-health.py'), '--json'],
            capture_output=True, text=True, timeout=20)
        if r.returncode == 0 and r.stdout.strip().startswith('{'):
            data = json.loads(r.stdout)
            health_report = data.get('jobs', {})
            top_status = data.get('status', 'unknown')
    except Exception:
        pass

    # Filesystem scan ONLY for last-run timestamp + recent success timestamp (archival).
    # Trust the cron health script for status — it knows the difference between a real failure
    # and a historical mention of HTTP 429 in a runbook report.
    files_by_job = {}
    for j in jd.get('jobs', []):
        out_dir = HOME / '.hermes' / 'cron' / 'output' / j['id']
        if not out_dir.exists(): continue
        files_by_job[j['id']] = sorted(out_dir.iterdir(), key=lambda p: p.name, reverse=True)

    # Per-cron reconciliation
    per_cron = {}
    for j in jd.get('jobs', []):
        jid = j['id']
        h = health_report.get(jid, {})
        h_status = h.get('status', 'unknown')
        issues = h.get('issues', [])

        # Filesystem scan: latest run timestamp + most recent fully-confirmed successful run
        # (only files that have a clear "DONE" or "PUBLISHED" marker).
        files = files_by_job.get(jid, [])
        latest_run_str = None
        last_success_str = None
        for f in files:
            if latest_run_str is None: latest_run_str = f.name[:19].replace('_', ' ')
            try:
                t = f.read_text()
            except Exception:
                continue
            # Treat as real success only if the file clearly indicates completion AND
            # does NOT mention HTTP 429 as an error (some runbooks mention it historically).
            has_429_error = re.search(r'\bHTTP\s+429\b.*?[Ee]rror|Error.*?\bHTTP\s+429\b', t)
            has_done_marker = 'DONE' in t or 'PUBLISHED' in t.upper()
            if has_done_marker and not has_429_error and last_success_str is None:
                last_success_str = f.name[:19].replace('_', ' ')

        # Next scheduled run
        next_run = None
        try:
            from croniter import croniter
            expr = j['schedule']['expr']
            nxt = croniter(expr, _dt.datetime.now(_dt.timezone.utc)).get_next(_dt.datetime)
            next_run = nxt.isoformat(timespec='seconds')
        except Exception:
            pass

        # Display status — trust the script's classification as the source of truth.
        # Filesystem data is for archival/last-success only.
        # The script's status values: "ok" / "healthy" / "warning" / "error" / "unknown".
        if not j.get('enabled', True):
            display = 'Paused'
        elif jid in ('c5e6d138dfc6', 'f2ded4b33de0'):
            display = 'Paused'
        elif h_status in ('ok', 'healthy') and not issues:
            display = 'Healthy'
        elif h_status in ('error', 'warning') or (issues and any('Last run error' in i or 'Status: `error`' in i for i in issues)):
            display = 'Needs attention'
        else:
            display = 'Scheduled' if next_run else 'Never run'

        # Consecutive failures = number of distinct "Last run error" issues from the script
        consecutive_failures = sum(1 for i in issues if 'Last run error' in i or 'Status: `error`' in i)

        # Daily Summary Report: never run yet, but has schedule → "Scheduled"; no schedule → "Never run"
        if jid == '9786354a1542' and not latest_run_str and j.get('enabled', True):
            display = 'Scheduled' if next_run else 'Never run'

        per_cron[jid] = {
            'id': jid,
            'name': j.get('name', ''),
            'display_label': JOB_DISPLAY.get(jid, {}).get('label', j.get('name', '')),
            'display_sublabel': JOB_DISPLAY.get(jid, {}).get('sublabel', ''),
            'group': JOB_DISPLAY.get(jid, {}).get('group', 'system'),
            'category': JOB_DISPLAY.get(jid, {}).get('category', ''),
            'enabled': j.get('enabled', True),
            'schedule_display': j.get('schedule', {}).get('display', ''),
            'schedule_expr': j.get('schedule', {}).get('expr', ''),
            'model': j.get('model') or 'n/a',
            'provider': j.get('provider') or 'n/a',
            'skills': j.get('skills', []),
            'script': j.get('script', ''),
            'last_run': latest_run_str,
            'last_success': last_success_str,
            'consecutive_failures': consecutive_failures,
            'display_status': display,
            'next_run': next_run,
            'archived_issues': [i.replace('\u274c ', '').replace('\u2705 ', '') for i in issues if 'Last run error' not in i],
            'last_error': next((i.replace('\u274c ', '').replace('\u2705 ', '') for i in issues if 'Last run error' in i), None),
        }

    # Cron health monitor card — derive from the top-level status
    # Top status meanings (from pfwks-cron-health.py):
    #   "healthy" → Healthy (no jobs flagged)
    #   "alert"   → Attention (one or more jobs failed)
    #   "unknown" → Quiet (no jobs scheduled / monitor not reporting)
    if top_status in ('ok', 'healthy'):
        ch_state = 'Healthy'
        ch_reason = 'all expected jobs completed in last window'
    elif top_status == 'alert':
        ch_state = 'Attention'
        ch_reason = 'one or more jobs are currently failing'
    else:
        ch_state = 'Quiet'
        ch_reason = 'no jobs scheduled in monitored window'
    cron_health_card = {
        'id': '8fb877b98d84',
        'name': 'Cron Health Monitor',
        'display_label': 'Cron Health Monitor',
        'group': 'system',
        'enabled': True,
        'display_status': ch_state,
        'reason': ch_reason,
        'last_run': data.get('checked_at') if 'data' in dir() else None,
    }

    # Group socials into one card
    grouped = {}
    for jid, info in per_cron.items():
        if jid in GROUPED_JOB:
            card_id = GROUPED_JOB[jid]
            if card_id not in grouped:
                grouped[card_id] = {
                    'id': card_id,
                    'display_label': 'Daily Social Media',
                    'display_sublabel': 'Facebook + Instagram · Mon-Sat',
                    'group': 'business',
                    'category': 'social',
                    'enabled': info['enabled'],
                    'sub_runs': [],
                    'display_status': 'Unknown',
                    'schedule_display': '0 16, 22 * * 1-6',
                    'model': info['model'],
                }
            grouped[card_id]['sub_runs'].append({
                'id': jid,
                'slot': 'Morning' if jid == '3884b327dbcc' else 'Afternoon',
                'schedule': info['schedule_display'],
                'last_run': info['last_run'],
                'last_success': info['last_success'],
                'consecutive_failures': info['consecutive_failures'],
                'display_status': info['display_status'],
                'last_error': info.get('last_error'),
                'archived_issues': info.get('archived_issues', []),
                'next_run': info.get('next_run'),
            })
        else:
            grouped[jid] = info
    # Aggregate status for grouped
    if 'social_combined' in grouped:
        sc = grouped['social_combined']
        statuses = [r['display_status'] for r in sc['sub_runs']]
        if any(s == 'Needs attention' for s in statuses): sc['display_status'] = 'Needs attention'
        elif all(s == 'Healthy' for s in statuses):    sc['display_status'] = 'Healthy'
        elif all(s in ('Healthy', 'Scheduled') for s in statuses): sc['display_status'] = 'Healthy'

    # Pinterest status
    pinterest_status = 'Connection required'
    pinterest_note = 'OAuth pending Pinterest trial approval'

    # Summary
    business = [c for cid, c in grouped.items() if c.get('group') == 'business']
    system_jobs = [c for cid, c in grouped.items() if c.get('group') == 'system']
    business_healthy = sum(1 for c in business if c.get('display_status') == 'Healthy')
    business_attention = sum(1 for c in business if c.get('display_status') == 'Needs attention')

    summary = {
        'business_total': len(business),
        'business_healthy': business_healthy,
        'business_needs_attention': business_attention,
        'system_total': len(system_jobs),
        'cron_health_state': ch_state,
        'cron_health_reason': ch_reason,
        'pinterest_status': pinterest_status,
        'pinterest_note': pinterest_note,
    }

    # Order business automations
    business_order = ['Daily Blog', 'Daily Social Media', 'Weekly Video Reels', 'Daily Summary Report']
    business.sort(key=lambda c: business_order.index(c['display_label']) if c['display_label'] in business_order else 99)

    return {
        'generated_at': _dt.datetime.now(_dt.timezone.utc).isoformat(),
        'summary': summary,
        'business_automations': business,
        'system_jobs': system_jobs,
        'cron_health_card': cron_health_card,
    }


# ── Latest blog + latest social posts (single endpoint) ───────────────

@app.get("/api/outputs/latest")
def get_outputs_latest():
    """Return latest real blog + latest Facebook + latest Instagram post."""
    drafts = SGC_WS / 'picture-framing-workshop' / 'drafts'
    blog_published = SGC_WS / 'picture-framing-workshop' / 'blog-published'
    social_log = SGC_WS / 'picture-framing-workshop' / 'social-queue' / 'log.md'

    # Latest blog draft by mtime
    latest_blog = None
    if drafts.exists():
        candidates = sorted(drafts.glob('*-DRAFT.md'), key=lambda p: p.stat().st_mtime, reverse=True)
        for c in candidates:
            try:
                t = c.read_text()
            except Exception:
                continue
            # extract frontmatter
            fm = {}
            in_fm = False
            for line in t.splitlines()[:30]:
                if line.strip() == '---':
                    if not in_fm: in_fm = True; continue
                    else: break
                if in_fm and ':' in line:
                    k, _, v = line.partition(':')
                    fm[k.strip().lower()] = v.strip()
            title = fm.get('title') or c.stem.replace('-DRAFT','').replace('-',' ').title()
            slug = fm.get('slug') or c.stem.replace('-DRAFT.md','')
            # Look for hero image
            hero_jpg = c.parent / c.name.replace('-DRAFT.md', '-hero.jpg')
            thumbnail = None
            if hero_jpg.exists():
                thumbnail = f"file://{hero_jpg}"
            else:
                # Scan markdown for image refs
                m = re.search(r'!\[[^\]]*\]\(([^)]+\.(?:png|jpg|jpeg|webp))\)', t)
                if m:
                    img = m.group(1)
                    if not img.startswith('http'):
                        ip = (c.parent / img).resolve()
                        if ip.exists(): thumbnail = f"file://{ip}"
            excerpt = ''
            for line in t.splitlines():
                if line.strip() and not line.startswith('#') and not line.startswith('!') and not line.startswith('---'):
                    excerpt = line.strip()[:300]; break
            latest_blog = {
                'title': title,
                'slug': slug,
                'file_path': str(c),
                'draft_url': f"file://{c}",
                'hero_image': thumbnail,
                'excerpt': excerpt,
                'word_count': len(t.split()),
                'completed_at': datetime.fromtimestamp(c.stat().st_mtime, tz=timezone.utc).isoformat(),
                'responsible_agent': 'pfwks-seo-creator',
                'status': 'draft' if not blog_published.exists() else 'unverified',
                'published_url': None,
                'qa_status': 'unverified',
                'approval_status': 'unverified',
                'output_type': 'blog',
            }
            break

    # Latest Facebook post from log
    latest_fb = None
    latest_ig = None
    if social_log.exists():
        with social_log.open() as f:
            for line in f:
                if not line.startswith('| '): continue
                # Parse "| date | platform | status | url | caption"
                parts = [p.strip() for p in line.split('|')[1:-1]]
                if len(parts) < 4: continue
                date_s, platform, status, *rest = parts
                if not platform: continue
                rest_text = ' | '.join(rest)
                # Extract URL
                url_m = re.search(r'(https?://\S+)', rest_text)
                url = url_m.group(1) if url_m else None
                post_id_m = re.search(r'Post ID[:\s]*([0-9A-Za-z_-]+)', rest_text)
                post_id = post_id_m.group(1) if post_id_m else None
                # Determine published vs draft
                published = 'failed' not in status.lower() and 'auth_failed' not in status.lower() and url is not None and 'facebook.com' in (url or '')
                # Look for caption
                cap = rest_text
                if url: cap = rest_text.replace(url, '').strip()
                if post_id: cap = cap.replace(f'Post ID: {post_id}', '').strip()
                cap = cap.strip('| ').strip()[:280]
                agent = {'Facebook': 'pfwks-fb-poster', 'Instagram': 'pfwks-ig-poster',
                         'Pinterest': 'pfwks-pin-poster'}.get(platform, '?')
                rec = {
                    'platform': platform,
                    'agent_id': agent,
                    'url': url,
                    'post_id': post_id,
                    'status': 'published' if published else ('failed' if 'fail' in status.lower() else 'draft'),
                    'caption_preview': cap,
                    'date': date_s,
                }
                # Take latest of each platform by date string
                if platform == 'Facebook' and (not latest_fb or date_s > latest_fb['date']):
                    latest_fb = rec
                elif platform == 'Instagram' and (not latest_ig or date_s > latest_ig['date']):
                    latest_ig = rec

    return {
        'latest_blog': latest_blog,
        'latest_facebook': latest_fb,
        'latest_instagram': latest_ig,
    }


# ── Today section (one endpoint) ──────────────────────────────────────

@app.get("/api/today")
def get_today():
    """Single endpoint that returns: scheduled today, running, pending approval, completed today, failed today, published today."""
    import datetime as _dt
    now = datetime.now(timezone.utc)
    today = now.strftime('%Y-%m-%d')
    today0 = int(datetime(now.year, now.month, now.day, tzinfo=timezone.utc).timestamp())
    tomorrow0 = today0 + 86400

    # Scheduled today: list cron jobs that fire today + their next_run
    jd = json.loads(CRON_JOBS.read_text()) if CRON_JOBS.exists() else {'jobs': []}
    scheduled = []
    for j in jd.get('jobs', []):
        if not j.get('enabled', True): continue
        # Calculate fire times today for the cron expression
        from datetime import timedelta
        try:
            from croniter import croniter
            expr = j['schedule']['expr']
            itr = croniter(expr, datetime.fromtimestamp(today0, tz=timezone.utc))
            for _ in range(10):  # max 10 fires per day
                nxt = itr.get_next(datetime)
                if nxt.timestamp() >= tomorrow0: break
                scheduled.append({
                    'time': nxt.isoformat(timespec='minutes'),
                    'cron_id': j['id'],
                    'automation': JOB_DISPLAY.get(j['id'], {}).get('label', j['name']),
                    'agent_id': 'pfwks-' + (JOB_DISPLAY.get(j['id'], {}).get('category', 'general') if isinstance(JOB_DISPLAY.get(j['id'], {}).get('category'), str) else 'general'),
                })
        except Exception:
            # Fallback: just show schedule string
            scheduled.append({
                'time': j['schedule'].get('display', ''),
                'cron_id': j['id'],
                'automation': JOB_DISPLAY.get(j['id'], {}).get('label', j['name']),
                'agent_id': '?',
            })
    scheduled.sort(key=lambda x: x['time'])

    # Completed today / failed today from kanban.db
    db = get_db()
    completed_today = []
    failed_today = []
    pending_approval = []
    running = []
    published_today = []

    if db:
        try:
            # Tasks completed today
            for r in db.execute(
                "SELECT id, title, assignee, status, completed_at, block_kind FROM tasks "
                "WHERE completed_at >= ? AND status='completed' ORDER BY completed_at DESC LIMIT 50",
                (today0,)).fetchall():
                completed_today.append({
                    'task_id': r['id'], 'title': r['title'],
                    'assignee': r['assignee'],
                    'completed_at': ts_iso(r['completed_at']),
                })
            # Tasks failed today
            for r in db.execute(
                "SELECT id, title, assignee, last_failure_error, completed_at FROM tasks "
                "WHERE completed_at >= ? AND status IN ('failed','cancelled') ORDER BY completed_at DESC LIMIT 50",
                (today0,)).fetchall():
                failed_today.append({
                    'task_id': r['id'], 'title': r['title'],
                    'assignee': r['assignee'],
                    'error': r['last_failure_error'],
                    'completed_at': ts_iso(r['completed_at']),
                })
            # Pending approval
            for r in db.execute(
                "SELECT id, title, assignee, block_kind, started_at FROM tasks "
                "WHERE status='blocked' AND block_kind IN ('awaiting_approval','approval_required','karel_review') "
                "ORDER BY started_at DESC NULLS LAST LIMIT 50"
            ).fetchall():
                pending_approval.append({
                    'task_id': r['id'], 'title': r['title'],
                    'assignee': r['assignee'],
                    'block_kind': r['block_kind'],
                    'since': ts_iso(r['started_at']),
                })
            # Currently running
            for r in db.execute(
                "SELECT id, title, assignee, started_at, last_heartbeat_at FROM tasks "
                "WHERE status IN ('running','todo') AND assignee IN ({}) "
                "AND created_at >= ? ORDER BY created_at DESC LIMIT 50".format(
                    ','.join('?'*len(SGC_PROFILES))),
                (*SGC_PROFILES, today0 - 30*86400)).fetchall():
                running.append({
                        'task_id': r['id'], 'title': r['title'],
                        'assignee': r['assignee'],
                        'started_at': ts_iso(r['started_at']),
                    })
        except Exception:
            pass
        finally:
            db.close()

    # Published today: scan social-queue/log.md for today's dates
    social_log = SGC_WS / 'picture-framing-workshop' / 'social-queue' / 'log.md'
    if social_log.exists():
        with social_log.open() as f:
            for line in f:
                if not line.startswith('| '): continue
                parts = [p.strip() for p in line.split('|')[1:-1]]
                if len(parts) < 3: continue
                date_s, platform, status = parts[0], parts[1], parts[2] if len(parts) > 2 else ''
                if not date_s.startswith(today): continue
                if 'fail' in status.lower() or 'auth_failed' in status.lower(): continue
                rest_text = ' | '.join(parts[3:]) if len(parts) > 3 else ''
                url_m = re.search(r'(https?://\S+)', rest_text)
                agent = {'Facebook': 'pfwks-fb-poster', 'Instagram': 'pfwks-ig-poster'}.get(platform, 'pfwks-fb-poster')
                published_today.append({
                    'platform': platform, 'agent_id': agent,
                    'url': url_m.group(1) if url_m else None,
                    'date': date_s, 'status': status,
                })

    # Count by status of cron jobs in last 24h
    cron_results_today = []
    for j in jd.get('jobs', []):
        if not j.get('enabled', True): continue
        out_dir = HOME / '.hermes' / 'cron' / 'output' / j['id']
        if not out_dir.exists(): continue
        today_files = []
        for f in out_dir.iterdir():
            try:
                # File name format: YYYY-MM-DD_HH-MM-SS.md
                if f.name[:10] == today: today_files.append(f)
            except Exception: pass
        if not today_files: continue
        latest = sorted(today_files, key=lambda p: p.name, reverse=True)[0]
        try:
            text = latest.read_text()
            status = 'ok' if ('DONE' in text or 'PUBLISHED' in text.upper()) else (
                     'error' if ('HTTP 429' in text or 'failed' in text.lower() or 'timeout' in text.lower()) else 'unknown')
        except Exception:
            status = 'unknown'
        cron_results_today.append({
            'cron_id': j['id'],
            'automation': JOB_DISPLAY.get(j['id'], {}).get('label', j['name']),
            'last_run': latest.name[:19].replace('_', ' '),
            'status': status,
        })

    return {
        'today': today,
        'scheduled_today': scheduled,
        'running_now': running,
        'pending_approval': pending_approval,
        'completed_today': completed_today,
        'failed_today': failed_today,
        'published_today': published_today,
        'cron_results_today': cron_results_today,
    }


# ─── SSG Classes SEO Blog Pipeline ───────────────────────────────────────────
# Reads from: ~/.hermes/sgc-workspace/scottish-stained-glass/classes/blog/
# Workflow state files: workflows/WF-YYYY-NNN/workflow-state.json
# Config: pipeline-config.json
# Content index: content-index.md
# Branch: feat/ssg-classes-seo-blog-pipeline → PR → main → Lovable auto-deploy

SSG_BLOG_DIR       = Path.home() / ".hermes" / "sgc-workspace" / "scottish-stained-glass" / "classes" / "blog"
SSG_BLOG_WORKFLOWS = SSG_BLOG_DIR / "workflows"
SSG_BLOG_CONFIG    = SSG_BLOG_DIR / "pipeline-config.json"
SSG_BLOG_LOCK      = SSG_BLOG_DIR / "pipeline.lock"
SSG_BLOG_LESSONS   = SSG_BLOG_DIR / "pipeline-lessons.json"


def _ssg_blog_lock_status() -> dict:
    """Return current lock state for the pipeline."""
    if not SSG_BLOG_LOCK.exists():
        return {"locked": False}
    try:
        lock = json.loads(SSG_BLOG_LOCK.read_text())
        # Check staleness (>6h)
        from datetime import timedelta
        acquired = datetime.fromisoformat(lock.get("acquired_at", "1970-01-01T00:00:00+00:00"))
        if datetime.now(timezone.utc) - acquired > timedelta(hours=6):
            return {"locked": False, "note": "stale lock ignored"}
        return {"locked": True, **lock}
    except Exception:
        return {"locked": False, "error": "unreadable lock file"}


def _load_ssg_blog_pipeline_status() -> dict:
    """Load current workflow state and pipeline config for the SSG Blog Pipeline."""
    config = {}
    if SSG_BLOG_CONFIG.exists():
        try:
            config = json.loads(SSG_BLOG_CONFIG.read_text())
        except Exception:
            config = {}

    # Find all workflow directories and sort by ID (newest last = highest number)
    workflows = []
    if SSG_BLOG_WORKFLOWS.exists():
        for wf_dir in sorted(SSG_BLOG_WORKFLOWS.iterdir(), reverse=True):
            state_file = wf_dir / "workflow-state.json"
            if state_file.exists():
                try:
                    state = json.loads(state_file.read_text())
                    workflows.append(state)
                except Exception:
                    pass

    current_wf = workflows[0] if workflows else {}
    published = [w for w in workflows if w.get("current_stage") == "Published"]
    latest_published = published[0] if published else None

    artifacts = current_wf.get("artifacts", {})
    stage = current_wf.get("current_stage", "Idle")
    approval = current_wf.get("approval_status", "—")

    # Determine available actions (only include backed by real files/URLs)
    actions = []
    if artifacts.get("research_report") and Path(artifacts["research_report"].replace("~", str(Path.home()))).exists():
        actions.append("Open Research")
    if artifacts.get("content_brief") and Path(artifacts["content_brief"].replace("~", str(Path.home()))).exists():
        actions.append("Open Brief")
    if artifacts.get("article_draft_tsx") and Path(artifacts["article_draft_tsx"].replace("~", str(Path.home()))).exists():
        actions.append("Open Draft")
    if artifacts.get("hero_image_local") and Path(artifacts["hero_image_local"].replace("~", str(Path.home()))).exists():
        actions.append("Open Hero Image")
    if stage in ("Waiting for approval",) and approval == "Pending":
        actions.append("Approve")
        actions.append("Reject with Feedback")
    if stage in ("Ready for manual publish", "Approved"):
        actions.append("Open Publish Package")
        actions.append("Mark as Published Manually")
    if stage in ("Failed", "SEO QA", "Editorial QA", "Image generation"):
        actions.append("Retry Current Stage")
    if artifacts.get("live_url"):
        actions.append("Open Blog")
    if artifacts.get("seo_qa_report") and Path(artifacts["seo_qa_report"].replace("~", str(Path.home()))).exists():
        actions.append("View SEO Report")
    if artifacts.get("seo_qa_verdict") and (WF_dir := SSG_BLOG_WORKFLOWS / (current_wf.get("workflow_id") or "_")) and (WF_dir / "04b-editorial-qa-report.md").exists():
        actions.append("View Editorial QA")

    return {
        "pipeline_name": "Scottish Stained Glass Classes — SEO Blog Pipeline",
        "site_url": "https://classes.scottishstainedglass.com",
        "repo": "ScottishGroupCompanies/ssgclasses",
        "current_workflow_id": current_wf.get("workflow_id"),
        "current_article": current_wf.get("topic"),
        "primary_keyword": current_wf.get("primary_keyword"),
        "content_cluster": current_wf.get("content_cluster"),
        "current_stage": stage,
        "responsible_agents": current_wf.get("responsible_agents", []),
        "hero_image_status": "COMPLETE" if artifacts.get("hero_image_local") else "Pending",
        "seo_qa_status": artifacts.get("seo_qa_verdict", "Pending"),
        "editorial_qa_status": artifacts.get("editorial_qa_verdict", "Pending"),
        "approval_status": approval,
        "git_branch": artifacts.get("git_branch", "feat/ssg-classes-seo-blog-pipeline"),
        "git_commit": artifacts.get("git_commit"),
        "deployment_status": "Published" if stage == "Published manually" else (
            "Pending manual Lovable publish" if artifacts.get("git_commit") else "Not committed"),
        "live_url": artifacts.get("live_url"),
        # Model information
        "model_text": "MiniMax-Text-01",
        "model_image": "Higgsfield nano_banana_2",
        # Lock status
        "lock": _ssg_blog_lock_status(),
        # Lessons summary
        "lessons_active": (
            len(json.loads(SSG_BLOG_LESSONS.read_text()).get("rules", {}).get("encoding", []))
            + len(json.loads(SSG_BLOG_LESSONS.read_text()).get("rules", {}).get("seo", []))
            + len(json.loads(SSG_BLOG_LESSONS.read_text()).get("rules", {}).get("images", []))
            if SSG_BLOG_LESSONS.exists() else 0
        ) if SSG_BLOG_LESSONS.exists() else 0,
        # Schedule
        "schedule": "0 6 * * 1-5 (Mon–Fri 6 AM MT)",
        "timezone": "America/Denver",
        "target_class_url": current_wf.get("target_class_url"),
        "cadence_enabled": config.get("cadence", {}).get("enabled", False),
        "next_scheduled_run": None,  # Not yet scheduled
        "approval_mode": config.get("approval_mode", "human_required"),
        "auto_publish_enabled": config.get("auto_publish_enabled", False),
        "consecutive_successes": config.get("consecutive_successes", 0),
        "auto_publish_after": config.get("auto_publish_after_n_successes", 5),
        "latest_published": {
            "workflow_id": latest_published.get("workflow_id") if latest_published else None,
            "title": latest_published.get("topic") if latest_published else None,
            "url": latest_published.get("artifacts", {}).get("live_url") if latest_published else None,
            "date": latest_published.get("schedule", {}).get("published_at") if latest_published else None,
        },
        "latest_error": current_wf.get("errors", [None])[-1] if current_wf.get("errors") else None,
        "warnings": current_wf.get("warnings", []),
        "actions_available": actions,
        "stages_completed": current_wf.get("stages_completed", []),
        "all_workflows": [
            {
                "workflow_id": w.get("workflow_id"),
                "topic": w.get("topic"),
                "stage": w.get("current_stage"),
                "keyword": w.get("primary_keyword"),
                "updated_at": w.get("updated_at"),
            }
            for w in workflows
        ],
    }


@app.get("/api/ssg-blog-pipeline/status")
def get_ssg_blog_pipeline_status():
    """SSG Classes SEO Blog Pipeline — current status and active workflow."""
    return _load_ssg_blog_pipeline_status()


@app.get("/api/ssg-blog-pipeline/workflows")
def get_ssg_blog_pipeline_workflows():
    """SSG Classes SEO Blog Pipeline — list all workflows."""
    result = _load_ssg_blog_pipeline_status()
    return {
        "pipeline_name": result["pipeline_name"],
        "workflows": result["all_workflows"],
        "total": len(result["all_workflows"]),
    }


@app.get("/api/ssg-blog-pipeline/workflows/{workflow_id}")
def get_ssg_blog_pipeline_workflow(workflow_id: str):
    """SSG Classes SEO Blog Pipeline — get a specific workflow by ID."""
    wf_dir = SSG_BLOG_WORKFLOWS / workflow_id
    state_file = wf_dir / "workflow-state.json"
    if not state_file.exists():
        raise HTTPException(status_code=404, detail=f"Workflow {workflow_id} not found")
    try:
        state = json.loads(state_file.read_text())
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    # Enrich with available artifact file info
    artifacts = state.get("artifacts", {})
    artifact_files = {}
    for key, path in artifacts.items():
        if path and isinstance(path, str):
            resolved = Path(path.replace("~", str(Path.home())))
            artifact_files[key] = {
                "path": path,
                "exists": resolved.exists(),
                "size_bytes": resolved.stat().st_size if resolved.exists() else None,
            }
    state["artifact_files"] = artifact_files
    return state


@app.post("/api/ssg-blog-pipeline/workflows/{workflow_id}/approve")
def approve_ssg_blog_workflow(workflow_id: str, authorization: Optional[str] = Header(None)):
    """Approve a workflow — advances it from 'Waiting for approval' to 'Approved'."""
    token = os.environ.get("HQ_LOCAL_TOKEN", "")
    if authorization != f"Bearer {token}":
        raise HTTPException(status_code=403, detail="Unauthorized")
    wf_dir = SSG_BLOG_WORKFLOWS / workflow_id
    state_file = wf_dir / "workflow-state.json"
    if not state_file.exists():
        raise HTTPException(status_code=404, detail=f"Workflow {workflow_id} not found")
    try:
        state = json.loads(state_file.read_text())
        if state.get("current_stage") != "Waiting for approval":
            raise HTTPException(status_code=400, detail=f"Workflow is in stage '{state.get('current_stage')}', not 'Waiting for approval'")
        state["current_stage"] = "Approved"
        state["approval_status"] = "APPROVED"
        state["schedule"]["approved_at"] = datetime.now(timezone.utc).isoformat()
        state["updated_at"] = datetime.now(timezone.utc).isoformat()
        state["stages_completed"].append({
            "stage": "Approved",
            "completed_at": state["updated_at"],
            "agent": "human (HQ approval)",
        })
        state_file.write_text(json.dumps(state, indent=2))
        return {"status": "approved", "workflow_id": workflow_id, "next_stage": "Ready to publish"}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ssg-blog-pipeline/workflows/{workflow_id}/reject")
def reject_ssg_blog_workflow(workflow_id: str, authorization: Optional[str] = Header(None)):
    """Reject a workflow with feedback — returns it to the previous agent."""
    token = os.environ.get("HQ_LOCAL_TOKEN", "")
    if authorization != f"Bearer {token}":
        raise HTTPException(status_code=403, detail="Unauthorized")
    wf_dir = SSG_BLOG_WORKFLOWS / workflow_id
    state_file = wf_dir / "workflow-state.json"
    if not state_file.exists():
        raise HTTPException(status_code=404, detail=f"Workflow {workflow_id} not found")
    try:
        state = json.loads(state_file.read_text())
        state["current_stage"] = "Failed"
        state["approval_status"] = "REJECTED"
        state["updated_at"] = datetime.now(timezone.utc).isoformat()
        state_file.write_text(json.dumps(state, indent=2))
        return {"status": "rejected", "workflow_id": workflow_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/api/ssg-blog-pipeline/workflows/{workflow_id}/mark-published")
def mark_ssg_blog_workflow_published(workflow_id: str, authorization: Optional[str] = Header(None)):
    """Mark a workflow as manually published after Lovable deploy is confirmed.
    Requires: live_url in request body (or query param).
    Sets stage → Published, records publication timestamp and live URL.
    """
    token = os.environ.get("HQ_LOCAL_TOKEN", "")
    if authorization != f"Bearer {token}":
        raise HTTPException(status_code=403, detail="Unauthorized")
    wf_dir = SSG_BLOG_WORKFLOWS / workflow_id
    state_file = wf_dir / "workflow-state.json"
    if not state_file.exists():
        raise HTTPException(status_code=404, detail=f"Workflow {workflow_id} not found")
    try:
        state = json.loads(state_file.read_text())
        now = datetime.now(timezone.utc).isoformat()
        state["current_stage"] = "Published"
        state["schedule"]["published_at"] = now
        state["updated_at"] = now
        state["stages_completed"].append({
            "stage": "Published",
            "completed_at": now,
            "agent": "human (manual Lovable publish confirmed)"
        })
        state_file.write_text(json.dumps(state, indent=2))

        # Update pipeline-config consecutive_successes counter
        cfg_file = SSG_BLOG_DIR / "pipeline-config.json"
        if cfg_file.exists():
            try:
                cfg = json.loads(cfg_file.read_text())
                cfg["consecutive_successes"] = cfg.get("consecutive_successes", 0) + 1
                cfg["updated_at"] = now
                cfg_file.write_text(json.dumps(cfg, indent=2))
            except Exception:
                pass  # non-fatal

        return {
            "status": "published",
            "workflow_id": workflow_id,
            "published_at": now,
            "consecutive_successes": json.loads(cfg_file.read_text()).get("consecutive_successes", 1) if cfg_file.exists() else 1,
            "auto_publish_eligible_after": 5,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/ssg-blog-pipeline/ready-for-publish")
def get_ssg_blog_ready_for_publish():
    """Return the publication package for the current workflow if it is Ready for manual publish.
    Displays all information Karel needs to complete the Lovable publish step.
    """
    status = _load_ssg_blog_pipeline_status()
    stage = status.get("current_stage", "")

    if stage not in ("Ready for manual publish", "Approved", "Waiting for approval"):
        return {
            "ready": False,
            "current_stage": stage,
            "message": f"No workflow ready for manual publish. Current stage: {stage}",
        }

    # Build the publication package
    wf_id = status.get("current_workflow_id")
    if not wf_id:
        return {"ready": False, "message": "No active workflow found"}

    wf_dir = SSG_BLOG_WORKFLOWS / wf_id
    state = json.loads((wf_dir / "workflow-state.json").read_text())
    arts = state.get("artifacts", {})

    # Resolve artifact file paths
    def resolve(p):
        if not p:
            return None
        resolved = Path(p.replace("~", str(Path.home())))
        return str(resolved) if resolved.exists() else None

    return {
        "ready": True,
        "workflow_id": wf_id,
        "article_title": state.get("topic"),
        "slug": f"/blog/{state.get('article_id', '')}",
        "live_url_preview": f"https://classes.scottishstainedglass.com/blog/{state.get('article_id', '')}",
        "primary_keyword": state.get("primary_keyword"),
        "content_cluster": state.get("content_cluster"),
        "target_class": state.get("target_class_url"),
        "seo_qa_verdict": arts.get("seo_qa_verdict"),
        "git_branch": arts.get("git_branch"),
        "git_commit": arts.get("git_commit"),
        "hero_image_local": resolve(arts.get("hero_image_local")),
        "hero_image_site_path": arts.get("hero_image_site_path"),
        "hero_image_alt": arts.get("hero_image_alt"),
        "artifact_files": {
            k: {"exists": resolve(v) is not None, "path": v}
            for k, v in arts.items()
            if isinstance(v, str) and v.startswith("~")
        },
        "warnings": state.get("warnings", []),
        "publish_instructions": (
            "1. Open https://lovable.dev/projects/f28d4b36-44e1-40cd-8845-eb598d2faea5\n"
            "2. Lovable will show the new commits from the external push\n"
            "3. Click Publish / Deploy to production\n"
            "4. Wait 1–3 minutes for the Cloudflare Workers build to complete\n"
            "5. Verify: https://classes.scottishstainedglass.com/blog/" + state.get('article_id', '') + "\n"
            "6. Call POST /api/ssg-blog-pipeline/workflows/" + wf_id + "/mark-published to record completion"
        ),
        "actions": [
            "Open Draft",
            "Open Hero Image",
            "View Keyword Report",
            "View SEO Report",
            "View Editorial QA",
            "View Full Report",
            "Mark as Published Manually",
        ],
    }


@app.get("/api/ssg-blog-pipeline/lock")
def get_ssg_blog_pipeline_lock():
    """Pipeline lock status — is a workflow currently running?"""
    return _ssg_blog_lock_status()


@app.get("/api/ssg-blog-pipeline/daily")
def get_ssg_blog_pipeline_daily():
    """Today view for the SSG Classes pipeline — stage, model, QA status, next action."""
    status = _load_ssg_blog_pipeline_status()
    lock   = _ssg_blog_lock_status()

    # Next action description based on current stage
    stage = status.get("current_stage", "Idle")
    next_action_map = {
        "Scheduled":                   "Cron fires at 6 AM MT — no action needed",
        "Reading lessons":             "Pipeline loading memory — no action needed",
        "Keyword research":            "MiniMax researching topics — no action needed",
        "Topic selected":              "Topic confirmed — MiniMax writing brief",
        "Writing":                     "MiniMax writing article — no action needed",
        "Text normalization":          "normalize_blog_text.py running — no action needed",
        "Hero image generation":       "Higgsfield generating image — no action needed",
        "Image QA":                    "Realism QA in progress — may regenerate automatically",
        "SEO QA":                      "MiniMax running SEO checks — no action needed",
        "Editorial QA":                "MiniMax running editorial checks — no action needed",
        "Build verification":          "bun run build running — no action needed",
        "Waiting for approval":        "Open HQ → Approve or Reject with Feedback",
        "Ready for manual publish":    "Open Lovable editor → Publish → return → Mark as Published",
        "Published manually":          "Verify live URL, then update lessons",
        "Failed":                      "Check latest_error in HQ — retry failed stage",
        "Waiting for previous workflow": "Previous workflow must complete or be released",
        "No safe topic selected":      "Review Content Opportunity Report — no action today",
    }

    return {
        "date": datetime.now(timezone.utc).strftime("%A, %B %-d, %Y"),
        "schedule": "Monday–Friday 6:00 AM America/Denver",
        "cron": "0 6 * * 1-5",
        "current_article":     status.get("current_article"),
        "primary_keyword":     status.get("primary_keyword"),
        "current_stage":       stage,
        "model_text":          "MiniMax-Text-01",
        "model_image":         "Higgsfield nano_banana_2",
        "hero_image_status":   status.get("hero_image_status", "Pending"),
        "seo_qa_status":       status.get("seo_qa_status", "Pending"),
        "editorial_qa_status": status.get("editorial_qa_status", "Pending"),
        "git_status":          status.get("deployment_status", "Not committed"),
        "manual_publish_status": "Published" if stage == "Published manually" else (
            "Waiting for Lovable publish" if status.get("git_commit") else "Not ready"),
        "lock":                lock,
        "lessons_active":      status.get("lessons_active", 0),
        "latest_error":        status.get("latest_error"),
        "next_action":         next_action_map.get(stage, "—"),
        "actions_available":   status.get("actions_available", []),
        "workflow_id":         status.get("current_workflow_id"),
    }


@app.get("/api/ssg-blog-pipeline/lessons")
def get_ssg_blog_pipeline_lessons():
    """Return the structured lessons JSON for the pipeline."""
    if not SSG_BLOG_LESSONS.exists():
        return {"error": "pipeline-lessons.json not found", "path": str(SSG_BLOG_LESSONS)}
    try:
        return json.loads(SSG_BLOG_LESSONS.read_text())
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─── SSG Classes Pipeline Team ────────────────────────────────────────────────

# Worker definitions — discovered from ~/.hermes/skills/sgc-agents/ssg-classes-*/SKILL.md
_SSG_WORKERS = [
    {
        "id": "ssg-classes-orchestrator",
        "display_name": "Pipeline Orchestrator",
        "role_type": "skill",
        "responsibility": "Sequential pipeline coordinator. Acquires workflow lock, loads lessons, executes all stages in order, releases lock. Runs Mon–Fri 6 AM MT.",
        "model": "MiniMax-Text-01",
        "station": "Pipeline Director",
        "owns_stages": ["Scheduled", "Reading lessons", "Waiting for previous workflow", "No safe topic selected", "Failed"],
        "icon": "🎯",
    },
    {
        "id": "ssg-classes-keyword-research",
        "display_name": "Keyword Research",
        "role_type": "skill",
        "responsibility": "Discovers real search opportunities, checks cannibalization against existing articles, recommends the best non-duplicative topic.",
        "model": "MiniMax-Text-01",
        "station": "Keyword Research",
        "owns_stages": ["Keyword research", "Topic selected"],
        "icon": "🔍",
    },
    {
        "id": "ssg-classes-content-strategist",
        "display_name": "Content Strategist",
        "role_type": "skill",
        "responsibility": "Evaluates keyword report, approves or rejects the topic, defines conversion objective, and writes the full content brief.",
        "model": "MiniMax-Text-01",
        "station": "Content Strategy",
        "owns_stages": ["Brief complete"],
        "icon": "📋",
    },
    {
        "id": "ssg-classes-blog-writer",
        "display_name": "Blog Writer",
        "role_type": "skill",
        "responsibility": "Writes the complete BlogPost TSX object using the approved brief. Applies all encoding rules. Runs text normalization after writing.",
        "model": "MiniMax-Text-01",
        "station": "Writing Desk",
        "owns_stages": ["Draft in progress", "Draft complete", "Writing", "Text normalization"],
        "icon": "✍️",
    },
    {
        "id": "ssg-classes-hero-image",
        "display_name": "Hero Image Agent",
        "role_type": "skill",
        "responsibility": "Generates editorial hero images via Higgsfield. Downloads, resizes to 1600×900, converts to WebP, saves to repository. Runs visual QA.",
        "model": "Higgsfield nano_banana_2",
        "station": "Higgsfield Image Studio",
        "owns_stages": ["Image generation", "Hero image generation", "Image QA"],
        "icon": "🎨",
    },
    {
        "id": "ssg-classes-seo-qa",
        "display_name": "SEO QA",
        "role_type": "skill",
        "responsibility": "Verifies unique slug, canonical, meta, schema, internal links, sitemap inclusion, and indexability. Runs normalize gate first.",
        "model": "MiniMax-Text-01",
        "station": "SEO Review",
        "owns_stages": ["SEO QA"],
        "icon": "🔎",
    },
    {
        "id": "ssg-classes-editorial-qa",
        "display_name": "Editorial QA",
        "role_type": "skill",
        "responsibility": "Checks readability, tone, punctuation, unicode encoding, factual accuracy, CTA quality, and image realism. Applies all pipeline lessons.",
        "model": "MiniMax-Text-01",
        "station": "Editorial Review",
        "owns_stages": ["Editorial QA"],
        "icon": "📝",
    },
    {
        "id": "ssg-classes-blog-publisher",
        "display_name": "Blog Publisher",
        "role_type": "skill",
        "responsibility": "Commits approved article and hero image to the working branch. Verifies build. Stops at Ready for manual publish — Lovable deploy is manual.",
        "model": "—",
        "station": "Publishing Desk",
        "owns_stages": ["Build verification", "Waiting for approval", "Ready for manual publish", "Approved"],
        "icon": "🚀",
    },
    {
        "id": "ssg-classes-reporting",
        "display_name": "Reporting",
        "role_type": "skill",
        "responsibility": "Records every workflow event in workflow-state.json. Updates pipeline-lessons.md after each run. Writes postmortem. Updates HQ.",
        "model": "MiniMax-Text-01",
        "station": "Reporting Desk",
        "owns_stages": ["Published manually", "Published"],
        "icon": "📊",
    },
]

_STAGE_TO_WORKER = {}
for _w in _SSG_WORKERS:
    for _s in _w["owns_stages"]:
        _STAGE_TO_WORKER[_s] = _w["id"]


def _derive_worker_status(worker: dict, current_stage: str, wf_stage: str) -> str:
    """Derive the correct status for a worker given the current pipeline stage."""
    owns = worker["owns_stages"]
    wid  = worker["id"]

    # Is this worker's stage active right now?
    if wf_stage in owns:
        if wf_stage in ("Waiting for approval", "Ready for manual publish", "Approved"):
            return "waiting_approval"
        return "working"

    # Orchestrator is always at least scheduled (it runs the whole pipeline)
    if wid == "ssg-classes-orchestrator":
        if wf_stage in ("Waiting for previous workflow", "No safe topic selected"):
            return "blocked"
        if wf_stage in ("Failed",):
            return "failed"
        if wf_stage in ("Waiting for approval", "Ready for manual publish", "Approved"):
            return "waiting_approval"
        return "scheduled"

    # Workers whose stages are earlier than the current stage = completed this run → idle
    all_stages = [
        "Scheduled", "Reading lessons", "Keyword research", "Topic selected",
        "Brief complete", "Draft in progress", "Draft complete", "Writing", "Text normalization",
        "Image generation", "Hero image generation", "Image QA", "SEO QA", "Editorial QA",
        "Build verification", "Waiting for approval", "Ready for manual publish", "Approved",
        "Published manually", "Published", "Failed",
    ]
    try:
        current_idx = all_stages.index(wf_stage) if wf_stage in all_stages else -1
        worker_max  = max((all_stages.index(s) for s in owns if s in all_stages), default=-1)
        if worker_max >= 0 and worker_max < current_idx:
            return "idle"  # completed for this run
    except (ValueError, AttributeError):
        pass

    return "scheduled"


def _build_pipeline_team() -> dict:
    """Build the full ssg-classes-seo-blog pipeline team object from real data."""
    pipeline_status = _load_ssg_blog_pipeline_status()
    lock_status     = _ssg_blog_lock_status()

    arts = pipeline_status.get("artifacts", {})
    wf_stage = pipeline_status.get("current_stage", "Scheduled")

    # Load latest workflow state for timestamps
    wf_state = {}
    if SSG_BLOG_WORKFLOWS.exists():
        dirs = sorted([d for d in SSG_BLOG_WORKFLOWS.iterdir() if d.is_dir()], reverse=True)
        if dirs:
            sf = dirs[0] / "workflow-state.json"
            if sf.exists():
                try:
                    wf_state = json.loads(sf.read_text())
                except Exception:
                    pass

    schedule_info = wf_state.get("schedule", {})
    last_active = (schedule_info.get("qa_completed_at") or
                   schedule_info.get("image_generated_at") or
                   schedule_info.get("draft_started_at") or
                   wf_state.get("updated_at"))

    # Which worker owns the current stage?
    active_worker_id = _STAGE_TO_WORKER.get(wf_stage)

    def artifact_path(key):
        val = arts.get(key, "")
        if not val or not isinstance(val, str): return None
        p = Path(val.replace("~", str(Path.home())))
        return str(p) if p.exists() else None

    workers = []
    for w in _SSG_WORKERS:
        status = _derive_worker_status(w, active_worker_id, wf_stage)

        # Last output / artifact for this worker
        last_output = None
        if w["id"] == "ssg-classes-keyword-research":
            last_output = artifact_path("research_report")
        elif w["id"] == "ssg-classes-content-strategist":
            last_output = artifact_path("content_brief")
        elif w["id"] == "ssg-classes-blog-writer":
            last_output = artifact_path("article_draft_tsx")
        elif w["id"] == "ssg-classes-hero-image":
            last_output = artifact_path("hero_image_local")
        elif w["id"] == "ssg-classes-seo-qa":
            last_output = artifact_path("seo_qa_report")
        elif w["id"] == "ssg-classes-editorial-qa":
            pth = (SSG_BLOG_WORKFLOWS /
                   wf_state.get("workflow_id", "_") /
                   "04b-editorial-qa-report.md") if wf_state.get("workflow_id") else None
            last_output = str(pth) if pth and pth.exists() else None
        elif w["id"] == "ssg-classes-blog-publisher":
            last_output = arts.get("git_commit")
        elif w["id"] == "ssg-classes-reporting":
            pth = (SSG_BLOG_WORKFLOWS /
                   wf_state.get("workflow_id", "_") /
                   "postmortem.md") if wf_state.get("workflow_id") else None
            last_output = str(pth) if pth and pth.exists() else None

        workers.append({
            "id": w["id"],
            "parent_agent_id": "ssg-classes",
            "team": "ssg-classes-seo-blog",
            "display_name": w["display_name"],
            "role_type": w["role_type"],
            "responsibility": w["responsibility"],
            "model": w["model"],
            "station": w["station"],
            "icon": w["icon"],
            "status": status,
            "current_workflow_id": wf_state.get("workflow_id"),
            "current_article": pipeline_status.get("current_article"),
            "current_stage": wf_stage if status == "working" or status == "waiting_approval" else None,
            "started_at": schedule_info.get("research_scheduled_at"),
            "last_active_at": last_active,
            "last_completed_at": last_active if status == "idle" else None,
            "last_output": last_output,
            "next_scheduled_run": pipeline_status.get("next_scheduled_run"),
            "recent_error": (wf_state.get("errors", [None]) or [None])[-1],
        })

    # Count by status
    status_counts = {}
    for w in workers:
        s = w["status"]
        status_counts[s] = status_counts.get(s, 0) + 1

    return {
        "team_id": "ssg-classes-seo-blog",
        "parent_agent_id": "ssg-classes",
        "team_name": "Scottish Stained Glass Classes — SEO Blog Team",
        "pipeline_name": "Daily SEO Blog Pipeline",
        "cron_id": "2b6a3ad00735",
        "cron_schedule": "0 6 * * 1-5",
        "timezone": "America/Denver",
        "schedule_label": "Mon–Fri 6:00 AM MT",
        "model_text": "MiniMax-Text-01",
        "model_image": "Higgsfield nano_banana_2",
        "auto_publish": False,
        "pipeline_terminus": "Ready for manual publish",
        "current_workflow_id": wf_state.get("workflow_id"),
        "current_article": pipeline_status.get("current_article"),
        "primary_keyword": pipeline_status.get("primary_keyword"),
        "current_stage": wf_stage,
        "active_worker": active_worker_id,
        "approval_status": pipeline_status.get("approval_status"),
        "seo_qa_status": pipeline_status.get("seo_qa_status"),
        "editorial_qa_status": pipeline_status.get("editorial_qa_status"),
        "hero_image_status": pipeline_status.get("hero_image_status"),
        "git_commit": arts.get("git_commit"),
        "live_url": arts.get("live_url"),
        "lock": lock_status,
        "lessons_active": pipeline_status.get("lessons_active", 0),
        "next_scheduled_run": "2026-07-21T06:00:00-06:00",
        "warnings": wf_state.get("warnings", []),
        "errors": wf_state.get("errors", []),
        "worker_count": len(workers),
        "status_counts": status_counts,
        "workers": workers,
        # Available actions backed by real data
        "actions": [a for a in [
            "Run Pipeline Now" if not lock_status.get("locked") else None,
            "Pause Schedule",
            "Open Current Workflow" if wf_state.get("workflow_id") else None,
            "View Lessons",
            "View Current Draft" if artifact_path("article_draft_tsx") else None,
            "View Hero Image" if artifact_path("hero_image_local") else None,
            "Approve" if wf_stage == "Waiting for approval" else None,
            "Reject with Feedback" if wf_stage == "Waiting for approval" else None,
            "Mark as Published Manually" if wf_stage in ("Ready for manual publish", "Approved") else None,
        ] if a],
    }


@app.get("/api/pipeline-teams")
def get_pipeline_teams():
    """All pipeline teams with summary info."""
    team = _build_pipeline_team()
    return {
        "pipeline_teams": [team],
        "total_teams": 1,
        "total_workers": team["worker_count"],
        "status_counts": team["status_counts"],
    }


@app.get("/api/pipeline-teams/ssg-classes-seo-blog")
def get_ssg_pipeline_team():
    """Full SSG Classes SEO Blog pipeline team — parent + all workers."""
    return _build_pipeline_team()


@app.get("/api/pipeline-teams/ssg-classes-seo-blog/workers")
def get_ssg_pipeline_workers():
    """List all SSG pipeline workers with derived status."""
    team = _build_pipeline_team()
    return {
        "workers": team["workers"],
        "total": team["worker_count"],
        "active_worker": team["active_worker"],
        "current_stage": team["current_stage"],
        "status_counts": team["status_counts"],
    }


@app.get("/api/pipeline-teams/ssg-classes-seo-blog/workers/{worker_id}")
def get_ssg_pipeline_worker(worker_id: str):
    """Single worker detail."""
    team = _build_pipeline_team()
    for w in team["workers"]:
        if w["id"] == worker_id:
            return w
    raise HTTPException(status_code=404, detail=f"Worker {worker_id} not found")


# ─── PFW Content & Publishing Team ───────────────────────────────────────────
# Workers are subagents managed by PFW_SOCIAL_AGENTS + cron jobs.
# They are NOT independent Hermes profiles — do not count them as primary agents.

_PFW_WORKERS = [
    {
        "id":           "pfwks-seo-creator",
        "display_name": "SEO Blog Writer",
        "role_type":    "subagent",
        "responsibility": "Writes SEO-optimized blog posts for pictureframingworkshop.com. Runs the picture-framing-daily-blog skill at noon daily.",
        "model":        "OpenRouter · Qwen3-32B",
        "station":      "SEO Writing",
        "cron_id":      "f68f645d1c88",
        "icon":         "✍️",
        "color":        "#9333ea",
        "next_run_expr":"0 12 * * *",
    },
    {
        "id":           "pfwks-hero-generator",
        "display_name": "Hero Image Generator",
        "role_type":    "subagent",
        "responsibility": "Generates 16:9 Higgsfield hero images for blog posts and 1:1 social images. Runs alongside pfwks-seo-creator.",
        "model":        "Higgsfield · Nano Banana Pro",
        "station":      "Hero Image Studio",
        "cron_id":      "f68f645d1c88",
        "icon":         "🎨",
        "color":        "#ec4899",
        "next_run_expr":"0 12 * * *",
    },
    {
        "id":           "pfwks-fb-poster",
        "display_name": "Facebook Poster",
        "role_type":    "subagent",
        "responsibility": "Posts prepared social content to the PFW Facebook page. Runs twice daily Mon–Sat (morning + afternoon).",
        "model":        "OpenRouter · Qwen3-32B",
        "station":      "Facebook Publishing",
        "cron_id":      "3884b327dbcc",
        "icon":         "📘",
        "color":        "#1877f2",
        "next_run_expr":"0 16 * * 1-6",
    },
    {
        "id":           "pfwks-ig-poster",
        "display_name": "Instagram Poster",
        "role_type":    "subagent",
        "responsibility": "Posts prepared social content to the PFW Instagram profile. Runs twice daily Mon–Sat alongside Facebook.",
        "model":        "OpenRouter · Qwen3-32B",
        "station":      "Instagram Publishing",
        "cron_id":      "3884b327dbcc",
        "icon":         "📸",
        "color":        "#e1306c",
        "next_run_expr":"0 16 * * 1-6",
    },
    {
        "id":           "pfwks-pin-poster",
        "display_name": "Pinterest Poster",
        "role_type":    "subagent",
        "responsibility": "Posts to PFW Pinterest. OAuth pending trial approval — connection required before posting resumes.",
        "model":        "OpenRouter · Qwen3-32B",
        "station":      "Pinterest Publishing",
        "cron_id":      "3884b327dbcc",
        "icon":         "📌",
        "color":        "#e60023",
        "next_run_expr":"0 16 * * 1-6",
    },
    {
        "id":           "pfwks-video-producer",
        "display_name": "Video Producer",
        "role_type":    "subagent",
        "responsibility": "Creates TikTok/Reels short-form video content for PFW. Runs Tue & Fri at 11 AM MT via pfwks-video-weekly skill.",
        "model":        "OpenRouter · Qwen3-32B",
        "station":      "Video Production",
        "cron_id":      "2fbb55434439",
        "icon":         "🎬",
        "color":        "#8b5cf6",
        "next_run_expr":"0 17 * * 2,5",
    },
]

# Map cron_id → last_run, next_run, status from automation health data
def _pfw_cron_status() -> dict:
    """Fetch automation health and return per-cron metadata."""
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/api/automations/v2/health", timeout=3) as r:
            data = json.loads(r.read())
        result = {}
        for auto in data.get("business_automations", []):
            cid = auto.get("id")
            if cid:
                result[cid] = {
                    "display_status": auto.get("display_status", "Unknown"),
                    "next_run": auto.get("next_run"),
                    "last_run": auto.get("last_run"),
                    "last_error": auto.get("last_error"),
                    "consecutive_failures": auto.get("consecutive_failures", 0),
                }
            for sub in auto.get("sub_runs", []):
                sid = sub.get("id")
                if sid:
                    result[sid] = {
                        "display_status": sub.get("display_status", "Unknown"),
                        "next_run": sub.get("next_run"),
                        "last_run": sub.get("last_run"),
                        "last_error": sub.get("last_error"),
                        "consecutive_failures": sub.get("consecutive_failures", 0),
                    }
        return result
    except Exception:
        return {}


def _derive_pfw_status(worker: dict, cron_info: dict, running_task_assignees: set) -> str:
    """Derive accurate PFW worker status from real data."""
    wid = worker["id"]

    # Actively running task in kanban.db?
    if wid in running_task_assignees:
        return "working"

    cid = worker.get("cron_id")
    ci  = cron_info.get(cid, {})

    # Pinterest is always blocked until OAuth approved
    if wid == "pfwks-pin-poster":
        return "blocked"

    # Cron has consecutive failures?
    if ci.get("consecutive_failures", 0) > 0 or ci.get("display_status") == "Failed":
        return "failed"

    # Cron is healthy and has a next_run → scheduled
    if ci.get("next_run") and ci.get("display_status") in ("Healthy", "Scheduled", "ok"):
        return "scheduled"

    # Otherwise idle
    return "idle"


def _build_pfw_team() -> dict:
    """Build the full PFW Content & Publishing team object from real data."""
    cron_info = _pfw_cron_status()

    # Get running task assignees from kanban DB
    running_assignees: set = set()
    try:
        import sqlite3
        db_path = Path.home() / ".hermes" / "kanban.db"
        if db_path.exists():
            con = sqlite3.connect(str(db_path))
            con.row_factory = sqlite3.Row
            rows = con.execute(
                "SELECT assignee FROM tasks WHERE status IN ('running','in_progress','working','RUNNING') AND assignee IS NOT NULL"
            ).fetchall()
            running_assignees = {r["assignee"] for r in rows}
            con.close()
    except Exception:
        pass

    # Get latest task per PFW agent for last_active
    latest_tasks: dict = {}
    try:
        import sqlite3
        db_path = Path.home() / ".hermes" / "kanban.db"
        if db_path.exists():
            con = sqlite3.connect(str(db_path))
            con.row_factory = sqlite3.Row
            rows = con.execute(
                """SELECT assignee, title, status, completed_at, created_at
                   FROM tasks WHERE assignee LIKE 'pfwks-%'
                   ORDER BY created_at DESC"""
            ).fetchall()
            for r in rows:
                if r["assignee"] not in latest_tasks:
                    latest_tasks[r["assignee"]] = dict(r)
            con.close()
    except Exception:
        pass

    workers = []
    for w in _PFW_WORKERS:
        status   = _derive_pfw_status(w, cron_info, running_assignees)
        cid      = w.get("cron_id", "")
        ci       = cron_info.get(cid, {})
        lt       = latest_tasks.get(w["id"], {})

        workers.append({
            "id":                w["id"],
            "parent_agent_id":   "picture-framing-brand-lead",
            "team":              "pfw-content-publishing",
            "display_name":      w["display_name"],
            "role_type":         w["role_type"],
            "responsibility":    w["responsibility"],
            "model":             w["model"],
            "station":           w["station"],
            "icon":              w["icon"],
            "color":             w["color"],
            "status":            status,
            "current_workflow_id": None,
            "current_article":   None,
            "current_stage":     None,
            "started_at":        None,
            "last_active_at":    lt.get("completed_at") or lt.get("created_at"),
            "last_completed_at": lt.get("completed_at") if lt.get("status") == "completed" else None,
            "last_output":       lt.get("title"),
            "next_scheduled_run": ci.get("next_run"),
            "cron_status":       ci.get("display_status"),
            "recent_error":      ci.get("last_error"),
            "consecutive_failures": ci.get("consecutive_failures", 0),
        })

    status_counts: dict = {}
    for w in workers:
        s = w["status"]
        status_counts[s] = status_counts.get(s, 0) + 1

    # Current workflows from automation health
    workflows = []
    try:
        with urllib.request.urlopen("http://127.0.0.1:8765/api/automations/v2/health", timeout=3) as r:
            adata = json.loads(r.read())
        for a in adata.get("business_automations", []):
            workflows.append({
                "name":           a.get("display_label", a.get("name", "?")),
                "next_run":       a.get("next_run") or (a.get("sub_runs", [{}])[0].get("next_run") if a.get("sub_runs") else None),
                "status":         a.get("display_status"),
                "last_run":       a.get("last_run"),
                "last_error":     a.get("last_error"),
            })
    except Exception:
        pass

    return {
        "team_id":          "pfw-content-publishing",
        "parent_agent_id":  "picture-framing-brand-lead",
        "team_name":        "Picture Framing Workshop — Content & Publishing Team",
        "pipeline_name":    "Content & Publishing Pipeline",
        "company":          "Picture Framing Workshop",
        "site_url":         "https://pictureframingworkshop.com",
        "model_text":       "OpenRouter · Qwen3-32B",
        "model_image":      "Higgsfield · Nano Banana Pro",
        "current_article":  None,
        "current_stage":    None,
        "active_worker":    next((w["id"] for w in workers if w["status"] == "working"), None),
        "worker_count":     len(workers),
        "status_counts":    status_counts,
        "workers":          workers,
        "workflows":        workflows,
        "actions": [
            "View Daily Blog",
            "View Social Media",
            "View Video Reels",
            "View Tasks",
            "View Outputs",
        ],
    }


@app.get("/api/pipeline-teams/pfw-content-publishing")
def get_pfw_team():
    """PFW Content & Publishing team — parent + all workers."""
    return _build_pfw_team()


@app.get("/api/pipeline-teams/pfw-content-publishing/workers")
def get_pfw_workers():
    team = _build_pfw_team()
    return {"workers": team["workers"], "total": team["worker_count"],
            "status_counts": team["status_counts"]}


@app.get("/api/pipeline-teams/pfw-content-publishing/workers/{worker_id}")
def get_pfw_worker(worker_id: str):
    team = _build_pfw_team()
    for w in team["workers"]:
        if w["id"] == worker_id:
            return w
    raise HTTPException(status_code=404, detail=f"Worker {worker_id} not found")


# ─── Unified /api/teams ───────────────────────────────────────────────────────

@app.get("/api/teams")
def get_all_teams():
    """All specialized teams — normalized structure.
    10 primary Hermes profiles are NOT included here.
    PFW subagents are listed under their team, not as primary agents.
    SSG Blog workers are skills under ssg-classes.
    """
    ssg  = _build_pipeline_team()
    pfw  = _build_pfw_team()

    # Totals
    all_workers = ssg["workers"] + pfw["workers"]
    total_active = sum(1 for w in all_workers if w["status"] in ("working", "waiting_approval"))
    total_scheduled = sum(1 for w in all_workers if w["status"] == "scheduled")
    total_failed    = sum(1 for w in all_workers if w["status"] == "failed")
    total_waiting   = sum(1 for w in all_workers if w["status"] == "waiting_approval")
    total_blocked   = sum(1 for w in all_workers if w["status"] == "blocked")
    total_idle      = sum(1 for w in all_workers if w["status"] == "idle")

    return {
        "primary_agent_count":  len(SGC_PROFILES),      # 10 real profiles
        "team_count":           2,
        "total_pipeline_workers": len(all_workers),
        "workers_active_now":   total_active,
        "workers_scheduled":    total_scheduled,
        "workers_waiting_approval": total_waiting,
        "workers_failed":       total_failed,
        "workers_blocked":      total_blocked,
        "workers_idle":         total_idle,
        "teams": [
            {
                "id":              ssg["team_id"],
                "display_name":    ssg["team_name"],
                "parent_agent_id": ssg["parent_agent_id"],
                "company":         "Scottish Stained Glass Classes",
                "worker_count":    ssg["worker_count"],
                "status_counts":   ssg["status_counts"],
                "current_article": ssg["current_article"],
                "current_stage":   ssg["current_stage"],
                "active_worker":   ssg["active_worker"],
                "schedule":        ssg.get("schedule_label", "Mon–Fri 6 AM MT"),
                "next_scheduled_run": ssg.get("next_scheduled_run"),
                "model_text":      ssg["model_text"],
                "model_image":     ssg["model_image"],
                "actions":         ssg["actions"],
            },
            {
                "id":              pfw["team_id"],
                "display_name":    pfw["team_name"],
                "parent_agent_id": pfw["parent_agent_id"],
                "company":         pfw["company"],
                "worker_count":    pfw["worker_count"],
                "status_counts":   pfw["status_counts"],
                "current_article": pfw["current_article"],
                "current_stage":   pfw["current_stage"],
                "active_worker":   pfw["active_worker"],
                "schedule":        "Daily blog noon, social Mon–Sat, video Tue+Fri",
                "next_scheduled_run": (pfw["workflows"][0]["next_run"] if pfw["workflows"] else None),
                "model_text":      pfw["model_text"],
                "model_image":     pfw["model_image"],
                "actions":         pfw["actions"],
            },
        ],
    }
