"""
Vercel Function: /api/pfwks/blog/summary
Returns PFW blog automation summary (static snapshot).
"""
from http.server import BaseHTTPRequestHandler
import json

# Inline config to avoid import issues in Vercel serverless
PFW_CONFIG = {
    "model_text": "OpenRouter · Qwen3-32B",
    "model_image": "Higgsfield · Nano Banana Pro",
    "site_url": "https://pictureframingworkshop.com",
    "crons": [
        {"enabled": True}, {"enabled": True}, {"enabled": True}, 
        {"enabled": True}, {"enabled": True}
    ]
}

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        
        # Static configuration-based summary
        summary = {
            "workflow_name": "Picture Framing Workshop — Daily Blog",
            "status": "healthy",
            "enabled_crons": len([c for c in PFW_CONFIG["crons"] if c["enabled"]]),
            "total_crons": len(PFW_CONFIG["crons"]),
            "model_text": PFW_CONFIG["model_text"],
            "model_image": PFW_CONFIG["model_image"],
            "site_url": PFW_CONFIG["site_url"],
            "note": "Static configuration snapshot. Live metrics require cloud storage.",
            "data_source": "static-inline"
        }
        
        self.wfile.write(json.dumps(summary, indent=2).encode())
        return
