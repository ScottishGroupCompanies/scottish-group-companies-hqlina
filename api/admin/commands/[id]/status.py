"""
Vercel Function: /api/admin/commands/[id]/status
Update command status (for Hermes runner).
"""
from http.server import BaseHTTPRequestHandler
import json
import os
import time
from typing import Optional


def authenticate(auth_header: str) -> bool:
    """Verify Bearer token."""
    token = os.environ.get("HQ_COMMAND_TOKEN", "")
    if not token:
        return False
    if not auth_header.startswith("Bearer "):
        return False
    return auth_header[7:] == token


def get_kv():
    """Get KV connection details."""
    url = os.environ.get("UPSTASH_REDIS_REST_KV_REST_API_URL", "") or os.environ.get("KV_REST_API_URL", "")
    token = os.environ.get("UPSTASH_REDIS_REST_KV_REST_API_TOKEN", "") or os.environ.get("KV_REST_API_TOKEN", "")
    if not url or not token:
        return None, None
    return url, token


def kv_get(key: str) -> Optional[dict]:
    """Fetch value from KV."""
    kv_url, kv_token = get_kv()
    if not kv_url:
        return None

    import urllib.request

    try:
        req = urllib.request.Request(
            f"{kv_url}/get/{key}",
            headers={"Authorization": f"Bearer {kv_token}"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=3) as response:
            data = json.loads(response.read().decode("utf-8"))
            return data.get("result")
    except Exception:
        return None


def kv_set(key: str, value: dict, ex: Optional[int] = None) -> bool:
    """Set value in KV."""
    kv_url, kv_token = get_kv()
    if not kv_url:
        return False

    import urllib.request

    try:
        url = f"{kv_url}/set/{key}"
        if ex:
            url += f"?ex={ex}"

        req = urllib.request.Request(
            url,
            data=json.dumps(value).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {kv_token}",
                "Content-Type": "application/json",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=5) as response:
            response.read()
        return True
    except Exception:
        return False


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.end_headers()

    def do_POST(self):
        """Update command status."""
        auth_header = self.headers.get("Authorization", "")
        if not authenticate(auth_header):
            self.send_response(401)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Unauthorized"}).encode())
            return

        kv_url, _ = get_kv()
        if not kv_url:
            self.send_response(503)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "KV storage not configured"}).encode())
            return

        # Extract command ID from path
        path_parts = self.path.split("/")
        if len(path_parts) < 5:
            self.send_response(400)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid path"}).encode())
            return

        cmd_id = path_parts[4]

        # Parse body
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length).decode("utf-8")

        try:
            data = json.loads(body)
        except json.JSONDecodeError:
            self.send_response(400)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid JSON"}).encode())
            return

        status = data.get("status")
        if status not in ["running", "completed", "failed", "cancelled"]:
            self.send_response(400)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid status"}).encode())
            return

        # Load command
        cmd = kv_get(f"commands:{cmd_id}")
        if not cmd:
            self.send_response(404)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Command not found"}).encode())
            return

        # Update status
        cmd["status"] = status
        cmd["updated_at"] = time.time()
        if "result" in data:
            cmd["result"] = data["result"]

        if not kv_set(f"commands:{cmd_id}", cmd, ex=86400):
            self.send_response(500)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Failed to update command"}).encode())
            return

        self.send_response(200)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps({"command": cmd}).encode())
