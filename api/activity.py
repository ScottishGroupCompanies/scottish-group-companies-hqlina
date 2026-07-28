"""
Vercel Function: /api/activity
Returns recent activity (empty for now).
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        response = {"events": []}
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
