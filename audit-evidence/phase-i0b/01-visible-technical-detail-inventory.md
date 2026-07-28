# §1 — Visible Technical-Detail Inventory (Phase I.0B)

Scope: every page reachable from the canonical nav defined in `frontend/src/shell/Shell.jsx`
+H.3A's single canonical route (`ai-headquarters`).

Hash of baseline: HEAD `e34c7e0`, branch `feat/sgc-headquarters-simulator`.

## Mapping table (nav id → page file)

| Nav id            | Visible page label | Component file                          |
|-------------------|--------------------|-----------------------------------------|
| overview          | Overview           | `frontend/src/views/OverviewView.jsx`   |
| agents            | Agents             | `frontend/src/views/AgentsView.jsx`     |
| tasks             | Tasks              | `frontend/src/views/TasksView.jsx`      |
| approvals         | Approvals          | `frontend/src/views/ApprovalsView.jsx`  |
| models            | Models & Usage     | `frontend/src/views/ModelsView.jsx`     |
| automations       | Automations        | `frontend/src/views/AutomationsView.jsx`|
| reports           | Reports            | `frontend/src/views/ReportsView.jsx`    |
| activity          | Activity           | `frontend/src/views/ActivityView.jsx`   |
| settings          | Settings           | `frontend/src/views/SettingsView.jsx`   |
| ssg-pipeline      | SSG Blog Team      | `frontend/src/views/SSGPipelineTeamView.jsx` |
| pfw-pipeline      | PFW Content Team   | `frontend/src/views/PFWTeamView.jsx`    |
| ai-headquarters   | AI Headquarters    | `frontend/src/hq/AIHeadquarters.jsx` (+ `sim/HQSimulatorView.jsx`) |

Legacy / not in canonical nav:
`MissionControlView.jsx`, `components/App.jsx`, `components/Panels.jsx` — present in
tree but not loaded by the canonical route. Listed here for completeness, not audited as
"visible" UI.

## Per-page findings (only pages with hits are shown)

| Page            | Visible text (excerpt)                                                                                                                                                                                                              | Component             | Risk                                                                                                                                                                                  | Recommended replacement                                                                                                                                                  |
|-----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Models & Usage  | "Real usage data parsed from `~/.hermes/logs/agent.log`." (ModelsView.jsx:60)                                                                                                                                                          | ModelsView.jsx        | **High** — exposes operator home path and operator log filename, the same artifact reused by source-of-truth.                                                                         | Replace with "Derived from operator activity logs. Cost figures require a connected billing source."                                                                       |
| Models & Usage  | "Charts row — show real token data from agent.log when available" (ModelsView.jsx:79)                                                                                                                                                 | ModelsView.jsx        | Medium — internal log name leaked as supporting text.                                                                                                                                  | "Charts plot from live activity logs when available."                                                                                                                     |
| Models & Usage  | "Real token usage (last N days · from agent.log)" (ModelsView.jsx:103)                                                                                                                                                                | ModelsView.jsx        | Medium                                                                                                                                                                                | "Real token usage, last N days."                                                                                                                                          |
| Models & Usage  | "Usage data not available from current provider logs." / "Wire a token-billing endpoint to enable charts." (ModelsView.jsx:192,194)                                                                                                    | ModelsView.jsx        | Low–Medium — uses operator jargon ("provider logs", "token-billing endpoint").                                                                                                          | "Usage data unavailable. Connect a billing source to see charts."                                                                                                        |
| Reports         | "Real totals derived from kanban.db, agent.log and cron/jobs.json." (ReportsView.jsx:44)                                                                                                                                               | ReportsView.jsx       | **High** — names every storage artifact: database filename, log filename, jobs file.                                                                                                    | "Totals reflect all recorded activity for the company and team filters."                                                                                                 |
| Reports         | "Pending approvals … From approvals endpoint" (ReportsView.jsx:54)                                                                                                                                                                      | ReportsView.jsx       | Low — internal term "end­point".                                                                                                                                                       | "Pending approvals across the pipeline."                                                                                                                                  |
| Reports         | "Usage data not available from current provider logs." (ReportsView.jsx:108)                                                                                                                                                          | ReportsView.jsx       | Low–Medium — see Models.                                                                                                                                                               | See Models replacement.                                                                                                                                                   |
| Settings        | "Database (kanban.db): Available / Unavailable" (SettingsView.jsx:76)                                                                                                                                                                  | SettingsView.jsx       | **High** — DB filename exposed to every Settings visitor.                                                                                                                              | "Database: Available / Unavailable"                                                                                                                                       |
| Settings        | "Endpoint: `http://127.0.0.1:8765/api/*` · proxied via Vite on :5173" (SettingsView.jsx:79)                                                                                                                                              | SettingsView.jsx       | **High** — internal origin (`127.0.0.1:8765`) + local-proxy hint, irrelevant to a public viewer (production uses `VITE_API_BASE_URL`, not Vite proxy).                                  | "API: connected via tunnel origin (configured server-side)." Keep `apiOnline` dot only.                                                                                  |
| Settings        | "Legacy pixel-art view" / "Show the legacy pixel office (OfficeCanvas.jsx) as a fallback view" (SettingsView.jsx:85,96)                                                                                                                  | SettingsView.jsx       | Medium — names the legacy component file, frames a hidden overlay as "fallback".                                                                                                       | Rename section "Compare legacy look" or remove toggles entirely if not used in canonical nav.                                                                            |

**No hits** on the other nine pages:
Overview, Agents, Tasks, Approvals, Automations, Activity, **AI Headquarters**, SSG Blog
Team, PFW Content Team.

AI Headquarters (`hq/AIHeadquarters.jsx`) — only one env reference,
`const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '')`, never
visible in the rendered DOM.

## Summary

- **3 High-risk pages** (Models, Reports, Settings)
- **2 Medium-risk finding families** (legacy toggle framing + "provider logs" jargon)
- **9 pages clean**
- **Canonical route (AI Headquarters) is clean.** Only the linear `Shell`-driven pages
  under Settings/Models/Reports render the technical-detail surface, and those pages are
  themselves one navigation layer beneath the canonical H.3A entry.
