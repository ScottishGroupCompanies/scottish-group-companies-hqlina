# Legacy frontend compatibility map

This document records the Phase 2 boundary analysis. None of the legacy data
sources or hooks are wired to the canonical model yet.

## Clean or deterministic mappings

| Legacy source | Legacy fields | Canonical destination |
| --- | --- | --- |
| `hqDataSource` snapshot | `generatedAt`, `lastUpdated`, source mode/status | `meta.generatedAt`, `meta.lastUpdatedAt`, `meta.mode`, `meta.freshnessStatus` |
| `hqDataSource` agents | `profile_id`/`id`, `display_name`, `current_status`/`status` | registry-resolved `agents[].id`, `displayName`, normalized `status` |
| `hqDataSource` tasks | `task_id`/`id`, `title`, explicit owner/team/assignee IDs, `status`, `type`, `workflow_id`, `stage` | `tasks` |
| `hqDataSource` approvals | `approval_id`/`id`, explicit subject and owner IDs, `status` | `approvals` |
| `hqDataSource` deliverables | stable ID, URL, title, status and explicit ownership | `outputs` (contract remains intentionally minimal) |
| `hqDataSource` automation/workflow data | stable ID, explicit owner/team, name, enabled, status, schedule | `automations`; run records can later map to `pipelines`/`contentRuns` |
| `useHQViewModel` | `mode`, `connStatus`, `lastUpdated`, retained view model | `meta.mode`, `meta.freshnessStatus`, `meta.lastUpdatedAt`, explicit last-known-good metadata |
| `useHQData` | agents, tasks, approvals, activity, automation, outputs, usage ledger, snapshot timestamp/freshness | matching top-level canonical collections plus `meta` and `systemHealth` |
| `useMissionData` | snapshot/teams, agents, approvals, outputs, activity, cron jobs, health | registries plus matching operational collections and `systemHealth` |
| `useOfficeData` | agents, tasks, activity, approvals, metrics, automations, availability | matching operational collections and `systemHealth` |

Known SSG Classes and PFW aliases normalize through the Foundation 01 registry.
SSG Classes always resolves to team `ssg-classes` owned by company `ssg`. PFW
resolves only to the non-official operational scope `pfw`.

## Unresolved or intentionally rejected mappings

- Department labels, string prefixes, colors, and display names are not reliable
  ownership keys. They must not assign unknown records to a company or team.
- `hqDataSource` currently synthesizes IDs from array indexes when IDs are absent.
  The canonical boundary rejects these records because index IDs are not stable.
- `useHQData` company totals and summary counts are derived projections, not
  registry identities or source-of-truth collections. They should become selectors.
- `useHQData` `metrics`, `aiTasks`, `tasksByDay`, `db`, `api`, and `cronHealth`
  need an agreed telemetry contract before being placed under `systemHealth`.
- `useMissionData` groups agents by aliases and display-name heuristics. Only
  explicit registry IDs are accepted by the canonical boundary.
- Legacy agent records not present in the canonical registry remain in
  `meta.unresolvedIds`; expanding the registry requires a deliberate taxonomy decision.
- Pipeline/workflow payloads vary between workflow definitions, workflow runs,
  content runs, and cron executions. `pipelines` and `contentRuns` are present but
  await a later dedicated contract before broad normalization.
- Output/deliverable metadata (preview URL, public URL, artifact type, approval
  relationship) needs a dedicated output contract.
- Costs that expose estimates, provider totals, or unattributed spend are not
  interchangeable with actual attributable cost. Missing actual cost remains `null`.
- Connection labels such as `updating` are transport/UI states, not canonical data
  modes. They belong in `systemHealth` once the telemetry contract is finalized.

## Migration constraint

The canonical adapter is a boundary-only layer. Existing hooks keep their current
polling, fallback, and rendering behavior until a later characterized migration.
