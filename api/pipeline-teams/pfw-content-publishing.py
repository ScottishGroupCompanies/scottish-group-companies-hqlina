"""
Vercel Function: /api/pipeline-teams/pfw-content-publishing
Returns PFW Content Team configuration and worker status.
"""
from http.server import BaseHTTPRequestHandler
import json
import sys
from pathlib import Path
from datetime import datetime, timedelta

api_dir = Path(__file__).parent.parent
sys.path.insert(0, str(api_dir))

from _pfwks_config import PFW_CONFIG

def _compute_next_run(schedule_cron):
    """Stub: Returns approximate next run. Real scheduling requires cron parser."""
    # Static approximation for demo
    return (datetime.utcnow() + timedelta(hours=2)).strftime("%Y-%m-%d %H:%M UTC")

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        # Build workers with computed status
        workers = []
        for w in PFW_CONFIG["workers"]:
            # Find matching cron
            cron = next((c for c in PFW_CONFIG["crons"] if c["id"] == w.get("cron_id")), None)
            
            worker_data = {
                "id": w["id"],
                "display_name": w["display_name"],
                "role_type": w["role_type"],
                "responsibility": w["responsibility"],
                "model": w["model"],
                "station": w["station"],
                "icon": w["icon"],
                "color": w["color"],
                "status": w.get("status_override", "scheduled"),
                "next_run": _compute_next_run(cron["schedule"]) if cron else "N/A",
                "schedule": cron["schedule"] if cron else None,
                "cron_enabled": cron["enabled"] if cron else False
            }
            workers.append(worker_data)
        
        # Team-level response matching original backend format
        response = {
            "team_id": PFW_CONFIG["team_id"],
            "parent_agent_id": PFW_CONFIG["parent_agent_id"],
            "team_name": PFW_CONFIG["team_name"],
            "pipeline_name": PFW_CONFIG["pipeline_name"],
            "company": PFW_CONFIG["company"],
            "site_url": PFW_CONFIG["site_url"],
            "model_text": PFW_CONFIG["model_text"],
            "model_image": PFW_CONFIG["model_image"],
            "workers": workers,
            "total_workers": len(workers),
            "scheduled": len([w for w in workers if w["status"] == "scheduled"]),
            "blocked": len([w for w in workers if w["status"] == "blocked"]),
            "idle": len([w for w in workers if w["status"] == "idle"]),
            "data_source": "static-configuration",
            "note": "Static snapshot from cron jobs.json. Live activity requires cloud storage."
        }
        
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
