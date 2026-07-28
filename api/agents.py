"""
Vercel Function: /api/agents
Returns list of all SGC agents including PFW.
"""
from http.server import BaseHTTPRequestHandler
import json
import sys
from pathlib import Path

api_dir = Path(__file__).parent
sys.path.insert(0, str(api_dir))

from _pfwks_config import PFW_CONFIG

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        # Build agents from PFW_CONFIG as array
        agents_list = []
        
        for worker in PFW_CONFIG["workers"]:
            agents_list.append({
                "profile_id": worker["id"],
                "display_name": worker["display_name"],
                "role": worker["display_name"],
                "brand": "Picture Framing Workshop",
                "division": None,
                "color": worker["color"],
                "current_status": worker.get("status_override", "IDLE").upper(),
                "current_task_title": worker["responsibility"],
                "provider": "openrouter" if "OpenRouter" in worker["model"] else "higgsfield",
                "model": worker["model"],
                "_is_primary": False
            })
        
        response = {
            "agents": agents_list,
            "total": len(agents_list),
            "data_source": "static-configuration"
        }
        
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
