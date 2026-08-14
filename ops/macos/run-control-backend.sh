#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
CONFIG_FILE="${SGC_HQ_CONFIG_FILE:-$HOME/.config/sgc-hq/control-backend.env}"

if [[ ! -f "$CONFIG_FILE" || -L "$CONFIG_FILE" ]]; then
  echo "Protected control-backend environment file is unavailable" >&2
  exit 1
fi

CONFIG_OWNER="$(stat -f '%u' "$CONFIG_FILE")"
CONFIG_MODE="$(stat -f '%Lp' "$CONFIG_FILE")"
if [[ "$CONFIG_OWNER" != "$(id -u)" || ( "$CONFIG_MODE" != "600" && "$CONFIG_MODE" != "400" ) ]]; then
  echo "Control-backend environment file must be owned by this user with mode 600 or 400" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$CONFIG_FILE"
set +a

if [[ "${SGC_HQ_ENV:-}" != "production" ]]; then
  echo "The supervised control backend requires SGC_HQ_ENV=production" >&2
  exit 1
fi

exec "$REPO_ROOT/start-backend.sh"
