import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';

import { API_ERROR_CATEGORIES, ApiError } from '../api/apiErrors.js';
import { OPERATIONS_MODES } from '../domain/contracts.js';
import { getOfficialCompanies } from '../domain/selectors.js';
import { DEMO_OPERATIONAL_SNAPSHOT } from '../fixtures/demoOperationalSnapshot.js';
import { OperationsProvider, useOperations, useOperationsSelector } from './OperationsProvider.js';
import { PROVIDER_STATUSES, createOperationsStore } from './operationsStore.js';

const NOW = '2026-08-12T12:05:00.000Z';

function snapshot(overrides = {}) {
  return {
    generatedAt: '2026-08-12T12:00:00.000Z',
    companies: [{ id: 'ssg', status: 'active' }],
    teams: [{ id: 'ssg-classes', status: 'active' }],
    agents: [{ id: 'ssg-editorial-review-stage', status: 'working' }],
    tasks: [{
      id: 'task-1', companyId: 'ssg', teamId: 'ssg-classes',
      assigneeAgentId: 'ssg-editorial-review-stage', title: 'Review', status: 'working',
    }],
    costs: [{
      id: 'cost-1', companyId: 'ssg', teamId: 'ssg-classes',
      agentId: 'ssg-editorial-review-stage', actualCostUsd: null,
    }],
    ...overrides,
  };
}

function storeFor(api, options = {}) {
  return createOperationsStore({ api, now: () => new Date(NOW), pollIntervalMs: 0, ...options });
}

function unavailable(message = 'unavailable') {
  return new ApiError(message, { category: API_ERROR_CATEGORIES.UNAVAILABLE, endpoint: '/hq/snapshot' });
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

test('successful initial load creates the canonical OperationsViewModel', async () => {
  const store = storeFor({ getSnapshot: async () => snapshot() });
  const model = await store.refresh();
  const state = store.getState();

  assert.equal(state.status, PROVIDER_STATUSES.READY);
  assert.equal(state.connectionState, 'live');
  assert.equal(state.freshness, 'LIVE');
  assert.equal(state.error, null);
  assert.equal(state.lastSuccessfulRefreshAt, NOW);
  assert.equal(model.meta.schemaVersion, '2.0');
  assert.equal(model.agents[0].id, 'ssg-editorial-review-stage');
  assert.equal(Object.isFrozen(model), true);
});

test('provider normalization does not mutate API input', async () => {
  const input = snapshot();
  const before = structuredClone(input);
  const store = storeFor({ getSnapshot: async () => input });
  await store.refresh();
  assert.deepEqual(input, before);
});

test('failed initial load produces explicit empty offline state', async () => {
  const store = storeFor({ getSnapshot: async () => { throw unavailable(); } });
  await assert.rejects(store.refresh());
  const state = store.getState();

  assert.equal(state.status, PROVIDER_STATUSES.OFFLINE);
  assert.equal(state.connectionState, 'offline');
  assert.equal(state.freshness, 'OFFLINE');
  assert.equal(state.error.category, API_ERROR_CATEGORIES.UNAVAILABLE);
  for (const name of ['agents', 'tasks', 'costs', 'automations']) assert.deepEqual(state.model[name], []);
});

test('an unusable successful response cannot masquerade as ready', async () => {
  const store = storeFor({ getSnapshot: async () => null });
  await assert.rejects(store.refresh(), error => error.category === API_ERROR_CATEGORIES.INVALID_RESPONSE);
  assert.equal(store.getState().status, PROVIDER_STATUSES.OFFLINE);
  assert.deepEqual(store.getState().model.agents, []);
});

test('successful live load followed by failure preserves queryable last-known-good as stale', async () => {
  let fail = false;
  const store = storeFor({
    getSnapshot: async () => {
      if (fail) throw unavailable('refresh failed');
      return snapshot();
    },
  });
  await store.refresh();
  const good = store.getState().model;
  const lastSuccessfulRefreshAt = store.getState().lastSuccessfulRefreshAt;
  assert.equal(store.getState().sourceMode, 'live');
  assert.equal(good.meta.mode, 'live');
  assert.equal(good.meta.freshnessStatus, 'LIVE');
  fail = true;
  await assert.rejects(store.refresh());
  const state = store.getState();

  assert.equal(state.status, PROVIDER_STATUSES.STALE);
  assert.equal(state.sourceMode, 'stale');
  assert.equal(state.connectionState, 'stale');
  assert.equal(state.model.meta.mode, 'stale');
  assert.equal(state.model.meta.freshnessStatus, 'STALE');
  assert.notEqual(state.model.meta.freshnessStatus, 'LIVE');
  assert.equal(state.model.meta.isLastKnownGood, true);
  assert.deepEqual(state.model.agents, good.agents);
  assert.deepEqual(state.model.tasks, good.tasks);
  assert.deepEqual(state.model.costs, good.costs);
  assert.equal(state.model.agents[0].id, 'ssg-editorial-review-stage');
  assert.deepEqual(state.lastKnownGood, good);
  assert.equal(state.lastSuccessfulRefreshAt, lastSuccessfulRefreshAt);
  assert.equal(state.error.category, API_ERROR_CATEGORIES.UNAVAILABLE);
});

test('successful refresh after stale returns to live and clears the error', async () => {
  let attempt = 0;
  const store = storeFor({
    getSnapshot: async () => {
      attempt += 1;
      if (attempt === 2) throw unavailable();
      return snapshot();
    },
  });
  await store.refresh();
  await assert.rejects(store.refresh());
  assert.equal(store.getState().status, PROVIDER_STATUSES.STALE);
  await store.refresh();
  assert.equal(store.getState().error, null);
  assert.equal(store.getState().refreshStatus, 'idle');
  assert.equal(store.getState().status, PROVIDER_STATUSES.READY);
  assert.equal(store.getState().sourceMode, 'live');
  assert.equal(store.getState().model.meta.mode, 'live');
  assert.equal(store.getState().model.meta.freshnessStatus, 'LIVE');
  assert.equal(store.getState().model.meta.isLastKnownGood, false);
});

test('demo mode uses the canonical fixture and cannot report live', async () => {
  let apiCalls = 0;
  const store = storeFor(
    { getSnapshot: async () => { apiCalls += 1; return snapshot(); } },
    { mode: OPERATIONS_MODES.DEMO, demoSnapshot: DEMO_OPERATIONAL_SNAPSHOT },
  );
  await store.refresh();
  const state = store.getState();

  assert.equal(apiCalls, 0);
  assert.equal(state.sourceMode, 'demo');
  assert.equal(state.connectionState, 'demo');
  assert.equal(state.model.meta.mode, 'demo');
  assert.equal(state.model.meta.freshnessStatus, 'DEMO');
  assert.notEqual(state.model.meta.freshnessStatus, 'LIVE');
  assert.equal(state.model.tasks[0].id.startsWith('demo-'), true);
});

test('explicit stale source mode remains stale in provider and model state', async () => {
  const store = storeFor(
    { getSnapshot: async () => snapshot() },
    { mode: OPERATIONS_MODES.STALE },
  );
  await store.refresh();
  assert.equal(store.getState().status, PROVIDER_STATUSES.STALE);
  assert.equal(store.getState().connectionState, 'stale');
  assert.equal(store.getState().model.meta.mode, 'stale');
  assert.equal(store.getState().model.meta.freshnessStatus, 'STALE');
});

test('explicit offline mode performs no request and fabricates no records', async () => {
  let calls = 0;
  const store = storeFor(
    { getSnapshot: async () => { calls += 1; return snapshot(); } },
    { mode: OPERATIONS_MODES.OFFLINE },
  );
  await store.start();
  assert.equal(calls, 0);
  assert.equal(store.getState().status, PROVIDER_STATUSES.OFFLINE);
  for (const name of ['agents', 'tasks', 'costs', 'automations']) assert.deepEqual(store.getState().model[name], []);
});

test('manual refresh invokes the injected API each time', async () => {
  let calls = 0;
  const store = storeFor({ getSnapshot: async () => { calls += 1; return snapshot(); } });
  await store.refresh();
  await store.refresh();
  assert.equal(calls, 2);
});

test('overlapping refresh calls share one request', async () => {
  const pending = deferred();
  let calls = 0;
  const store = storeFor({ getSnapshot: async () => { calls += 1; return pending.promise; } });
  const first = store.refresh();
  const second = store.refresh();
  assert.equal(calls, 1);
  pending.resolve(snapshot());
  await Promise.all([first, second]);
  assert.equal(calls, 1);
});

test('an older superseded request cannot overwrite a newer result', async () => {
  const first = deferred();
  const second = deferred();
  let calls = 0;
  const store = storeFor({
    getSnapshot: async () => {
      calls += 1;
      return calls === 1 ? first.promise : second.promise;
    },
  });
  const older = store.refresh();
  const newer = store.refresh({ supersede: true });
  second.resolve(snapshot({ tasks: [{ id: 'newer', companyId: 'ssg', teamId: 'ssg-classes', title: 'Newer' }] }));
  await newer;
  first.resolve(snapshot({ tasks: [{ id: 'older', companyId: 'ssg', teamId: 'ssg-classes', title: 'Older' }] }));
  await older;
  assert.deepEqual(store.getState().model.tasks.map(task => task.id), ['newer']);
});

test('stop aborts the active request without applying unmounted state updates', async () => {
  let observedSignal;
  const api = {
    getSnapshot: ({ signal }) => {
      observedSignal = signal;
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
      });
    },
  };
  const store = storeFor(api);
  const before = store.getState();
  const starting = store.start();
  store.stop();
  await starting;
  assert.equal(observedSignal.aborted, true);
  assert.equal(store.getState().error, before.error);
  assert.equal(store.getState().status, PROVIDER_STATUSES.INITIAL_LOADING);
});

test('backoff grows after failures and resets after success', async () => {
  let attempt = 0;
  const store = createOperationsStore({
    api: { getSnapshot: async () => {
      attempt += 1;
      if (attempt <= 2) throw unavailable();
      return snapshot();
    } },
    now: () => new Date(NOW),
    pollIntervalMs: 100,
    maxBackoffMs: 1_000,
  });
  await assert.rejects(store.refresh());
  assert.equal(store.getState().backoffMs, 200);
  await assert.rejects(store.refresh());
  assert.equal(store.getState().backoffMs, 400);
  await store.refresh();
  assert.equal(store.getState().backoffMs, 100);
  assert.equal(store.getState().failureCount, 0);
});

test('polling maintains one timer and does not overlap a pending poll', async () => {
  const scheduled = [];
  const second = deferred();
  let calls = 0;
  const store = createOperationsStore({
    api: { getSnapshot: async () => {
      calls += 1;
      return calls === 1 ? snapshot() : second.promise;
    } },
    now: () => new Date(NOW),
    pollIntervalMs: 100,
    setTimer: (callback, delay) => {
      const timer = { callback, delay, cleared: false };
      scheduled.push(timer);
      return timer;
    },
    clearTimer: timer => { timer.cleared = true; },
    documentRef: null,
  });
  await store.start();
  assert.equal(scheduled.filter(timer => !timer.cleared).length, 1);
  scheduled.at(-1).cleared = true;
  scheduled.at(-1).callback();
  assert.equal(calls, 2);
  store.refresh();
  assert.equal(calls, 2);
  second.resolve(snapshot());
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(scheduled.filter(timer => !timer.cleared).length, 1);
  store.stop();
});

test('unknown identities remain unresolved and costs retain null semantics', async () => {
  const store = storeFor({ getSnapshot: async () => snapshot({
    agents: [{ id: 'unknown-agent', status: 'working' }],
    tasks: [{ id: 'unknown-task', companyId: 'unknown-company', teamId: 'unknown-team', title: 'Unknown' }],
    costs: [{ id: 'unknown-cost', companyId: 'unknown-company', actualCostUsd: 10 }, {
      id: 'known-null-cost', companyId: 'ssg', teamId: 'ssg-classes', actualCostUsd: null,
    }],
  }) });
  await store.refresh();
  const model = store.getState().model;
  assert.deepEqual(model.agents, []);
  assert.deepEqual(model.tasks, []);
  assert.equal(model.meta.unresolvedIds.some(item => item.reason === 'unknown_owner'), true);
  assert.equal(model.costs.length, 1);
  assert.equal(model.costs[0].actualCostUsd, null);
});

test('useOperations fails clearly outside OperationsProvider', () => {
  function OutsideProbe() {
    useOperations();
    return null;
  }
  assert.throws(
    () => renderToString(createElement(OutsideProbe)),
    /useOperations must be used inside OperationsProvider/,
  );
});

test('useOperationsSelector receives the canonical model and validates input', () => {
  function SelectorProbe() {
    const companies = useOperationsSelector(getOfficialCompanies);
    return createElement('span', null, String(companies.length));
  }
  const rendered = renderToString(createElement(
    OperationsProvider,
    { mode: OPERATIONS_MODES.OFFLINE },
    createElement(SelectorProbe),
  ));
  assert.match(rendered, />3<\/span>/);

  function InvalidProbe() {
    useOperationsSelector(null);
    return null;
  }
  assert.throws(
    () => renderToString(createElement(OperationsProvider, { mode: 'offline' }, createElement(InvalidProbe))),
    /requires a selector function/,
  );
});
