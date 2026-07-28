"""
Vercel Function: /api/health
Health check endpoint.
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        response = {
            "status": "ok",
            "service": "SGC HQ API",
            "version": "2.1.0-vercel",
            "environment": "production",
            "storage": "static-snapshot"
        }
        
        self.wfile.write(json.dumps(response).encode())
        return
