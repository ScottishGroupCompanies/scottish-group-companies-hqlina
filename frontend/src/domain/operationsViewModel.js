import {
  OPERATIONS_MODES,
  SNAPSHOT_FRESHNESS,
  defineOperationsViewModel,
} from './contracts.js';
import {
  AGENTS,
  COMPANIES,
  OPERATIONAL_SCOPES,
  ORGANIZATION,
  TEAMS,
} from './registry.js';

const COLLECTIONS = Object.freeze([
  'organizations',
  'companies',
  'teams',
  'agents',
  'tasks',
  'approvals',
  'automations',
  'pipelines',
  'contentRuns',
  'costs',
  'activity',
  'outputs',
]);

function modeFreshness(mode, freshnessStatus) {
  if (mode === OPERATIONS_MODES.DEMO) return 'DEMO';
  if (mode === OPERATIONS_MODES.OFFLINE) return 'OFFLINE';
  if (mode === OPERATIONS_MODES.STALE) return SNAPSHOT_FRESHNESS.STALE;
  return freshnessStatus === SNAPSHOT_FRESHNESS.STALE
    ? SNAPSHOT_FRESHNESS.STALE
    : SNAPSHOT_FRESHNESS.LIVE;
}

/**
 * Builds the immutable canonical frontend model from already-normalized data.
 * Legacy field interpretation belongs in normalizeSnapshot.js, not here.
 */
export function createOperationsViewModel(input = {}, options = {}) {
  const requestedMode = input.meta?.mode || options.mode || OPERATIONS_MODES.OFFLINE;
  const mode = Object.values(OPERATIONS_MODES).includes(requestedMode)
    ? requestedMode
    : OPERATIONS_MODES.OFFLINE;
  const lastKnownGood = options.lastKnownGood || null;
  const reuseLastKnownGood = mode === OPERATIONS_MODES.OFFLINE && Boolean(lastKnownGood);
  const acceptCurrentState = mode !== OPERATIONS_MODES.OFFLINE;

  const collections = Object.fromEntries(COLLECTIONS.map(name => [
    name,
    reuseLastKnownGood
      ? (lastKnownGood[name] || [])
      : (acceptCurrentState ? (input[name] || []) : []),
  ]));

  return defineOperationsViewModel({
    meta: {
      ...input.meta,
      mode,
      freshnessStatus: modeFreshness(mode, input.meta?.freshnessStatus),
      lastKnownGoodAt: reuseLastKnownGood
        ? (lastKnownGood.meta?.generatedAt || lastKnownGood.meta?.lastUpdatedAt || null)
        : (input.meta?.lastKnownGoodAt || null),
      isLastKnownGood: reuseLastKnownGood || input.meta?.isLastKnownGood === true,
    },
    registries: input.registries || {
      organizations: [ORGANIZATION],
      companies: COMPANIES,
      operationalScopes: OPERATIONAL_SCOPES,
      teams: TEAMS,
      agents: AGENTS,
    },
    ...collections,
    systemHealth: reuseLastKnownGood
      ? { ...(lastKnownGood.systemHealth || {}), connection: 'offline' }
      : (input.systemHealth || {}),
  });
}

export { COLLECTIONS as OPERATIONS_COLLECTIONS };
