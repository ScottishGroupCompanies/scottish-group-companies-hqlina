#!/usr/bin/env bash
set -euo pipefail

HERMES_BIN="${SGC_HQ_HERMES_BIN:-$HOME/.hermes/hermes-agent/venv/bin/hermes}"
if [[ ! -x "$HERMES_BIN" ]]; then
  echo "Hermes executable is unavailable" >&2
  exit 1
fi

case "${1:-}" in
  install)
    exec "$HERMES_BIN" gateway install --no-start-now --start-on-login
    ;;
  start|stop|restart|status)
    exec "$HERMES_BIN" gateway "$1"
    ;;
  *)
    echo "Usage: $0 {install|start|stop|restart|status}" >&2
    exit 64
    ;;
esac
