#!/usr/bin/env bash
# ~/workspace/scottish-group-companies-hq/start.sh
# Levanta HQ backend + frontend en background

set -e
ROOT="$HOME/workspace/scottish-group-companies-hq"
LOG_DIR="$ROOT/.runtime"
mkdir -p "$LOG_DIR"

# Kill previous instances
lsof -ti TCP:8765 | xargs kill -9 2>/dev/null || true
lsof -ti TCP:5173 | xargs kill -9 2>/dev/null || true
sleep 1

echo "▶ Starting backend (port 8765)..."
nohup "$HOME/.hermes/hermes-agent/venv/bin/python3" \
  -m uvicorn main:app \
  --host 127.0.0.1 --port 8765 --log-level warning \
  --app-dir "$ROOT/backend" \
  > "$LOG_DIR/backend.log" 2>&1 &
BACKEND_PID=$!
echo "  backend PID $BACKEND_PID"

echo "▶ Starting frontend (port 5173)..."
( cd "$ROOT/frontend" \
  && PATH="$HOME/.local/bin:$PATH" nohup npm run dev -- --host 127.0.0.1 --port 5173 \
     > "$LOG_DIR/frontend.log" 2>&1 & )
FRONTEND_PID=$!
echo "  frontend PID $FRONTEND_PID"

# Wait for readiness
for i in {1..15}; do
  BE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 1 http://127.0.0.1:8765/api/office || echo 000)
  FE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 1 http://127.0.0.1:5173/ || echo 000)
  if [ "$BE" = "200" ] && [ "$FE" = "200" ]; then
    echo ""
    echo "✅ Both servers up"
    echo "   App:  http://127.0.0.1:5173"
    echo "   API:  http://127.0.0.1:8765"
    exit 0
  fi
  sleep 1
done

echo ""
echo "❌ Servers did not respond in time. Check $LOG_DIR/{backend,frontend}.log"
exit 1