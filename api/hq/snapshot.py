from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from _snapshot_views import current, items, metadata, legacy_agent, legacy_automation

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        env = current()
        data = env.get("data") if isinstance(env, dict) and isinstance(env.get("data"), dict) else {}
        body = {
            "summary": {
                "primary_agents": len(items("agents")),
                "active_primary_agents": sum(str(a.get("state", "")).lower() in {"working", "running"} for a in items("agents")),
                "pipeline_workers": 0,
                "working": sum(str(a.get("state", "")).lower() in {"working", "running"} for a in items("agents")),
                "needsApproval": len(items("approvals")),
                "blocked": sum(str(a.get("state", "")).lower() in {"blocked", "failed"} for a in items("agents")),
                "failed": sum(str(a.get("state", "")).lower() == "failed" for a in items("agents")),
                "completedToday": 0,
            },
            "agents": [legacy_agent(a) for a in items("agents")],
            "tasks": [],
            "approvals": items("approvals"),
            "activity": items("activityEvents"),
            "cron_jobs": [legacy_automation(x) for x in items("automations")],
            "outputs": {},
            "data_source": "live-sanitized-snapshot" if env.get("freshnessStatus") != "UNAVAILABLE" else "unavailable",
            "as_of": env.get("generatedAt"),
            **metadata(env),
        }
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(body, separators=(",", ":")).encode())
    def do_POST(self):
        self.send_response(405)
        self.end_headers()

handler = handler
