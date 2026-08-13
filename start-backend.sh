#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PYTHON="${SGC_HQ_PYTHON:-$HOME/.hermes/hermes-agent/venv/bin/python3}"

if [[ ! -x "$PYTHON" ]]; then
  echo "Declared Hermes Python runtime is unavailable: $PYTHON" >&2
  exit 1
fi

exec "$PYTHON" -m uvicorn main:app \
  --host 127.0.0.1 \
  --port "${SGC_HQ_PORT:-8765}" \
  --app-dir "$ROOT/backend"
