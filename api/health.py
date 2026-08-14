from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _snapshot_views import current

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        env = current()
        body = {"status": "ok", "service": "SGC HQ API", "version": "3.0.0", "storage": "sanitized-snapshot", "freshnessStatus": env.get("freshnessStatus"), "generatedAt": env.get("generatedAt"), "sourceHeartbeat": env.get("sourceHeartbeat")}
        self.send_response(200); self.send_header("Content-Type", "application/json"); self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(json.dumps(body, separators=(",", ":")).encode())
    def do_POST(self):
        self.send_response(405); self.end_headers()

handler = handler
