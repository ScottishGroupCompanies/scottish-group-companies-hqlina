"""
Vercel Function: /api/admin/commands
Command queue for HQ → Hermes runner communication.

GET  /api/admin/commands          — List all commands
POST /api/admin/commands          — Queue new command
POST /api/admin/commands/claim    — Claim next queued command (runner)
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


def kv_list_commands() -> list:
    """List all commands from KV."""
    # KV scan pattern: commands:*
    # For now, we'll use a simple list stored at commands:index
    index_data = kv_get("commands:index")
    if not index_data:
        return []

    index = index_data.get("ids", []) if isinstance(index_data, dict) else []
    commands = []
    for cmd_id in index:
        cmd = kv_get(f"commands:{cmd_id}")
        if cmd:
            commands.append(cmd)

    return commands


def kv_add_command(cmd: dict) -> bool:
    """Add command to KV and index."""
    cmd_id = cmd["id"]

    # Store command
    if not kv_set(f"commands:{cmd_id}", cmd, ex=86400):  # 24h TTL
        return False

    # Update index
    index_data = kv_get("commands:index")
    index = index_data if isinstance(index_data, list) else []
    if cmd_id not in index:
        index.append(cmd_id)
        # Store as dict wrapper for KV
        kv_set("commands:index", {"ids": index}, ex=86400)

    return True


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type")
        self.end_headers()

    def do_GET(self):
        """List all commands."""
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

        commands = kv_list_commands()

        self.send_response(200)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps({"commands": commands}).encode())

    def do_POST(self):
        """Queue new command."""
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

        # Validate required fields
        workflow_id = data.get("workflow_id")
        if not workflow_id:
            self.send_response(400)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Missing workflow_id"}).encode())
            return

        # Create command
        cmd_id = f"{workflow_id}-{int(time.time() * 1000)}"
        cmd = {
            "id": cmd_id,
            "workflow_id": workflow_id,
            "status": "queued",
            "queued_at": time.time(),
            "parameters": data.get("parameters", {}),
        }

        if not kv_add_command(cmd):
            self.send_response(500)
            self.send_header("Content-type", "application/json")
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Failed to queue command"}).encode())
            return

        self.send_response(201)
        self.send_header("Content-type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(json.dumps({"command": cmd}).encode())
