# PHASE HQ-DYNAMIC-DATA — STATUS REPORT

## PRIORIDAD 1 — AUTO-DEPLOY

### Diagnosis

**Issue**: GitHub pushes to `main` trigger deployments but remain in UNKNOWN status indefinitely.

**Root cause**: Root Directory configuration mismatch in Vercel dashboard.

**Evidence**:
```bash
vercel ls scottish-group-companies-hq
# Shows deployments with creator "nick-5347" (GitHub) stuck in UNKNOWN
# vs "lina-9849" (manual CLI) showing ● Ready
```

### Fix Required (Karel Action)

1. Go to: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/settings/general
2. **Root Directory**: Leave empty or `.` (NOT `frontend/`)
   - The `vercel.json` already handles subdirectory build
3. **Build & Development Settings**:
   - Framework Preset: `Other`
   - Build Command: `cd frontend && npm run build`
   - Output Directory: `frontend/dist`
   - Install Command: `cd frontend && npm install`
4. Save and push to `main` for verification

### Status
❌ **Not fixed yet** — Manual `vercel --prod` required until configuration updated

---

## PRIORIDAD 2 — STORAGE

### Selection

**Chosen**: Vercel KV (Redis-based key-value storage)

**Justification**:
- Perfect for JSON snapshots (<10KB each)
- Free tier: 256MB storage, 10K commands/day
- Ultra-low latency (<10ms reads)
- Simple set/get API
- No schema migration needed

### Setup Required (Karel Action)

1. **Create KV Database**:
   - Go to: https://vercel.com/scottish-group-companies/scottish-group-companies-hq/stores
   - Click **Create Database** → **KV (Key-Value)**
   - Name: `sgc-hq-snapshots`
   - Region: `US East (Virginia)`
   - Plan: **Free** (256MB, 10K commands/day)
   - Click **Create**

2. **Connect to Project**:
   - Select project: `scottish-group-companies-hq`
   - Environment: `Production`, `Preview`, `Development`
   - Click **Connect**
   - Vercel auto-creates: `KV_REST_API_URL`, `KV_REST_API_TOKEN`, `KV_REST_API_READ_ONLY_TOKEN`

3. **Generate Ingestion Token**:
   ```bash
   # Generate secure random token
   openssl rand -hex 32
   ```
   Copy output (64 hex characters)

4. **Add to Vercel**:
   ```bash
   vercel env add HERMES_INGEST_TOKEN production
   # Paste the token generated above
   ```

5. **Add to Hermes**:
   Edit `~/.hermes/.env`:
   ```bash
   SGC_HQ_INGEST_URL=https://scottish-group-companies-hq.vercel.app/api/hermes/snapshot
   SGC_HQ_INGEST_TOKEN=<same_token_as_vercel>
   ```

### Status
⏳ **Pending Karel action** — KV database not yet connected

---

## Implementation Complete

### ✅ Ingestion Endpoint

**File**: `api/hermes/snapshot.py`

**Method**: `POST /api/hermes/snapshot`

**Authentication**: Bearer token (HERMES_INGEST_TOKEN)

**Request Body**:
```json
{
  "workflow_id": "pfwks-daily-blog-20260728-080015",
  "timestamp": "2026-07-28T08:15:42-06:00",
  "timezone": "America/Denver",
  "agents": [...],
  "cron_jobs": [...],
  "tasks": {...},
  "openrouter": {
    "model": "qwen/qwen3-32b",
    "prompt_tokens": 2450,
    "completion_tokens": 1823,
    "cost_usd": 0.0042
  },
  "higgsfield": {
    "model": "nano_banana_2",
    "jobs_today": 1,
    "credits_used": 2
  },
  "published_content": {
    "url": "https://pictureframingworkshop.com/blog/...",
    "title": "...",
    "type": "blog"
  },
  "deployment": {...}
}
```

**Response** (202 Accepted when KV not configured):
```json
{
  "status": "accepted",
  "warning": "KV storage not configured, snapshot not persisted",
  "workflow_id": "...",
  "timestamp": "..."
}
```

**Response** (201 Created when KV connected):
```json
{
  "status": "stored",
  "workflow_id": "...",
  "timestamp": "...",
  "keys_written": ["snapshot:latest", "snapshot:pfwks-daily-blog-..."]
}
```

**Security**:
- ✅ Bearer token authentication
- ✅ No API keys stored
- ✅ No prompts stored
- ✅ No full responses stored
- ✅ No private logs stored
- ✅ Sanitized data only

### ✅ Snapshot Reader

**File**: `api/hq/snapshot.py`

**Method**: `GET /api/hq/snapshot`

**Behavior**:
1. Try read from KV (`snapshot:latest` key)
2. If found → return live data with `data_source: "live-kv"`
3. If not found → return static config with `data_source: "static-fallback"`

**Response** (Live KV data):
```json
{
  "summary": {...},
  "agents": [...],
  "tasks": [...],
  "cron_jobs": [...],
  "outputs": {...},
  "data_source": "live-kv",
  "as_of": "2026-07-28T08:15:42-06:00",
  "timezone": "America/Denver"
}
```

**Response** (Static fallback):
```json
{
  "summary": {...},
  "agents": [...],
  "tasks": [],
  "cron_jobs": [...],
  "outputs": {},
  "data_source": "static-fallback",
  "as_of": null,
  "timezone": "America/Denver"
}
```

### ✅ Hermes Post-Workflow Hook

**File**: `~/.hermes/scripts/sgc-hq-snapshot-sender.py`

**Usage**:
```bash
python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py \
  --workflow-id "pfwks-daily-blog-20260728-080015" \
  --status "completed" \
  --output-file "/path/to/output.md"
```

**Integration** (example in PFW daily blog cron):
```python
# At end of cron script:
import subprocess
subprocess.run([
    "python3",
    os.path.expanduser("~/.hermes/scripts/sgc-hq-snapshot-sender.py"),
    "--workflow-id", f"pfwks-daily-blog-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
    "--status", "completed",
    "--output-file", "/path/to/blog-output.md"
])
```

**Data Sent**:
- Workflow ID, timestamp, timezone
- Agent status (from Hermes state)
- Cron jobs (sanitized from `~/.hermes/cron/jobs.json`)
- Tasks (running, completed, failed, blocked counts)
- OpenRouter usage (from `~/.hermes/sgc-workspace/_shared/openrouter-usage.db`)
- Higgsfield usage (placeholder — API not yet available)
- Published content (extracted from output file if available)
- Deployment result

**Data NOT Sent**:
- ❌ API keys
- ❌ Prompts
- ❌ Full responses
- ❌ Private logs
- ❌ Credentials

### ✅ Frontend Data Freshness

**File**: `frontend/src/data/hqDataSource.js`

**Changes**:
- Read `as_of` timestamp from `/api/hq/snapshot`
- Calculate data age in minutes
- Set connection status:
  - `live` — Recent data (< 2 hours old)
  - `stale` — Old data (> 2 hours since last update)
  - `connected` — Static fallback mode
- Display mode based on `data_source`:
  - `live` — KV data
  - `static` — Static fallback

**UI Impact**:
- "Connected" shown when data is fresh OR static mode
- "Stale" shown when data > 2 hours old
- "As of" timestamp displayed (when available)

---

## Next Steps

### For Karel (Required Actions)

1. **Fix Auto-Deploy**:
   - Update Root Directory setting in Vercel dashboard
   - Verify with test push to `main`

2. **Connect KV Storage**:
   - Create `sgc-hq-snapshots` database (free tier)
   - Connect to project (auto-creates env vars)

3. **Configure Tokens**:
   - Generate ingestion token (`openssl rand -hex 32`)
   - Add to Vercel env vars (`HERMES_INGEST_TOKEN`)
   - Add to Hermes `.env` (`SGC_HQ_INGEST_URL` + `SGC_HQ_INGEST_TOKEN`)

### For Agent (After Karel Actions)

1. **Test Ingestion**:
   ```bash
   python3 ~/.hermes/scripts/sgc-hq-snapshot-sender.py \
     --workflow-id "test-20260728-120000" \
     --status "completed"
   ```

2. **Integrate with PFW Crons**:
   - Add snapshot sender call at end of each PFW workflow
   - Verify snapshots appear in HQ

3. **Verify Frontend**:
   - Check "As of" timestamp appears
   - Verify "Connected" vs "Stale" logic
   - Confirm costs/usage display when available

---

## Current Status Summary

| Component | Status | Blocker |
|-----------|--------|---------|
| Auto-Deploy | ❌ Not working | Root Directory config in Vercel dashboard |
| KV Storage | ⏳ Not connected | Karel must create database |
| Ingestion Endpoint | ✅ Implemented | Waiting for KV + token |
| Snapshot Reader | ✅ Implemented | Works with static fallback |
| Hermes Hook | ✅ Implemented | Waiting for token config |
| Frontend Freshness | ✅ Implemented | Will activate when KV connected |

**URL**: https://scottish-group-companies-hq.vercel.app  
**Repo**: https://github.com/ScottishGroupCompanies/scottish-group-companies-hqlina  
**Commit**: d9225f8

**Deliverables**:
- ✅ Ingestion endpoint with auth
- ✅ KV storage integration (ready for activation)
- ✅ Post-workflow hook script
- ✅ Frontend timestamp display
- ⏳ Auto-deploy (pending Karel fix)
- ⏳ Live snapshots (pending KV connection)
- ⏳ Blog/costs visible (pending first workflow execution after setup)
