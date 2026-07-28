"""
Vercel Function: /api/hq/snapshot
Returns HQ snapshot from KV storage or static fallback.
"""
from http.server import BaseHTTPRequestHandler
import json
import os
import sys
from pathlib import Path

# Import static config as fallback
api_dir = Path(__file__).parent.parent
sys.path.insert(0, str(api_dir))
from _pfwks_config import PFW_CONFIG

def get_from_kv():
    """Fetch latest snapshot from Vercel KV."""
    kv_url = os.environ.get('UPSTASH_REDIS_REST_KV_REST_API_URL', '') or os.environ.get('KV_REST_API_URL', '')
    kv_token = os.environ.get('UPSTASH_REDIS_REST_KV_REST_API_READ_ONLY_TOKEN', '') or os.environ.get('UPSTASH_REDIS_REST_KV_REST_API_TOKEN', '') or os.environ.get('KV_REST_API_TOKEN', '')
    
    if not kv_url or not kv_token:
        return None
    
    import urllib.request
    
    key = "snapshot:latest"
    kv_get_url = f"{kv_url}/get/{key}"
    req = urllib.request.Request(
        kv_get_url,
        headers={'Authorization': f'Bearer {kv_token}'},
        method='GET'
    )
    
    try:
        with urllib.request.urlopen(req, timeout=3) as response:
            data = json.loads(response.read().decode('utf-8'))
            # KV returns {"result": <value>} or null
            result = data.get('result') if data else None
            # If result is a string, parse it as JSON
            if result and isinstance(result, str):
                result = json.loads(result)
            return result
    except:
        return None

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        try:
            # Try KV first
            live_snapshot = get_from_kv()
            
            if live_snapshot:
                # Use live data from KV
                # Map agents to frontend format (profile_id, current_status, etc.)
                agents = []
                for agent in live_snapshot.get("agents", []):
                    agents.append({
                        "profile_id": agent.get("id"),
                        "display_name": agent.get("name"),
                        "current_status": agent.get("status", "IDLE").upper(),
                        "team": agent.get("team"),
                        "schedule": agent.get("schedule"),
                        "_is_primary": True,  # All automation agents are primary
                        "color": "#ec4899" if "pfw" in agent.get("id", "") else "#8b5cf6"
                    })
                
                response = {
                    "summary": live_snapshot.get("summary", {}),
                    "agents": agents,
                    "tasks": live_snapshot.get("tasks", []),
                    "cron_jobs": live_snapshot.get("cron_jobs", []),
                    "outputs": live_snapshot.get("outputs", {}),
                    "recent_ledger": live_snapshot.get("recent_ledger", []),
                    "data_source": "live-kv",
                    "as_of": live_snapshot.get("timestamp"),
                    "timezone": live_snapshot.get("timezone", "America/Denver")
                }
            else:
                # Fallback to static config
                cron_jobs = []
                for cron in PFW_CONFIG.get("cron_jobs", []):
                    cron_jobs.append({
                        "id": cron["id"],
                        "name": cron["name"],
                        "schedule": cron["schedule"],
                        "enabled": cron.get("enabled", True),
                        "next_run": None,
                        "model": cron.get("model", "N/A")
                    })
                
                response = {
                    "summary": {
                        "primary_agents": 1,
                        "active_primary_agents": 0,
                        "pipeline_workers": len(PFW_CONFIG["workers"]),
                        "working": 0,
                        "needsApproval": 0,
                        "blocked": 0,
                        "failed": 0,
                        "completedToday": 0
                    },
                    "agents": [{
                        "profile_id": "pfw-content-team",
                        "display_name": "PFW Content & Publishing",
                        "current_status": "IDLE",
                        "color": "#ec4899",
                        "_is_primary": True
                    }],
                    "tasks": [],
                    "cron_jobs": cron_jobs,
                    "outputs": {},
                    "data_source": "static-fallback",
                    "as_of": None,
                    "timezone": "America/Denver"
                }
            
            self.send_response(200)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(json.dumps(response, indent=2).encode())
            
        except Exception as e:
            # Error handling - return error response
            self.send_response(500)
            self.send_header('Content-type', 'application/json')
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            error_response = {
                "error": "Internal server error",
                "detail": str(e),
                "data_source": "error"
            }
            self.wfile.write(json.dumps(error_response).encode())
        return
