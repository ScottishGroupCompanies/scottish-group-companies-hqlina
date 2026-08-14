# Direct network request migration inventory

> Phase 9B removed the legacy `AgentControlView`, browser `HQ_COMMAND_TOKEN` prompt, `/api/admin/commands` queue, and active inspector task/agent write calls. Historical inventory entries below describe the pre-removal state. The supported browser control path is the authenticated, authorized `/api/control/keyword-research` boundary; canonical operational state continues through `OperationsProvider`.

Foundation 03 inventory only. No listed runtime caller has been migrated.

There are **15 raw `fetch()` implementation sites** under `frontend/src`.
After expanding shared pollers and helper calls, the current UI has **47 logical
request invocations**: 41 read calls and 6 control/control-adjacent calls. Risk
distribution by invocation is 5 low, 36 medium, and 6 high.

## Runtime request inventory

| File | Function/component | Endpoint(s) | Method | Purpose | Type | Authentication | Proposed canonical method | Risk | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `hooks/useHQData.js` | `poll` | agents, tasks, activity, approvals, metrics, automations, companies, AI tasks, cron health, outputs, tasks-by-day, overview, OpenRouter ledger, real usage | GET ×14 | ModernHQ polling | READ | none | Operations API plus later telemetry/cost extensions | MEDIUM | Component hook owns an 8s poll; legacy `safeGet` converts every failure to `null`. Several routes are absent from Vercel. |
| `hooks/useMissionData.js` | `refresh` | `/api/hq/snapshot`, `/api/teams` | GET ×2 | Mission Control snapshot/team polling | READ | none | `getSnapshot`, `getTeams` | MEDIUM | Direct 8s polling; hand-built base URL. |
| `hooks/useOfficeData.js` | `poll` through local `safeFetch` | `/api/agents`, `/tasks`, `/activity`, `/approvals`, `/metrics`, `/automations` | GET ×6 | Legacy office polling | READ | none | matching Operations API reads | MEDIUM | Same-origin only; failures become `null`; 8s component-local polling. |
| `data/hqDataSource.js` | `LiveHQDataSource.load` | snapshot, teams, approvals, activity, SSG workflows, HQ counters | GET ×6 | HQ view-model polling | READ | none | Operations API plus later pipeline/telemetry extensions | MEDIUM | Uses legacy transport; workflows and counters silently degrade. |
| `views/OverviewView.jsx` | `TeamsWorkingNow` effect | `/api/teams` | GET ×2 | Initial and 20s team polling | READ | none | `getTeams` | LOW | Duplicate request code in the same component. |
| `views/AgentsView.jsx` | `loadTeams` | `/api/teams` | GET | Team expansion | READ | none | `getTeams` | LOW | Separate component-local fetch. |
| `views/SSGPipelineTeamView.jsx` | `load` | `/api/pipeline-teams/ssg-classes-seo-blog` | GET | SSG pipeline team | READ | none | future `getPipelineTeam` | LOW | FastAPI route exists; Vercel exposes workflows but not this team route. |
| `views/PFWTeamView.jsx` | `load` | `/api/pipeline-teams/pfw-content-publishing` | GET | PFW pipeline team | READ | none | future `getPipelineTeam` | LOW | Both FastAPI and Vercel route exist, but payload sources differ. |
| `components/CompanyBrain/index.jsx` | effect | `/api/brain/companies` | GET | Brain navigation companies | READ | none | future Company Brain read API | MEDIUM | FastAPI-only. Local `safeFetch` hides failure. |
| `components/CompanyBrain/CompanyBrainHome.jsx` | `load` | `/api/brain/summary`, `/companies` | GET ×2 | Brain summary | READ | none | future Brain `getSummary`, `getCompanies` | MEDIUM | Duplicated local transport. |
| `components/CompanyBrain/CompanyBrainCompany.jsx` | `load` | `/api/brain/companies/{id}/notes`, `/companies` | GET ×2 | Company notes/details | READ | none | future Brain `getCompanyNotes`, `getCompanies` | MEDIUM | Dynamic ID is interpolated without the canonical client. |
| `components/CompanyBrain/DigitalProperties.jsx` | `load` | `/api/brain/domains` with query | GET | Domain inventory | READ | none | future Brain `getDomains` | MEDIUM | Query construction is component-local. |
| `components/CompanyBrain/KnowledgeGraph.jsx` | `load` | `/api/brain/graph` with optional company | GET | Knowledge graph | READ | none | future Brain `getGraph` | MEDIUM | FastAPI-only. |
| `components/CompanyBrain/SearchBrain.jsx` | `search` | `/api/brain/search` with query | GET | Note search | READ | none | future Brain `search` | MEDIUM | FastAPI-only; failure becomes `null`. |
| `views/AgentControlView.jsx` | `loadData` | `/api/hq/snapshot`, `/api/admin/commands` | GET ×2 | Control screen status/queue | READ / CONTROL-ADJACENT | none | `getSnapshot`; future authenticated command-query method | HIGH | Passing `/api/...` into legacy `safeGet` creates `/api/api/...`. Command queue is security-sensitive. |
| `views/AgentControlView.jsx` | `queueCommand` | `/api/admin/commands` | POST | Queue workflow command | CONTROL | bearer token entered via browser prompt | no migration until secure control plane | HIGH | Prompted shared token is explicitly prohibited for the canonical API. |
| `visual/AssignTaskDialog.jsx` | `submit` | `/api/tasks` | POST | Create task | CONTROL | none | future secure `createTask` | HIGH | Calls an unimported `apiFetchJSON`, then treats its parsed result as a `Response`; existing path appears broken. |
| `components/AgentInspector.jsx` | immediate and confirmed actions | `/api/agents/{id}/{action}` through `performAgentAction` | POST ×2 | Pause/resume/cancel/retry actions | CONTROL | none | future secure `runAgentAction` | HIGH | FastAPI writes a command event; Vercel has no equivalent route. |

The six high-risk invocations comprise two command-queue reads, one prompt-token
command POST, one task-creation POST, and two agent-action call sites. The drawer's
`mark-published` handler is currently a deliberate no-op and is not counted as a
network invocation; its target is still a high-risk future workflow mutation.

## Transport and legacy API surfaces

| File | Surface | Current behavior | Migration recommendation |
| --- | --- | --- | --- |
| `utils/api.js` | `apiFetch`, `apiFetchJSON` | Adds an `/api` root but blindly concatenates caller paths; uses global fetch; basic HTTP errors only. | Retain until callers are characterized. Later make a compatibility wrapper only if null/error and parsed-response behavior can remain exact. |
| `lib/api.js` | `Api`, `safeGet` | Broad read catalog; converts failures to `null`. Also contains task and agent write methods. | Retain untouched for now. Migrate reads incrementally; do not route its writes into canonical control until authentication and authorization exist. |
| `data/useHQViewModel.js` | poll orchestration | Does not fetch directly; owns cancellation, backoff, stale state, and last-known-good behavior around `hqDataSource`. | Preserve behavior and later inject Operations API behind a characterized adapter. |
| `visual/AgentIntelligenceDrawer.jsx` | workflow links/actions | Opens workflow JSON in a new window; write action is intentionally disabled. | Preserve the disabled control. Replace only after a secure control service exists. |

## Endpoint contract mismatches

### Prefix and base URL

- `utils/api.js` accepts paths such as `/agents`, but `AgentControlView` passes
  `/api/hq/snapshot` and `/api/admin/commands`. The result is `/api/api/...`.
- Multiple components independently append `/api` to `VITE_API_BASE_URL`; a
  configured base already ending in `/api` can therefore duplicate the prefix.
- `useOfficeData` and Company Brain ignore `VITE_API_BASE_URL` and assume same-origin.
- The Vite development proxy sends `/api` to local FastAPI. Vercel uses individual
  Python functions under the same public prefix.

### Route availability

| Surface | Local FastAPI | Vercel functions | Important difference |
| --- | --- | --- | --- |
| Snapshot, agents, teams, approvals, activity, automations | available | available | Vercel projects the latest sanitized snapshot rather than live databases/files. |
| Tasks read/write | available | no `api/tasks.py` | `getTasks` must surface 404/unavailable on Vercel; it must not return fake empty success. |
| Companies, metrics, AI tasks, cron health, outputs, usage | available | absent | ModernHQ currently asks for these through a null-returning legacy client. |
| OpenRouter ledger/analytics | available | absent | Local cost intelligence is not deployed as Vercel functions. |
| `/overview`, costs, content runs, system health | no equivalent FastAPI routes with these exact names | available | These are Vercel snapshot projections; local callers may receive 404. |
| Company Brain | available | absent | All Company Brain component requests are local-FastAPI-only. |
| SSG pipeline team detail | available | absent | Vercel has workflow collection only. |
| PFW pipeline team detail | available | available | Implementations read different operational sources. |
| Admin command queue | no matching FastAPI route | available | Vercel workflow uses a shared bearer token and external runner. Not canonical. |
| Agent action and task creation | available | absent | Local FastAPI mutates command/task state; no secure cross-environment contract. |

### Response shape differences

- FastAPI `/api/hq/snapshot` is a live HQ aggregation. Vercel returns a legacy-shaped
  projection from the sanitized snapshot and intentionally emits empty `tasks` and
  limited output data.
- Vercel collection routes add `freshnessStatus`, `generatedAt`, and
  `sourceHeartbeat`. FastAPI collections use endpoint-specific database/availability
  metadata instead.
- Vercel `/api/teams` creates one synthetic `sanitized-agent-roster` team. FastAPI
  returns the full SSG/PFW pipeline-team structure.
- Automation keys vary among `automations`, `all_crons`, and snapshot `cron_jobs`.
- Activity is `activityEvents` in the sanitized snapshot but `events` in route
  envelopes. Content runs use `contentRuns`.
- Legacy `/api/hermes/snapshot` and `/api/hq/snapshot` overlap but are not identical
  contracts. They should not be treated as interchangeable aliases.

## Migration order

1. Introduce the canonical transport and read/control interfaces without consumers.
2. Add endpoint-specific response adapters and contract tests for both FastAPI and
   Vercel payloads.
3. Centralize polling in a future OperationsProvider while preserving last-known-good.
4. Migrate low-risk team/snapshot reads.
5. Migrate Company Brain only after its deployment contract is chosen.
6. Design server-side authentication, authorization, audit, approval, idempotency,
   and command status before enabling any canonical control method.
