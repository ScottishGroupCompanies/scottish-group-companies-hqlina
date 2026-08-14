"""Small Upstash REST storage adapter for latest + previous snapshots."""
from __future__ import annotations

import json
import os
from urllib.parse import quote
from urllib.request import Request, urlopen


def _config(read_only: bool = False):
    url = os.environ.get("UPSTASH_REDIS_REST_KV_REST_API_URL", "") or os.environ.get("KV_REST_API_URL", "")
    names = ("UPSTASH_REDIS_REST_KV_REST_API_READ_ONLY_TOKEN", "KV_REST_API_READ_ONLY_TOKEN") if read_only else ("UPSTASH_REDIS_REST_KV_REST_API_TOKEN", "KV_REST_API_TOKEN")
    token = next((os.environ.get(name, "") for name in names if os.environ.get(name, "")), "")
    return url.rstrip("/"), token


def _request(method: str, path: str, body: bytes | None = None, *, read_only: bool = False):
    url, token = _config(read_only=read_only)
    if not url or not token:
        return None
    req = Request(f"{url}/{path}", data=body, method=method, headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    with urlopen(req, timeout=4) as response:
        return json.loads(response.read().decode("utf-8"))


def read_latest() -> dict | None:
    try:
        response = _request("GET", "get/snapshot:latest", read_only=True)
        result = response.get("result") if response else None
        return json.loads(result) if isinstance(result, str) else result
    except Exception:
        return None


def claim_nonce(nonce: str) -> bool:
    """Atomically claim a nonce for replay protection when KV is available."""
    if not nonce or len(nonce) > 160:
        return False
    try:
        encoded = quote(nonce, safe="")
        response = _request("POST", f"set/snapshot:nonce:{encoded}/1/NX/EX/600", b"")
        return bool(response and str(response.get("result", "")).upper() in {"OK", "1"})
    except Exception:
        return False


def write_snapshot(snapshot: dict, ingestion_meta: dict) -> bool:
    payload = json.dumps(snapshot, separators=(",", ":")).encode()
    meta = json.dumps(ingestion_meta, separators=(",", ":")).encode()
    try:
        previous = read_latest()
        if previous:
            _request("POST", "set/snapshot:previous", json.dumps(previous, separators=(",", ":")).encode())
        _request("POST", "set/snapshot:latest", payload)
        _request("POST", "set/snapshot:latest:meta", meta)
        return True
    except Exception:
        return False


def read_previous() -> dict | None:
    try:
        response = _request("GET", "get/snapshot:previous", read_only=True)
        result = response.get("result") if response else None
        return json.loads(result) if isinstance(result, str) else result
    except Exception:
        return None


def storage_configured(read_only: bool = False) -> bool:
    url, token = _config(read_only=read_only)
    return bool(url and token)
