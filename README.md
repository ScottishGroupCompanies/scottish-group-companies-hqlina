# Scottish Group Companies — HQ

Live operations dashboard for Scottish Group Companies AI agents, workflows, and automation.

**Live URL**: https://scottish-group-companies-hq.vercel.app

## Status

✅ **Production deployment active**  
✅ **GitHub auto-deploy configured** (email verified 2026-07-28 14:18 MT)  
✅ **Serverless architecture** (Vercel Functions + Static Frontend)

## Architecture

- **Frontend**: Vite + React (deployed from `frontend/`)
- **API**: Vercel Functions (deployed from `api/`)
- **Deployment**: GitHub → Vercel (automatic)
- **Data**: Sanitized canonical operations snapshots plus retained read-only compatibility APIs
- **Operations reads**: canonical snapshot → canonical `OperationsProvider`
- **Browser control**: Supabase Auth → server authorization and `control_policy` → Hermes Kanban → runtime telemetry → canonical `OperationsProvider`

Production browser control uses a dedicated HTTPS origin configured with `VITE_CONTROL_API_BASE_URL`; canonical/read APIs remain on the Vercel origin. Backend CORS accepts only explicitly configured frontend origins. See [PRODUCTION-OPERATIONS-RUNBOOK.md](PRODUCTION-OPERATIONS-RUNBOOK.md) and the sanitized templates under `ops/production/`.

The sole browser-executable control is read-only keyword research for `ssg-classes-keyword-research`. Publishing, email, messaging, deployment, and external-write capabilities are not available through the HQ control plane.

### Post-Phase 9 boundaries

- `/api/hq/snapshot` and the canonical `OperationsProvider` are the authoritative operations-state path.
- `POST /api/control/keyword-research` is the only browser-executable mutable HQ route and creates work through Hermes Kanban; HQ does not invoke models or providers directly.
- `/api/internal/ingest-snapshot` is a separate machine-to-machine telemetry boundary: it requires an HMAC signature, replay protection, schema validation, and sanitized payloads before snapshot storage. The superseded `/api/hermes/snapshot` bearer-token ingestion route has been removed.
- SSG/PFW pipeline endpoints retained in this repository are read-only compatibility views. Legacy SSG approve, reject, and mark-published routes have been removed.
- The older scene, simulator, Visual HQ, and compatibility presentation clusters remain in source pending a separately validated migration; they are not a second control architecture.
- Non-Agent-World compatibility views still use `useHQData`. Consolidating those reads is deferred until their consumers can move to the canonical snapshot without behavior loss.

## Endpoints

| Endpoint | Description |
|----------|-------------|
| `/api/health` | API health check |
| `/api/hq/snapshot` | Canonical live operations snapshot |
| `/api/control/keyword-research` | Authorized, read-only keyword-research task creation |
| `/api/agents` | List all agents |
| `/api/pipeline-teams/pfw-content-publishing` | PFW content team configuration |
| `/api/automations/v2/health` | Cron health status |
| `/api/pfwks/blog/summary` | PFW blog automation summary |
| `/api/pfwks/blog/today` | Today's blog status |
| `/api/pfwks/blog/monthly-projection` | Monthly cost projection |

## Deployment

Push to GitHub → Vercel automatically deploys.

```bash
git add .
git commit -m "Your message"
git push origin main
```

## Configuration

### Picture Framing Workshop

Current configuration (as of 2026-07-28):

- **Text Model**: OpenRouter · Qwen3-32B
- **Image Model**: Higgsfield · Nano Banana Pro
- **Enabled Crons**: 5
  - Daily Blog (noon MT)
  - Blog Retry (12:10 MT)
  - Social Morning (10am MT, Mon-Sat)
  - Social Afternoon (4pm MT, Mon-Sat)
  - Video Weekly (11am MT, Tue+Fri)

### Data Source

All data is served from **static configuration snapshots** (`api/_pfwks_config.py`).

Live metrics require cloud storage integration:
- OpenRouter usage ledger
- Higgsfield credits API
- Hermes cron run history

## Environment variables

Sanitized, value-free templates for the frontend, control backend, and snapshot boundary are under `ops/production/`. Production secrets and operator identifiers remain in protected machine/platform configuration and must never be committed.

Tracked environment files may contain only intentional public configuration or empty placeholders. Service-role/provider keys, HMAC secrets, operator UUIDs, OIDC tokens, database passwords, and other credentials belong exclusively in protected deployment or machine environment stores.

## Development

```bash
# Frontend dev server
cd frontend && npm install && npm run dev

# API local test (not implemented — use Vercel CLI)
vercel dev
```

### Hermes runtime supervision

Production Hermes execution requires the normal continuously running gateway/dispatcher supervision so configured task timeouts are enforced. A manual single-dispatch validation is not an equivalent supervisor and can allow a worker to continue beyond its configured 300-second task timeout.

## License

Proprietary — Scottish Group Companies
