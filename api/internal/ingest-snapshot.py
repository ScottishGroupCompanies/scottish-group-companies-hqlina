"""Authenticated snapshot ingestion boundary.

POST /api/internal/ingest-snapshot
Authentication is HMAC-SHA256 over ``timestamp.nonce.body``. The body is
validated against the public contract before it can reach storage.
"""
from http.server import BaseHTTPRequestHandler
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
import time

from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from _snapshot_contract import MAX_SNAPSHOT_BYTES, validate_json_bytes
from _snapshot_storage import claim_nonce, write_snapshot

WINDOW_SECONDS = 300
USED_NONCES = "snapshot:nonce:"


def _response(handler, status: int, body: dict):
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.end_headers()
    handler.wfile.write(json.dumps(body, separators=(",", ":")).encode())


def _secret():
    return os.environ.get("SGC_HQ_INGEST_SECRET", "") or os.environ.get("HERMES_INGEST_TOKEN", "")


def _valid_signature(secret: str, timestamp: str, nonce: str, body: bytes, signature: str) -> bool:
    message = f"{timestamp}.{nonce}.".encode() + body
    expected = hmac.new(secret.encode(), message, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, signature.lower())


def _timestamp_ok(value: str) -> bool:
    try:
        stamp = datetime.fromtimestamp(int(value), tz=timezone.utc)
        return abs((datetime.now(timezone.utc) - stamp).total_seconds()) <= WINDOW_SECONDS
    except (TypeError, ValueError, OverflowError):
        return False


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        secret = _secret()
        if not secret:
            _response(self, 503, {"error": "ingestion unavailable"})
            return
        try:
            length = int(self.headers.get("Content-Length", "-1"))
        except ValueError:
            length = -1
        if length < 0 or length > MAX_SNAPSHOT_BYTES:
            _response(self, 413, {"error": "payload rejected"})
            return
        timestamp = self.headers.get("X-SGC-Timestamp", "")
        nonce = self.headers.get("X-SGC-Nonce", "")
        signature = self.headers.get("X-SGC-Signature", "")
        if not timestamp or not nonce or not signature or not _timestamp_ok(timestamp):
            _response(self, 401, {"error": "authentication rejected"})
            return
        body = self.rfile.read(length)
        if not _valid_signature(secret, timestamp, nonce, body, signature):
            _response(self, 401, {"error": "authentication rejected"})
            return
        if not claim_nonce(nonce):
            _response(self, 409, {"error": "replay rejected"})
            return
        value, errors = validate_json_bytes(body)
        if errors or value is None:
            _response(self, 400, {"error": "snapshot rejected", "reason": "schema or sanitization validation failed"})
            return
        meta = {"ingestedAt": datetime.now(timezone.utc).isoformat(), "schemaVersion": value["schemaVersion"], "payloadBytes": len(body)}
        if not write_snapshot(value, meta):
            _response(self, 503, {"error": "storage unavailable"})
            return
        _response(self, 201, {"status": "stored", "schemaVersion": value["schemaVersion"], "payloadBytes": len(body)})

    def do_GET(self):
        _response(self, 405, {"error": "method not allowed"})

    def do_OPTIONS(self):
        _response(self, 405, {"error": "method not allowed"})
