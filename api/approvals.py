from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _snapshot_views import current, items, metadata

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        env = current()
        body = {"approvals": items("approvals"), "total": len(items("approvals")), "superseded": [], **metadata(env)}
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(body, separators=(",", ":")).encode())
    def do_POST(self):
        self.send_response(405)
        self.end_headers()

handler = handler
