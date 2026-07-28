"""
Vercel Function: /api/hq/counters
Returns HQ counters for agent stats.
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        counters = {
            "total_primary_agents": 1,
            "active_primary_agents": 0,
            "nested_team_workers": 6,
            "working": 0,
            "waiting_approval": 0,
            "blocked": 0
        }
        
        self.wfile.write(json.dumps(counters, indent=2).encode())
        return
