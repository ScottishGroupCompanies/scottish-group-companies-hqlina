"""
Vercel Function: /api/pfwks/blog/summary
Returns PFW blog automation summary (static snapshot).
"""
from http.server import BaseHTTPRequestHandler
import json
import sys
from pathlib import Path

# Add api directory to path for imports
api_dir = Path(__file__).parent.parent
sys.path.insert(0, str(api_dir))

from _pfwks_config import PFW_CONFIG

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        # Static configuration-based summary
        summary = {
            "workflow_name": "Picture Framing Workshop — Daily Blog",
            "status": "healthy",
            "enabled_crons": len([c for c in PFW_CONFIG["crons"] if c["enabled"]]),
            "total_crons": len(PFW_CONFIG["crons"]),
            "model_text": PFW_CONFIG["model_text"],
            "model_image": PFW_CONFIG["model_image"],
            "site_url": PFW_CONFIG["site_url"],
            "note": "Static configuration snapshot. Live metrics require cloud storage."
        }
        
        self.wfile.write(json.dumps(summary, indent=2).encode())
        return
