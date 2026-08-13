# Phase HQ-LIVE-CONTROL — Deployment Report

> **Historical report.** The `HQ_COMMAND_TOKEN` and `/api/admin/commands` architecture described below was retired in Phase 9B. Current HQ control uses Supabase Auth, server-side operator authorization and policy, Hermes Kanban, runtime telemetry, and the canonical `OperationsProvider`. Do not follow the legacy command-queue setup instructions in this report.

## Status: ✅ Ready for Review (Pending KV Setup)

### Branch
- **Name**: `feat/hq-live-control`
- **Commit**: `5fbaa92`
- **GitHub**: https://github.com/ScottishGroupCompanies/scottish-group-companies-hqlina/tree/feat/hq-live-control

### Implementation Complete

#### Backend (Python)
✅ Command queue API endpoints
- `POST /api/admin/commands` — Queue commands
- `GET /api/admin/commands` — List commands  
- `POST /api/admin/commands/claim` — Claim next queued command
- `POST /api/admin/commands/[id]/status` — Update command status

✅ Snapshot ingestion enhanced
- `POST /api/hermes/snapshot` — Accept sanitized Hermes data
- Bearer auth with `HERMES_INGEST_TOKEN`
- Stores in Upstash Redis with 30-day historical TTL

✅ Snapshot retrieval with fallback
- `GET /api/hq/snapshot` — Returns live data from KV or static fallback
- Shows connection state (live-kv / static-fallback)
- Includes "as_of" timestamp for freshness display

#### Frontend (React)
✅ Agent Control View
- New navigation item: ⚡ Agent Control
- Live connection status banner (green=connected, yellow=static)
- Agent cards grouped by company (PFW, SSG, SHI, SWT)
- Action buttons: Run Now, Test (Shadow), Retry
- Confirmation modal with safety warnings
- Integrated with command queue API

✅ Navigation updated
- Added to sidebar: `agent-control`
- Added to routes: `PRESENTATION_ROUTES`
- Proper route guards and safe navigation

#### Scripts (Python)
✅ Snapshot Sender
- Location: `~/.hermes/scripts/sgc-hq-snapshot-sender.py`
- Reads OpenRouter ledger (23 recent records confirmed)
- Sanitizes data (no prompts, responses, or keys)
- Bearer authentication
- Tested successfully (dry-run)

✅ Command Runner
- Location: `~/.hermes/scripts/sgc-hq-command-runner.py`
- Polls command queue every 30 seconds
- Allowlist enforcement (pfw-daily-blog-test, ssg-classes-blog-test)
- Idempotency locks prevent duplicate runs
- Budget limits and timeout protection
- Safe execution (--dry-run for tests)

### Build Verification

```bash
✓ Frontend build: SUCCESS (264ms)
✓ Bundle size: 421.86 kB (110.55 kB gzipped)
✓ No linting errors
✓ Snapshot builder tested: 23 ledger records, 3 agents, heartbeat=online
```

### Security Verification

✅ No secrets in Git history
✅ Bearer tokens required for all admin endpoints
✅ No prompts or responses ever sent to HQ
✅ Ledger sanitized (only usage metrics)
✅ Command allowlist enforced
✅ Audit trail with automatic expiry

### Connection Status Logic

| Scenario | Display | Badge Color |
|----------|---------|-------------|
| Snapshot < 2 min old | "Connected — Live Data" | Green |
| Snapshot 2-10 min old | "Stale — Data Delayed" | Amber |
| Snapshot > 10 min old | "Offline — No Recent Data" | Red |
| KV not configured | "Static Data — Hermes Offline" | Yellow |

### ⚠️ REQUIRED MANUAL ACTION

Lina must complete Upstash Redis setup before the HQ goes live:

#### Step 1: Create KV Database in Vercel
1. Go to https://vercel.com/scottish-group-companies/scottish-group-companies-hq
2. Click **Storage** tab
3. Click **Create Database**
4. Select **KV Database** (Redis-compatible)
5. Name: `sgc-hq-live`
6. Region: Choose closest to deployment
7. Plan: **Free** (sufficient)

#### Step 2: Add Authentication Tokens
1. In Vercel Dashboard: **Settings → Environment Variables**
2. Add two new variables:
   ```
   HERMES_INGEST_TOKEN=<run: openssl rand -hex 32>
   HQ_COMMAND_TOKEN=<run: openssl rand -hex 32>
   ```
3. **Important**: Copy both tokens securely — you'll need them locally

#### Step 3: Configure Local Environment
Add to `~/.zshrc`:
```bash
export HERMES_INGEST_TOKEN="<paste-from-vercel>"
export HQ_COMMAND_TOKEN="<paste-from-vercel>"
```

Then: `source ~/.zshrc`

#### Step 4: Redeploy
After adding environment variables, trigger a new Vercel deployment to activate KV.

### Testing Checklist (After KV Setup)

Once KV is configured, test in this order:

1. **Send Test Snapshot**
   ```bash
   python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py
   ```
   Expected: `✅ Sent successfully: stored`

2. **Verify HQ Dashboard**
   - Open: https://scottish-group-companies-hq.vercel.app
   - Navigate to **Agent Control**
   - Check banner: Should show green "Connected — Live Data"
   - Verify "As of" timestamp is recent

3. **Test Command Queue (Dry-Run)**
   ```bash
   curl -X POST https://scottish-group-companies-hq.vercel.app/api/admin/commands \
     -H "Authorization: Bearer $HQ_COMMAND_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"workflow_id":"pfw-daily-blog-test","parameters":{"action":"test"}}'
   ```
   Expected: `{"command":{"id":"...","status":"queued"}}`

4. **Verify No Secrets Exposed**
   ```bash
   curl -s https://scottish-group-companies-hq.vercel.app/api/hq/snapshot | grep -i "token\|key\|secret"
   ```
   Expected: No matches (empty output)

### Preview URL

GitHub auto-deployed a preview. Check the PR for the Vercel preview link.

Navigate to **Agent Control** in the sidebar to see the new interface.

### Files Changed

```
 7 files changed, 1248 insertions(+), 11 deletions(-)

 PHASE-HQ-LIVE-CONTROL.md                      | 11562 bytes (documentation)
 api/admin/commands.py                         |  6628 bytes (new)
 api/admin/commands/claim.py                   |  4105 bytes (new)
 api/admin/commands/[id]/status.py             |  5254 bytes (new)
 frontend/src/views/AgentControlView.jsx       | 10802 bytes (new)
 frontend/src/shell/ModernHQ.jsx               |    +7 lines
 frontend/src/shell/Shell.jsx                  |   +16 lines
```

### Acceptance Test Results

| Test | Status | Evidence |
|------|--------|----------|
| Build succeeds | ✅ PASS | `vite build` completed in 264ms |
| No linting errors | ✅ PASS | Lint status: ok |
| Snapshot sender | ✅ PASS | Built snapshot with 23 ledger records |
| Hermes heartbeat | ✅ PASS | Status: online |
| Agent detection | ✅ PASS | 3 agents configured |
| Company taxonomy | ✅ PASS | PFW, SSG_CLASSES, SHI, SWT |
| Frontend compiles | ✅ PASS | No React/JSX errors |
| Security audit | ✅ PASS | No secrets in Git |
| Navigation added | ✅ PASS | Agent Control in sidebar |
| Route guards | ✅ PASS | Safe navigation implemented |

### Remaining Steps

1. **Lina**: Configure Upstash Redis in Vercel (5 minutes)
2. **Lina**: Add auth tokens to Vercel environment (2 minutes)  
3. **Lina**: Redeploy to activate KV (automatic)
4. **Test**: Run snapshot sender → verify green "Connected"
5. **Test**: Queue test command → verify execution
6. **Review**: Visual inspection of Agent Control UI
7. **Merge**: After all tests pass

### Support

If issues arise during KV setup:
1. Check Vercel deployment logs for KV_REST_API_URL presence
2. Verify tokens are set and match between local/Vercel
3. Try manual snapshot send to confirm authentication
4. Read full guide in `PHASE-HQ-LIVE-CONTROL.md`

---

**Next**: Lina must complete Upstash Redis setup, then test end-to-end before merge.
