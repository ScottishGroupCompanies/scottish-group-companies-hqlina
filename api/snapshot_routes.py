"""Read-only Vercel routes backed by the last valid sanitized snapshot."""
from __future__ import annotations

from datetime import datetime, timezone
import json
from http.server import BaseHTTPRequestHandler
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _snapshot_contract import freshness_for
from _snapshot_storage import read_latest


def _envelope(snapshot):
    if not isinstance(snapshot, dict) or not snapshot.get("generatedAt"):
        return {"data": [], "freshnessStatus": "UNAVAILABLE", "generatedAt": None, "sourceHeartbeat": {"status": "unavailable"}}
    generated = snapshot["generatedAt"]
    return {"data": snapshot, "freshnessStatus": freshness_for(generated), "generatedAt": generated, "sourceHeartbeat": snapshot.get("sourceHeartbeat", {})}


def collection(name):
    snap = read_latest()
    env = _envelope(snap)
    data = env["data"] if isinstance(env["data"], dict) else {}
    return {"items": data.get(name, []), "freshnessStatus": env["freshnessStatus"], "generatedAt": env["generatedAt"], "sourceHeartbeat": env["sourceHeartbeat"]}


class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # This helper is intended to be copied by thin route modules.
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(_envelope(read_latest()), separators=(",", ":")).encode())

    def do_POST(self):
        self.send_response(405)
        self.end_headers()
