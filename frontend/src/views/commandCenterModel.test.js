import test from 'node:test';
import assert from 'node:assert/strict';

import {
  AGENT_KINDS,
  defineActivityEvent,
  defineAgent,
  defineApproval,
  defineAutomation,
  defineCostRecord,
  defineTask,
} from '../domain/contracts.js';
import { createOperationsViewModel } from '../domain/operationsViewModel.js';
import { AGENTS, COMPANIES, OPERATIONAL_SCOPES, ORGANIZATION, TEAMS } from '../domain/registry.js';
import { buildCommandCenterModel, formatCanonicalCost } from './commandCenterModel.js';

const owner = { organizationId: 'sgc', companyId: 'ssg' };

function canonicalModel(overrides = {}) {
  return createOperationsViewModel({
    meta: {
      mode: 'live',
      freshnessStatus: 'LIVE',
      generatedAt: '2026-08-12T12:00:00Z',
      lastUpdatedAt: '2026-08-12T12:00:00Z',
    },
    registries: {
      organizations: [ORGANIZATION],
      companies: COMPANIES,
      operationalScopes: OPERATIONAL_SCOPES,
      teams: TEAMS,
      agents: AGENTS,
    },
    agents: [
      defineAgent({ id: 'ssg-worker-test', ...owner, teamId: 'ssg-classes', displayName: 'SSG Worker', kind: AGENT_KINDS.PIPELINE_WORKER, status: 'working' }),
      defineAgent({ id: 'ssg-attention-test', ...owner, teamId: 'ssg-classes', displayName: 'SSG Attention', kind: AGENT_KINDS.PIPELINE_WORKER, status: 'blocked' }),
      defineAgent({ id: 'pfw-worker-test', operationalScopeId: 'pfw', teamId: 'pfw-content-team', displayName: 'PFW Worker', kind: AGENT_KINDS.PIPELINE_WORKER, status: 'working' }),
    ],
    tasks: [defineTask({ id: 'ssg-task', ...owner, teamId: 'ssg-classes', assigneeAgentId: 'ssg-worker-test', title: 'SSG Classes task', status: 'working' })],
    approvals: [defineApproval({ id: 'ssg-approval', ...owner, teamId: 'ssg-classes', subjectType: 'task', subjectId: 'ssg-task', status: 'pending' })],
    automations: [
      defineAutomation({ id: 'ssg-automation', ...owner, teamId: 'ssg-classes', displayName: 'SSG Automation', enabled: true, status: 'failed' }),
      defineAutomation({ id: 'pfw-automation', operationalScopeId: 'pfw', teamId: 'pfw-content-team', displayName: 'PFW Automation', enabled: true, status: 'failed' }),
    ],
    costs: [
      defineCostRecord({ id: 'ssg-null-cost', ...owner, teamId: 'ssg-classes', actualCostUsd: null }),
      defineCostRecord({ id: 'pfw-cost', operationalScopeId: 'pfw', teamId: 'pfw-content-team', actualCostUsd: 99 }),
    ],
    activity: [
      defineActivityEvent({ id: 'ssg-classes-activity', ...owner, teamId: 'ssg-classes', eventType: 'task_started', message: 'SSG Classes work', occurredAt: '2026-08-12T11:00:00Z' }),
      defineActivityEvent({ id: 'unknown-activity', eventType: 'observed', message: 'Unknown owner', occurredAt: '2026-08-12T11:30:00Z' }),
    ],
    ...overrides,
  });
}

const liveState = Object.freeze({
  status: 'ready', sourceMode: 'live', connectionState: 'live', freshness: 'LIVE',
  lastSuccessfulRefreshAt: '2026-08-12T12:05:00Z', error: null,
});

test('Command Center derives its executive model from canonical OperationsViewModel', () => {
  const view = buildCommandCenterModel(canonicalModel(), 'ssg', liveState);
  assert.equal(view.available, true);
  assert.deepEqual(view.agents.map(item => item.id).sort(), ['ssg-attention-test', 'ssg-worker-test']);
  assert.deepEqual(view.tasks.map(item => item.id), ['ssg-task']);
  assert.deepEqual(view.automations.map(item => item.id), ['ssg-automation']);
});

test('official company filter excludes PFW and exposes only SSG, SWT, SHI', () => {
  const view = buildCommandCenterModel(canonicalModel(), 'all', liveState);
  assert.deepEqual(view.officialCompanies.map(company => company.id).sort(), ['shi', 'ssg', 'swt']);
  assert.equal(view.agents.some(agent => agent.id === 'pfw-worker-test'), false);
  assert.equal(view.automations.some(item => item.id === 'pfw-automation'), false);
});

test('SSG Classes activity and tasks roll up under canonical SSG ownership', () => {
  const view = buildCommandCenterModel(canonicalModel(), 'ssg', liveState);
  assert.deepEqual(view.activity.map(item => item.id), ['ssg-classes-activity']);
  assert.deepEqual(view.tasks.map(item => item.id), ['ssg-task']);
});

test('working, attention, pending approval, and automation exception counts use selectors', () => {
  const view = buildCommandCenterModel(canonicalModel(), 'ssg', liveState);
  assert.equal(view.workingAgents.length, 1);
  assert.equal(view.attentionAgents.length, 1);
  assert.equal(view.pendingApprovals.length, 1);
  assert.equal(view.attentionItems.length, 2);
  assert.equal(view.automationExceptions.length, 1);
});

test('unavailable actual cost is never formatted as zero and PFW is excluded', () => {
  const view = buildCommandCenterModel(canonicalModel(), 'all', liveState);
  assert.equal(view.costs.actualCostUsd, null);
  assert.equal(formatCanonicalCost(view.costs.actualCostUsd), 'Unavailable');
  assert.notEqual(view.costs.actualCostUsd, 99);
});

test('known zero actual cost is a legitimate rendered value', () => {
  const model = canonicalModel({
    costs: [defineCostRecord({ id: 'zero-cost', ...owner, teamId: 'ssg-classes', actualCostUsd: 0 })],
  });
  const view = buildCommandCenterModel(model, 'ssg', liveState);
  assert.equal(view.costs.actualCostUsd, 0);
  assert.equal(formatCanonicalCost(view.costs.actualCostUsd), '$0.00');
});

test('stale state keeps last-known-good operational data visible and never reports live', () => {
  const model = canonicalModel({ meta: {
    mode: 'stale', freshnessStatus: 'STALE', generatedAt: '2026-08-12T12:00:00Z',
    lastKnownGoodAt: '2026-08-12T12:00:00Z', isLastKnownGood: true,
  } });
  const view = buildCommandCenterModel(model, 'ssg', {
    ...liveState, status: 'stale', sourceMode: 'stale', connectionState: 'stale', freshness: 'STALE',
  });
  assert.equal(view.available, true);
  assert.equal(view.workingAgents.length, 1);
  assert.equal(view.freshness.mode, 'stale');
  assert.equal(view.freshness.status, 'STALE');
  assert.notEqual(view.freshness.mode, 'live');
});

test('offline state marks metrics unavailable and contains no fabricated records', () => {
  const model = canonicalModel({
    meta: { mode: 'offline', freshnessStatus: 'OFFLINE' },
    agents: [], tasks: [], approvals: [], automations: [], costs: [], activity: [],
  });
  const view = buildCommandCenterModel(model, 'all', {
    status: 'offline', sourceMode: 'offline', connectionState: 'offline', freshness: 'OFFLINE',
  });
  assert.equal(view.available, false);
  for (const name of ['agents', 'tasks', 'pendingApprovals', 'automations', 'activity']) assert.deepEqual(view[name], []);
  assert.equal(view.costs.actualCostUsd, null);
});

test('demo mode is explicit and remains queryable through the canonical model', () => {
  const model = canonicalModel({ meta: { mode: 'demo', freshnessStatus: 'DEMO' } });
  const view = buildCommandCenterModel(model, 'ssg', {
    ...liveState, sourceMode: 'demo', connectionState: 'demo', freshness: 'DEMO',
  });
  assert.equal(view.available, true);
  assert.equal(view.freshness.mode, 'demo');
  assert.equal(view.freshness.status, 'DEMO');
});

test('company filtering does not mutate OperationsViewModel', () => {
  const model = canonicalModel();
  const before = structuredClone(model);
  buildCommandCenterModel(model, 'ssg', liveState);
  buildCommandCenterModel(model, 'all', liveState);
  assert.deepEqual(model, before);
  assert.equal(Object.isFrozen(model), true);
});

test('unknown company scope and unknown owner IDs are never silently attributed', () => {
  const model = canonicalModel();
  const unknownScope = buildCommandCenterModel(model, 'mystery-company', liveState);
  assert.equal(unknownScope.scopeValid, false);
  assert.deepEqual(unknownScope.agents, []);
  const ssg = buildCommandCenterModel(model, 'ssg', liveState);
  assert.equal(ssg.activity.some(item => item.id === 'unknown-activity'), false);
});

test('optional empty collections produce a stable executive model', () => {
  const model = canonicalModel({ agents: [], tasks: [], approvals: [], automations: [], costs: [], activity: [] });
  const view = buildCommandCenterModel(model, 'all', liveState);
  assert.equal(view.available, true);
  assert.equal(view.workingAgents.length, 0);
  assert.equal(view.attentionItems.length, 0);
  assert.equal(view.costs.actualCostUsd, null);
});
