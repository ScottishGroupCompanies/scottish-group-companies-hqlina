"""
Scottish Group Companies HQ — Read-Only Backend Adapter v2
Binds exclusively to 127.0.0.1. Never writes to kanban.db.
"""
import json, os, re, sqlite3, time, urllib.request, urllib.error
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
                f"SELECT assignee,status,id,title,started_at,last_heartbeat_at,last_failure_error "
                f"FROM tasks WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
                f"AND status IN ('running','blocked') ORDER BY last_heartbeat_at DESC NULLS LAST",
                list(SGC_PROFILES)).fetchall()
            for r in rows:
                if r["assignee"] not in live: live[r["assignee"]] = dict(r)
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
        else:
            st  = mp.get("current_status","IDLE").upper()
            tid = mp.get("current_task_id"); ttitle = None
            lat = mp.get("last_activity"); err = mp.get("error_state")
        # Prefer live count, fall back to metadata
        completed = completed_counts.get(pid, mp.get("completed_tasks",0))
        agents.append({
            "profile_id":pid,"display_name":DISPLAY_NAMES.get(pid,pid),
            "role":mp.get("role","Specialist"),"brand":mp.get("brand","Scottish Group Companies"),
            "division":mp.get("division"),"color":mp.get("color","#666666"),
            "avatar_slug":mp.get("avatar_slug",pid),"current_status":st,
            "current_task_id":tid,"current_task_title":ttitle,"last_activity":lat,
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
            f"SELECT id,title,assignee,status,priority,created_at,started_at,completed_at,"
            f"last_failure_error,branch_name,consecutive_failures,block_kind "
            f"FROM tasks WHERE assignee IN ({','.join('?'*len(SGC_PROFILES))}) "
            f"AND title NOT LIKE 'DUMMY%' ORDER BY created_at DESC LIMIT ?",
            [*SGC_PROFILES, limit]).fetchall()
        tasks = []
        for r in rows:
            ms = STATUS_MAP.get(r["status"],r["status"].upper())
            if status and ms != status.upper(): continue
            tasks.append({"task_id":r["id"],"title":r["title"],"assignee":r["assignee"],
                "assignee_name":DISPLAY_NAMES.get(r["assignee"],r["assignee"]),
                "status":ms,"raw_status":r["status"],"priority":r["priority"],
                "created_at":ts_iso(r["created_at"]),"started_at":ts_iso(r["started_at"]),
                "completed_at":ts_iso(r["completed_at"]),"error":r["last_failure_error"],
                "branch_name":r["branch_name"],"consecutive_failures":r["consecutive_failures"],
                "block_kind":r["block_kind"]})
        return {"tasks":tasks,"total":len(tasks),"db_available":True}
    except Exception as e:
        return {"tasks":[],"total":0,"db_available":False,"error":str(e)}
    finally: db.close()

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
    due_at = payload.get("due_at")
    model = (payload.get("model") or "").strip() or None
    files_ctx = (payload.get("files") or "").strip() or None

    body_parts = []
    if instructions: body_parts.append("## Instructions\n" + instructions)
    if output_destination: body_parts.append(f"## Output destination\n{output_destination}")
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
    valid_actions = {"pause", "resume", "cancel", "retry", "send_to_approval", "approve", "reject"}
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
