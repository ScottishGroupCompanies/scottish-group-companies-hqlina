# OperationsProvider migration map

Foundation 04 introduces the future application data owner without mounting it
or changing any existing runtime consumer.

## Canonical flow

```text
operationsApi.getSnapshot()
  -> normalizeOperationalSnapshot()
  -> immutable OperationsViewModel
  -> OperationsProvider
  -> useOperations() / useOperationsSelector()
  -> existing Foundation 02 selectors
```

`frontend/src/app` is the canonical location because the provider coordinates
transport, domain normalization, React lifecycle, and application-wide polling.
The API client remains in `src/api`; identity and normalization remain in
`src/domain`; the one explicit demo input remains in `src/fixtures`.

## Legacy source to provider capability

| Old source | Existing responsibility | Future OperationsProvider capability | Migration constraint |
| --- | --- | --- | --- |
| `hooks/useHQData.js` | 8-second multi-endpoint polling, ModernHQ state, derived counters | One provider poll, canonical model, Foundation 02 selectors | Do not migrate until snapshot adapters cover the endpoint-specific metrics and cost ledger fields. |
| `hooks/useMissionData.js` | Snapshot/team polling and Mission Control projections | `model`, `refresh`, registry selectors, connection/freshness state | Preserve visibility behavior and characterize its team alias expectations first. |
| `hooks/useOfficeData.js` | Same-origin polling with null-on-error behavior | Canonical reads and explicit normalized errors | Consumers must be changed to handle errors rather than silently receiving `null`. |
| `data/useHQViewModel.js` | Single poller, exponential backoff, demo switch, last-known-good state | Provider/store polling, explicit demo mode, memory-only last-known-good | Migrate only after visual HQ compatibility tests exist; its current normalized shape differs from OperationsViewModel. |
| `data/hqDataSource.js` | Multi-endpoint aggregation, normalization, legacy demo fixture | Operations API, domain boundary normalizer, canonical demo fixture | Workflow/counter endpoints need dedicated canonical contracts before removal. |
| Component-level polling | Page-specific fetch loops | One provider-owned loop plus selectors | Remove incrementally only after the provider is mounted at the future shell boundary. |

## Provider-owned state

- Canonical immutable `model`
- Configured `sourceMode`
- Lifecycle `status`: `initial_loading`, `refreshing`, `ready`, `stale`, `offline`
- `loading`, `connectionState`, and canonical `freshness`
- `lastSuccessfulRefreshAt`
- Memory-only `lastKnownGood`
- `refreshStatus` and normalized API `error`
- Failure count and current backoff interval for observability

Navigation, selected pages, view filters, Agent World animation, and control-plane
commands remain outside the provider.

## Last-known-good policy

A successful normalized model becomes the in-memory last-known-good value. A later
failure retains its operational collections, sets `sourceMode` and canonical mode
to `stale`, sets freshness to `STALE`, marks `isLastKnownGood`, preserves the last
successful refresh timestamp, and stores the error separately. `offline` is reserved
for the absence of any usable current or last-known-good model and therefore has
empty operational collections. Nothing is persisted to browser storage.

## Deferred decisions

- Whether future polling should use one aggregate snapshot or a server-composed
  endpoint that includes cost, telemetry, content, and Company Brain data.
- Whether endpoint adapters belong before or inside `normalizeOperationalSnapshot`.
- The exact shell boundary where the provider will eventually be mounted.
- Page-specific loading and partial-availability behavior once migration begins.
- Realtime transport remains deferred; this phase uses polling only.
