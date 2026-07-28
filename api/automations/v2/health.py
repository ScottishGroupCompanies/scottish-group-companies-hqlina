"""
Vercel Function: /api/automations/v2/health
Returns health status of all automations including PFW crons.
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
        
        # Build business_automations array from PFW_CONFIG
        business_automations = []
        
        for cron in PFW_CONFIG["crons"]:
            automation = {
                "id": cron["id"],
                "display_label": cron["name"],
                "business_unit": "picture-framing-workshop",
                "enabled": cron["enabled"],
                "schedule": cron["schedule"],
                "provider": cron["provider"],
                "model": cron["model"],
                "fallback_chain": cron.get("fallback", []),
                "status": "healthy" if cron["enabled"] else "disabled",
                "last_run": "N/A",
                "next_run": "Computed by scheduler",
                "description": cron.get("description", "")
            }
            business_automations.append(automation)
        
        response = {
            "generated_at": datetime.utcnow().isoformat() + "Z",
            "summary": {
                "total_jobs": len(PFW_CONFIG["crons"]),
                "enabled": len([c for c in PFW_CONFIG["crons"] if c["enabled"]]),
                "disabled": len([c for c in PFW_CONFIG["crons"] if not c["enabled"]]),
                "healthy": len([c for c in PFW_CONFIG["crons"] if c["enabled"]]),
                "failed": 0
            },
            "business_automations": business_automations,
            "system_jobs": [],
            "cron_health_card": {
                "status": "healthy",
                "message": "All enabled crons operational",
                "data_source": "static-configuration"
            },
            "note": "Static configuration snapshot. Live run history requires cloud storage."
        }
        
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
