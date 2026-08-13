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
- **Data**: Static configuration snapshots
- **Operations reads**: canonical snapshot → canonical `OperationsProvider`
- **Browser control**: Supabase Auth → server authorization and `control_policy` → Hermes Kanban → runtime telemetry → canonical `OperationsProvider`

The sole browser-executable control is read-only keyword research for `ssg-classes-keyword-research`. Publishing, email, messaging, deployment, and external-write capabilities are not available through the HQ control plane.

## Endpoints

| Endpoint | Description |
|----------|-------------|
| `/api/health` | API health check |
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

## Environment Variables

No secrets required for basic operation. All configuration is static.

For live data integration (future):
- `OPENROUTER_API_KEY` (read-only ledger access)
- `HIGGSFIELD_API_KEY` (credits API)
- `DATABASE_URL` (run history storage)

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
