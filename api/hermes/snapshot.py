"""
Vercel Function: /api/hermes/snapshot
Ingests sanitized workflow snapshots from Hermes.

POST body:
{
  "workflow_id": "pfwks-daily-blog-20260728-080015",
  "timestamp": "2026-07-28T08:15:42-06:00",
  "timezone": "America/Denver",
  "agents": [...],
  "cron_jobs": [...],
  "tasks": {...},
  "openrouter": {...},
  "higgsfield": {...},
  "published_content": {...},
  "deployment": {...}
}

Authentication: Bearer token via HERMES_INGEST_TOKEN env var.
Storage: Vercel KV (redis-based key-value).
"""
from http.server import BaseHTTPRequestHandler
import json
import os
from datetime import datetime

class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        # Authentication
        auth_header = self.headers.get('Authorization', '')
        expected_token = os.environ.get('HERMES_INGEST_TOKEN', '')
        
        if not expected_token:
            self.send_response(503)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({
                "error": "Ingestion not configured",
                "detail": "HERMES_INGEST_TOKEN environment variable not set"
            }).encode())
            return
        
        if not auth_header.startswith('Bearer '):
            self.send_response(401)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Missing Bearer token"}).encode())
            return
        
        token = auth_header[7:]  # Remove 'Bearer '
        if token != expected_token:
            self.send_response(403)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid token"}).encode())
            return
        
        # Parse body
        content_length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(content_length).decode('utf-8')
        
        try:
            snapshot = json.loads(body)
        except json.JSONDecodeError:
            self.send_response(400)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"error": "Invalid JSON"}).encode())
            return
        
        # Validate required fields
        required = ['workflow_id', 'timestamp', 'timezone']
        missing = [f for f in required if f not in snapshot]
        if missing:
            self.send_response(400)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({
                "error": "Missing required fields",
                "missing": missing
            }).encode())
            return
        
        # Store in Vercel KV
        kv_url = os.environ.get('UPSTASH_REDIS_REST_KV_REST_API_URL', '') or os.environ.get('KV_REST_API_URL', '')
        kv_token = os.environ.get('UPSTASH_REDIS_REST_KV_REST_API_TOKEN', '') or os.environ.get('KV_REST_API_TOKEN', '')
        
        if not kv_url or not kv_token:
            # KV not configured — return success but warn
            self.send_response(202)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({
                "status": "accepted",
                "warning": "KV storage not configured, snapshot not persisted",
                "workflow_id": snapshot['workflow_id'],
                "timestamp": snapshot['timestamp']
            }).encode())
            return
        
        # Store snapshot with timestamp key
        import urllib.request
        
        key = f"snapshot:latest"
        history_key = f"snapshot:{snapshot['workflow_id']}"
        
        # Store latest snapshot
        kv_set_url = f"{kv_url}/set/{key}"
        req = urllib.request.Request(
            kv_set_url,
            data=json.dumps(snapshot).encode('utf-8'),
            headers={
                'Authorization': f'Bearer {kv_token}',
                'Content-Type': 'application/json'
            },
            method='POST'
        )
        
        try:
            with urllib.request.urlopen(req, timeout=5) as response:
                kv_response = response.read()
        except Exception as e:
            self.send_response(500)
            self.send_header('Content-type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({
                "error": "KV storage failed",
                "detail": str(e)
            }).encode())
            return
        
        # Store historical snapshot (for audit trail)
        kv_hist_url = f"{kv_url}/set/{history_key}?ex=2592000"  # 30 days TTL
        req_hist = urllib.request.Request(
            kv_hist_url,
            data=json.dumps(snapshot).encode('utf-8'),
            headers={
                'Authorization': f'Bearer {kv_token}',
                'Content-Type': 'application/json'
            },
            method='POST'
        )
        
        try:
            with urllib.request.urlopen(req_hist, timeout=5) as response:
                pass
        except:
            pass  # Historical storage is optional
        
        # Success
        self.send_response(201)
        self.send_header('Content-type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps({
            "status": "stored",
            "workflow_id": snapshot['workflow_id'],
            "timestamp": snapshot['timestamp'],
            "keys_written": ["snapshot:latest", history_key]
        }).encode())
        return
    
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type')
        self.end_headers()
        return
