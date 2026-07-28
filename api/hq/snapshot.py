"""
Vercel Function: /api/hq/snapshot
Returns minimal HQ snapshot for overview.
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        snapshot = {
            "summary": {
                "primary_agents": 1,
                "active_primary_agents": 0,
                "pipeline_workers": 6,
                "working": 0,
                "needsApproval": 0,
                "blocked": 0,
                "failed": 0,
                "completedToday": 0
            },
            "agents": [
                {
                    "profile_id": "pfw-content-team",
                    "display_name": "PFW Content & Publishing",
                    "current_status": "IDLE",
                    "color": "#ec4899",
                    "_is_primary": True
                }
            ],
            "tasks": [],
            "cron_jobs": [
                {"id": "pfwks-daily-blog", "name": "PFW Daily Blog", "enabled": True, "schedule": "0 9 * * *"},
                {"id": "pfwks-blog-retry", "name": "PFW Blog Retry", "enabled": True, "schedule": "0 21 * * *"},
                {"id": "pfwks-social-morning", "name": "PFW Social Morning", "enabled": True, "schedule": "0 8 * * *"},
                {"id": "pfwks-social-afternoon", "name": "PFW Social Afternoon", "enabled": True, "schedule": "0 14 * * *"},
                {"id": "pfwks-video-weekly", "name": "PFW Video Weekly", "enabled": True, "schedule": "0 10 * * 2,5"}
            ],
            "outputs": {},
            "snapshot_mdt": "2026-07-28T10:00:00-06:00"
        }
        
        self.wfile.write(json.dumps(snapshot, indent=2).encode())
        return
