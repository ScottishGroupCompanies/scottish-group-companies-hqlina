# Command Center canonical migration

## Previous input contract

`ModernHQ` supplied `CommandCenterView` from the legacy `useHQData` hook with:

- `agents`, `tasks`, `activity`, `approvals`, `automation`, and `companies`
- `usage`, `cronHealth`, `outputs`, and `tasksByDay`
- `apiOnline`, `dbAvailable`, and `lastPoll`
- `refresh`, `onNavigate`, and `onSelectAgent`

The view interpreted several legacy response envelopes, inferred company ownership
from brand/company strings and agent ID substrings, calculated statuses locally,
and treated transport/database flags as its connection model.

## Canonical input flow

The Command Center route now mounts one `OperationsProvider`. The view reads the
provider state through `useOperations()` and derives its presentation through
`useOperationsSelector()` plus Foundation 02 selectors. Its only props are UI
callbacks: `onNavigate` and `onSelectAgent`.

```text
operationsApi -> OperationsProvider -> OperationsViewModel
              -> canonical selectors -> CommandCenterView
```

The provider is mounted around the Command Center route only. This is the narrowest
safe location and avoids changing polling or data behavior for any other page.
`main.jsx`, global navigation, and the shell hierarchy remain unchanged.

## Company scope

The local scope value is either `all` or one canonical official company ID:
`ssg`, `swt`, or `shi`. Registry ownership IDs drive every rollup. PFW is excluded
from official totals, SSG Classes records carry `companyId: ssg`, and unknown IDs
remain unscoped rather than being inferred from strings.

## Compatibility bridge

Selecting an agent temporarily maps canonical `id`, `displayName`, and `status` to
the legacy inspector's `profile_id`, `display_name`, and `current_status` fields.
This is the only compatibility bridge. It must be removed when the Agents page and
inspector migrate to `OperationsViewModel`.

No legacy metric or data collection is passed into Command Center. Unsupported
cron-source detail, provider-specific usage summaries, task current-detail fields,
and partial endpoint metrics render as unavailable instead of being fabricated.

## Preserved behavior and deferred debt

- Navigation configuration is unchanged. Presentation-safe routing currently does
  not expose `command-center`; changing that is deliberately outside this phase.
- The legacy `useHQData` poll continues because the rest of ModernHQ still uses it.
  When Command Center is eventually exposed, its route-scoped provider adds one
  snapshot poll while mounted.
- Detailed task names for an agent, richer automation telemetry, and provider cost
  breakdowns await canonical contracts or broader endpoint composition.
