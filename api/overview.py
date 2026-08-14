from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from snapshot_routes import _envelope
from _snapshot_storage import read_latest
class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        snap = read_latest()
        env = _envelope(snap)
        data = env["data"] if isinstance(env["data"], dict) else {}
        body = {"companies": data.get("companies", []), "summary": {"agents": len(data.get("agents", [])), "automations": len(data.get("automations", [])), "contentRuns": len(data.get("contentRuns", [])), "approvals": len(data.get("approvals", []))}, "freshnessStatus": env["freshnessStatus"], "generatedAt": env["generatedAt"], "sourceHeartbeat": env["sourceHeartbeat"]}
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(json.dumps(body, separators=(",", ":")).encode())
    def do_POST(self): self.send_response(405); self.end_headers()
