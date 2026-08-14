# Phase HQ-LIVE-CONTROL — Implementation Guide

> **Retired architecture.** This document records the former `HQ_COMMAND_TOKEN` and Vercel Redis command-queue design. Those endpoints and the browser token prompt were removed in Phase 9B. The supported control path is Supabase Auth → server authorization/`control_policy` → Hermes Kanban → runtime telemetry → canonical `OperationsProvider`. The remaining document is historical and must not be used as current operating instructions.

## Overview

This phase converts Scottish Group HQ into a live control center with:
- Dynamic usage tracking from OpenRouter ledger
- Real-time agent status from Hermes snapshots
- Operational agent control (Run Now, Test, Retry, Pause/Resume)
- Safe command queue for remote workflow execution

## ⚠️ REQUIRED MANUAL STEP — Upstash Redis Setup

The HQ requires **Upstash Redis** (Vercel KV) for:
- Live snapshot storage
- Command queue
- Real-time status updates

### Setup Instructions

1. **Go to Vercel Dashboard**
   - Navigate to: https://vercel.com/scottish-group-companies/scottish-group-companies-hq
   - Click **Storage** tab
   - Click **Create Database**

2. **Select Upstash Redis (KV)**
   - Choose **KV Database** (Redis-compatible)
   - Name: `sgc-hq-live`
   - Region: Choose closest to your deployment region
   - Plan: **Free** (sufficient for this use case)

3. **Connect to Project**
   - Vercel automatically creates environment variables:
     - `KV_REST_API_URL`
     - `KV_REST_API_TOKEN`
     - `KV_REST_API_READ_ONLY_TOKEN` (optional)

4. **Add Authentication Tokens**
   - In **Settings → Environment Variables**, add:
     ```
     HERMES_INGEST_TOKEN=<generate-secure-token>
     HQ_COMMAND_TOKEN=<generate-secure-token>
     ```
   - Generate secure tokens:
     ```bash
     openssl rand -hex 32  # For HERMES_INGEST_TOKEN
     openssl rand -hex 32  # For HQ_COMMAND_TOKEN
     ```

5. **Redeploy**
   - After adding environment variables, trigger a new deployment
   - Verify variables are available in deployment logs

### Expected Environment Variables

After setup, your Vercel project should have:

| Variable | Source | Purpose |
|----------|--------|---------|
| `KV_REST_API_URL` | Auto (Upstash) | Redis REST endpoint |
| `KV_REST_API_TOKEN` | Auto (Upstash) | Redis auth token |
| `HERMES_INGEST_TOKEN` | Manual | Snapshot ingestion auth |
| `HQ_COMMAND_TOKEN` | Manual | Command queue auth |

## Local Setup

### 1. Configure Local Hermes

Add tokens to your shell environment:

```bash
# Add to ~/.zshrc or ~/.bashrc
export HERMES_INGEST_TOKEN="<same-token-from-vercel>"
export HQ_COMMAND_TOKEN="<same-token-from-vercel>"
```

### 2. Test Snapshot Sender

```bash
python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py
```

Expected output:
```
[14:23:45] SGC HQ Snapshot Sender
[14:23:45] Target: https://scottish-group-companies-hq.vercel.app/api/hermes/snapshot
[14:23:45] Building snapshot...
[14:23:46] Sending to https://...
[14:23:47] ✅ Sent successfully: stored
```

### 3. Verify HQ Dashboard

1. Open: https://scottish-group-companies-hq.vercel.app
2. Navigate to **Agent Control** in sidebar
3. Check connection status banner:
   - ✅ Green = "Connected — Live Data"
   - ⚠️  Yellow = "Static Data — Hermes Offline"

### 4. Schedule Automatic Snapshots (Optional)

Add a cron job to send snapshots every 2 minutes:

```bash
crontab -e
```

Add:
```
*/2 * * * * cd ~ && /usr/bin/python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py >> ~/.hermes/logs/hq-snapshot.log 2>&1
```

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Scottish Group HQ (Vercel)                    │
│  https://scottish-group-companies-hq.vercel.app                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                   │
│  Frontend (React + Vite)                    Backend (Python)     │
│  ├─ Overview                                ├─ /api/hermes/*     │
│  ├─ Agents                                  ├─ /api/hq/*         │
│  ├─ Agent Control ⚡ NEW                    ├─ /api/admin/*      │
│  ├─ Models & Usage                          └─ /api/pfwks/*      │
│  ├─ Automations                                                  │
│  └─ Activity                                                     │
│                                                                   │
│  Storage: Upstash Redis (KV)                                     │
│  ├─ snapshot:latest       — Live agent data                      │
│  ├─ snapshot:<workflow>   — Historical audit trail (30d TTL)     │
│  └─ commands:*            — Command queue + status               │
└─────────────────────────────────────────────────────────────────┘
                                ↕
                    Bearer Auth (HERMES_INGEST_TOKEN)
                                ↕
┌─────────────────────────────────────────────────────────────────┐
│                Hermes Runner (Local Mac)                         │
│             /Users/karelduarte/.hermes                           │
├─────────────────────────────────────────────────────────────────┤
│  Scripts:                                                        │
│  ├─ sgc-hq-snapshot-sender.py  — Push snapshots to HQ (cron)    │
│  └─ sgc-hq-command-runner.py   — Poll & execute commands        │
│                                                                   │
│  Data Sources:                                                   │
│  ├─ OpenRouter ledger (sqlite)                                  │
│  ├─ Hermes cron status                                          │
│  └─ Workflow outputs (blog posts, etc.)                         │
└─────────────────────────────────────────────────────────────────┘
```

## API Endpoints

### Snapshot Ingestion

```http
POST /api/hermes/snapshot
Authorization: Bearer <HERMES_INGEST_TOKEN>
Content-Type: application/json

{
  "schema_version": "1.0.0",
  "timestamp": "2026-07-28T14:23:45Z",
  "timezone": "America/Denver",
  "hermes_heartbeat": {"status": "online"},
  "agents": [...],
  "cron_jobs": [...],
  "recent_ledger": [...],
  "recent_workflows": [...]
}
```

### Command Queue

```http
# List commands
GET /api/admin/commands
Authorization: Bearer <HQ_COMMAND_TOKEN>

# Queue command
POST /api/admin/commands
Authorization: Bearer <HQ_COMMAND_TOKEN>
Content-Type: application/json

{
  "workflow_id": "pfw-daily-blog-test",
  "parameters": {"action": "test", "test_mode": true}
}

# Claim command (runner only)
POST /api/admin/commands/claim
Authorization: Bearer <HQ_COMMAND_TOKEN>

# Update status (runner only)
POST /api/admin/commands/<id>/status
Authorization: Bearer <HQ_COMMAND_TOKEN>
Content-Type: application/json

{
  "status": "completed",
  "result": {"exit_code": 0, "duration": 145}
}
```

## Security

### Authentication
- All ingest/command endpoints require Bearer token authentication
- Tokens stored in Vercel environment variables (never in Git)
- Command runner validates allowlist before execution

### Data Safety
- Never sends prompts, responses, or API keys to HQ
- Ledger records sanitized (only usage metrics)
- Command results limited to last 5KB stdout/2KB stderr

### Idempotency
- Local locks prevent duplicate workflow runs
- Command status prevents re-execution
- Today's date used as workflow run identifier

## Testing

### 1. Storage Connection Test

```bash
# Send test snapshot
HQ_ENDPOINT="https://scottish-group-companies-hq.vercel.app/api/hermes/snapshot" \
python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py
```

Expected: `✅ Sent successfully: stored`

### 2. Command Queue Test

```bash
# Queue test command (safe, non-publishing)
curl -X POST https://scottish-group-companies-hq.vercel.app/api/admin/commands \
  -H "Authorization: Bearer $HQ_COMMAND_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"workflow_id":"pfw-daily-blog-test","parameters":{"action":"test"}}'
```

Expected: `{"command":{"id":"pfw-daily-blog-test-...","status":"queued"}}`

### 3. Frontend Verification

1. Open HQ dashboard
2. Navigate to **Agent Control**
3. Verify status indicators:
   - Connection status (green = live, yellow = static)
   - Agent cards display correctly
   - "As of" timestamp visible

## Troubleshooting

### "Static Data — Hermes Offline"

**Causes:**
- KV storage not configured in Vercel
- Snapshot sender hasn't run yet
- Authentication token mismatch

**Fix:**
1. Verify `KV_REST_API_URL` exists in Vercel environment
2. Run snapshot sender manually
3. Check token matches between local and Vercel

### "Command Queued" but Never Executes

**Causes:**
- Command runner not running
- Workflow not in allowlist
- Lock file exists from previous run

**Fix:**
1. Start command runner: `python3 ~/.hermes/scripts/sgc-hq-command-runner.py`
2. Check allowlist in `sgc-hq-command-runner.py`
3. Remove stale locks: `rm ~/.hermes/sgc-workspace/.locks/*.lock`

### Authentication Errors

**Causes:**
- Token not set in environment
- Token mismatch between local and Vercel
- Token not deployed (needs redeploy)

**Fix:**
1. Verify local: `echo $HERMES_INGEST_TOKEN`
2. Verify Vercel: Check Settings → Environment Variables
3. Redeploy after adding variables

## Files Modified

### Backend (Python)
- `api/hermes/snapshot.py` — Snapshot ingestion (already existed, enhanced)
- `api/hq/snapshot.py` — Snapshot retrieval with KV fallback
- `api/admin/commands.py` — Command queue management (NEW)
- `api/admin/commands/claim.py` — Command claiming (NEW)
- `api/admin/commands/[id]/status.py` — Status updates (NEW)

### Frontend (React)
- `frontend/src/views/AgentControlView.jsx` — Control panel UI (NEW)
- `frontend/src/shell/ModernHQ.jsx` — Added agent-control route
- `frontend/src/shell/Shell.jsx` — Added Agent Control nav item

### Scripts (Python)
- `~/.hermes/scripts/sgc-hq-snapshot-sender.py` — Hermes → HQ sync (NEW)
- `~/.hermes/scripts/sgc-hq-command-runner.py` — HQ → Hermes commands (NEW)

## Next Steps

1. ✅ **Manual**: Set up Upstash Redis in Vercel
2. ✅ **Manual**: Add auth tokens to Vercel environment
3. ✅ **Manual**: Redeploy to activate KV storage
4. ✅ **Test**: Run snapshot sender locally
5. ✅ **Test**: Verify HQ shows "Connected — Live Data"
6. ⚡ **Optional**: Schedule automatic snapshot cron
7. ⚡ **Optional**: Start command runner as background service

## Production Checklist

Before merging to main:

- [ ] Upstash Redis configured in Vercel
- [ ] All environment variables set
- [ ] Snapshot sender tested successfully
- [ ] HQ dashboard shows live connection
- [ ] Agent Control view displays correctly
- [ ] Command queue tested (dry-run only)
- [ ] No secrets in Git history
- [ ] Preview deployment verified
- [ ] Lina approval obtained

## Support

For issues:
1. Check Vercel deployment logs
2. Check `~/.hermes/logs/hq-snapshot.log`
3. Verify KV storage exists in Vercel dashboard
4. Confirm environment variables are set
