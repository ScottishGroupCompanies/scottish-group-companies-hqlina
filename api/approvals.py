"""
Vercel Function: /api/approvals
Returns pending approvals (empty for now).
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        response = {"approvals": []}
        self.wfile.write(json.dumps(response, indent=2).encode())
        return
