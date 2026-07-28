"""
Vercel Function: /api/pfwks/blog/today
Returns today's blog status (static snapshot).
"""
from http.server import BaseHTTPRequestHandler
import json
import sys
from pathlib import Path
from datetime import datetime

api_dir = Path(__file__).parent.parent.parent
sys.path.insert(0, str(api_dir))

from _pfwks_config import PFW_CONFIG

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        # Static snapshot — real data requires cloud storage
        response = {
            "date": datetime.utcnow().strftime("%Y-%m-%d"),
            "workflow": "Picture Framing Workshop — Daily Blog",
            "status": "scheduled",
            "next_run": "12:00 MT",
            "model_text": PFW_CONFIG["model_text"],
            "model_image": PFW_CONFIG["model_image"],
            "note": "Static configuration. Live run data requires cloud storage integration."
        }
        
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
