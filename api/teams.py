"""
Vercel Function: /api/teams
Returns pipeline teams including PFW.
"""
from http.server import BaseHTTPRequestHandler
import json

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        teams = {
            "teams": [
                {
                    "id": "pfw-content-publishing",
                    "display_name": "PFW Content & Publishing Team",
                    "status": "operational",
                    "workers": [
                        {"id": "pfw-blog-writer", "display_name": "SEO Blog Writer", "status": "idle", "model": "OpenRouter · Qwen3-32B"},
                        {"id": "pfw-hero-image", "display_name": "Hero Image Generator", "status": "idle", "model": "Higgsfield · Nano Banana Pro"},
                        {"id": "pfw-facebook-poster", "display_name": "Facebook Poster", "status": "idle", "model": "OpenRouter · Qwen3-32B"},
                        {"id": "pfw-instagram-poster", "display_name": "Instagram Poster", "status": "idle", "model": "OpenRouter · Qwen3-32B"},
                        {"id": "pfw-pinterest-poster", "display_name": "Pinterest Poster", "status": "idle", "model": "OpenRouter · Qwen3-32B"},
                        {"id": "pfw-video-producer", "display_name": "Video Producer", "status": "idle", "model": "OpenRouter · Qwen3-32B"}
                    ]
                }
            ]
        }
        
        self.wfile.write(json.dumps(teams, indent=2).encode())
        return
