"""
Vercel Function: /api/pfwks/blog/monthly-projection
Returns monthly cost projection (static estimate).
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
        
        # Static cost estimates based on configuration
        # Real costs require OpenRouter/Higgsfield ledger integration
        response = {
            "month": datetime.utcnow().strftime("%Y-%m"),
            "workflow": "Picture Framing Workshop — Daily Blog",
            "model_text": PFW_CONFIG["model_text"],
            "model_image": PFW_CONFIG["model_image"],
            "estimated_runs_per_month": 30,
            "estimated_text_cost_per_run": "Unavailable",
            "estimated_image_cost_per_run": "Unavailable",
            "estimated_monthly_text_cost": "Unavailable",
            "estimated_monthly_image_cost": "Unavailable",
            "estimated_total_monthly_cost": "Unavailable",
            "note": "Cost data requires OpenRouter ledger + Higgsfield API integration. Currently showing configuration only.",
            "data_source": "static-configuration"
        }
        
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
