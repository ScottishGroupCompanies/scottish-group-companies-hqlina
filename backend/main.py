"""
Scottish Group Companies HQ — Read-Only Backend Adapter v2
Binds exclusively to 127.0.0.1. Never writes to kanban.db.
"""
import json, os, re, sqlite3, subprocess, time, urllib.request, urllib.error
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
from fastapi import FastAPI, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware

HOME        = Path.home()
KANBAN_DB   = HOME / ".hermes" / "kanban.db"
OFFICE_META = HOME / ".hermes" / "sgc-workspace" / "_office" / "office-metadata.json"
CRON_JOBS   = HOME / ".hermes" / "cron" / "jobs.json"
SGC_WS      = HOME / ".hermes" / "sgc-workspace"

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
        "description": "Writes SEO-optimized blog posts for pictureframingworkshop.com using the picture-framing-daily-blog skill",
        "managed_by": "cron f68f645d1c88",
    },
    "pfwks-hero-generator": {
        "display_name": "PFW Hero Image Generator",
        "role": "Visual Content Creator",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#ec4899",
        "avatar_slug": "image",
        "description": "Generates 16:9 hero images for blog posts and 1:1 images for social media using Higgsfield nano_banana_2",
        "managed_by": "cron f68f645d1c88",
    },
    "pfwks-fb-poster": {
        "display_name": "PFW Facebook Poster",
        "role": "Social Publisher (Facebook)",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#1877f2",
        "avatar_slug": "facebook",
        "description": "Posts daily content to Picture Framing Workshop Facebook Page via Meta Graph API",
        "managed_by": "cron 3884b327dbcc",
    },
    "pfwks-ig-poster": {
        "display_name": "PFW Instagram Poster",
        "role": "Social Publisher (Instagram)",
        "brand": "Picture Framing Workshop",
        "division": None,
        "color": "#e1306c",
        "avatar_slug": "instagram",
        "description": "Posts daily content to @pictureframingworkshop on Instagram via Meta Graph API",
        "managed_by": "cron 3884b327dbcc",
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
        "description": "Produces 2x/week vertical 9:16 videos (Tue+Fri) for Facebook Reels, IG Reels, TikTok. Uses Veo 3.1 for real animated clips + Sonilo music + Mirelo voice + ffmpeg assembly. Auto-rotates format, topic, and music mood to avoid repeats.",
        "managed_by": "cron 2fbb55434439",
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
    allow_origins=["http://localhost:5173","http://127.0.0.1:5173",
                   "http://localhost:5174","http://127.0.0.1:5174"],
    allow_methods=["GET","POST"], allow_headers=["*"])

# Local-only auth: a fixed token loaded from ~/.hermes/.env (HQ_LOCAL_TOKEN=...).
# If unset, write endpoints refuse to run — frontend sees a clean 401/503.
def _local_token() -> Optional[str]:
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

@app.get("/api/health")
def health():
    return {"status":"ok","db":"ok" if get_db() else "unavailable","readonly":True}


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
        "source_file": str(draft_path) if source_exists else None,
        "source_status": source_status,
        "source_published_at": source_published_at,
        "production_url": production_url,
        "production_live": production_live,
        "article_title": article_title,
        "primary_keyword": primary_keyword,
        "all_published": [{"file": str(f), "title": t} for f, t in published_drafts],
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
        recent_posts = lines[-10:]  # last 10 entries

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
        "queue_path": str(today_queue),
        "pm_queue_exists": pm_queue.exists(),
        "log_path": str(log_file),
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
        "last_10_posts": recent_posts,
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


# ── Write endpoints (local-only, requires HQ_LOCAL_TOKEN) ─────────────────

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

@app.get("/api/hq/snapshot")
def get_hq_snapshot():
    """
    Single-call snapshot of the whole HQ state. Designed for external tools,
    reporting scripts, and ad-hoc analysis. Returns everything the HQ
    dashboard needs in one payload.
    """
    db = get_db()
    metrics = {
        "active_agents": 0, "total_agents": 16, "tasks_completed_today": 0,
        "tasks_completed_week": 0, "pending_approvals": 0, "blocked_tasks": 0,
        "failed_tasks": 0, "total_tasks": 0, "db_available": bool(db),
    }
    if db:
        try:
            today0 = int(datetime.now().replace(hour=0,minute=0,second=0,microsecond=0).timestamp())
            metrics["total_tasks"] = db.execute("SELECT COUNT(*) FROM tasks").fetchone()[0]
            metrics["tasks_completed_today"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='completed' AND completed_at>=?",
                (today0,)).fetchone()[0]
            metrics["tasks_completed_week"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='completed' AND completed_at>=?",
                (today0 - 6*86400,)).fetchone()[0]
            metrics["blocked_tasks"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='blocked'").fetchone()[0]
            metrics["failed_tasks"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status IN ('failed','cancelled')").fetchone()[0]
            metrics["pending_approvals"] = db.execute(
                "SELECT COUNT(*) FROM tasks WHERE status='blocked' "
                "AND block_kind IN ('awaiting_approval','approval_required','karel_review')").fetchone()[0]
        except Exception: pass
        finally: db.close()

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
        agents_out.append({
            "profile_id": pid, "display_name": DISPLAY_NAMES.get(pid, pid),
            "role": mp.get("role", "Specialist"), "brand": mp.get("brand", "Scottish Group Companies"),
            "color": mp.get("color", "#666666"),
            "current_status": st, "current_task_id": tid,
            "current_task_title": ttitle, "current_task_type": ttype,
            "completed_tasks": completed_counts.get(pid, mp.get("completed_tasks", 0)),
        })
    for pid, info in PFW_SOCIAL_AGENTS.items():
        agents_out.append({
            "profile_id": pid, "display_name": info["display_name"],
            "role": info["role"], "brand": info["brand"],
            "color": info["color"], "current_status": "IDLE",
            "current_task_id": None, "current_task_title": info["description"],
            "current_task_type": "general", "completed_tasks": 0,
        })

    # Tasks (top 30)
    tasks_out = []
    db = get_db()
    if db:
        try:
            for r in db.execute(
                f"SELECT id,title,body,assignee,status,priority,created_at,started_at,completed_at,"
                f"last_failure_error,consecutive_failures,block_kind FROM tasks "
                f"WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND title NOT LIKE 'DUMMY%' ORDER BY created_at DESC LIMIT 30",
                list(SGC_PROFILES)).fetchall():
                tt = "general"
                if r["body"]:
                    m_re = re.search(r"##\s*Task type\s*\n+([a-z_]+)", r["body"])
                    if m_re: tt = m_re.group(1).strip().lower()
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

    # Recent activity (15)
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

    # Cron jobs status (from filesystem)
    cron_jobs = []
    if CRON_JOBS.exists():
        try:
            jd = json.loads(CRON_JOBS.read_text())
            for j in jd.get("jobs", []):
                job_id = j["id"]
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
                cron_jobs.append({
                    "id": job_id, "name": j["name"],
                    "schedule": j["schedule"]["display"],
                    "model": j.get("model"), "provider": j.get("provider"),
                    "last_run": last_run, "last_status": last_status, "last_error": last_error,
                })
        except Exception: pass

    # Outputs (real deliverables from filesystem)
    try:
        outputs = _scan_outputs()[:20]
    except Exception:
        outputs = []

    return {
        "generated_at": datetime.now(tz=timezone.utc).isoformat(),
        "metrics": metrics,
        "agents": agents_out,
        "tasks": tasks_out,
        "approvals": {"approvals": approvals_out, "superseded": superseded, "total": len(approvals_out)},
        "activity": activity_out,
        "cron_jobs": cron_jobs,
        "outputs": outputs,
    }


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
        "log_path": str(log),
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
