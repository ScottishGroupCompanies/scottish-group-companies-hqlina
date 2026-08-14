# Foundation 06 migration

## Canonical path

`operationsApi -> OperationsProvider -> OperationsViewModel -> domain selectors -> operational screens`

One `OperationsProvider` is mounted in `src/main.jsx`, immediately above `ModernHQ`. Command Center, Agents, Tasks, Teams, Automations, and Costs & Models share that instance and therefore share one canonical polling loop.

## Screen migration map

| Screen | Previous source | Canonical source | Retained compatibility |
| --- | --- | --- | --- |
| Command Center | Narrow provider mount | Shared provider and selectors | None |
| Agents | `useHQData` props plus direct `/teams` fetch | Canonical agents and registry relationships | PFW agents in a labeled compatibility section |
| Tasks | `useHQData` props and hard-coded worker-prefix ownership | Canonical tasks with explicit company, team, and assignee IDs | No write path; Assign Task is disabled |
| Teams | Legacy registry plus direct automations request | Canonical team registry and observed canonical records | PFW team remains a non-official compatibility team |
| Automations | Legacy automation prop and name inference | Canonical automation records | PFW automations remain separate; Run is disabled |
| Costs & Models | Direct OpenRouter ledger poll | Canonical cost records and reusable cost selectors | PFW cost is shown separately and excluded from official totals |

## Removed compatibility behavior

- Migrated screens never substitute populated legacy props when canonical mode is offline.
- Agents no longer fetch `/teams` directly.
- Teams no longer fetch `/automations` directly.
- Costs & Models no longer polls the OpenRouter ledger independently.
- Task ownership no longer uses agent ID prefixes or a hard-coded worker map.

## Retained compatibility behavior

- `useHQData` remains mounted in `ModernHQ` because Overview, Companies, Content, Approvals, Activity, the legacy inspector, and hidden compatibility routes still consume it.
- The collapsed Hermes telemetry section in Models remains legacy-isolated for continuity. It is not used for canonical cost totals or charts.
- PFW pipeline routes and underlying simulator/headquarters code remain intact.

## Deferred control plane

Task assignment and automation run/retry controls are intentionally disabled with “Control plane not configured” semantics. No canonical screen invokes legacy control APIs.

## Remaining debt

- Move untouched screens and the agent inspector to canonical records, then remove the broad `useHQData` poll.
- Decide whether the Hermes legacy disclosure should be archived after telemetry parity.
- Expand snapshot contracts if retry details and richer automation outcomes become available.
- Migrate Content Pipeline and Companies runtime state without changing their approved taxonomy presentation.
