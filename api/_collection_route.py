from http.server import BaseHTTPRequestHandler
import json
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from snapshot_routes import _envelope
from _snapshot_storage import read_latest

class CollectionHandler(BaseHTTPRequestHandler):
    collection_name = ""
    response_key = "items"
    def do_GET(self):
        env = _envelope(read_latest())
        data = env["data"] if isinstance(env["data"], dict) else {}
        items = data.get(self.collection_name, []) if env["freshnessStatus"] != "UNAVAILABLE" else []
        body = {self.response_key: items, "freshnessStatus": env["freshnessStatus"], "generatedAt": env["generatedAt"], "sourceHeartbeat": env["sourceHeartbeat"]}
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(json.dumps(body, separators=(",", ":")).encode())
    def do_POST(self):
        self.send_response(405)
        self.end_headers()


def make_handler(collection_name, response_key="items"):
    return type("SnapshotCollectionHandler", (CollectionHandler,), {"collection_name": collection_name, "response_key": response_key})
