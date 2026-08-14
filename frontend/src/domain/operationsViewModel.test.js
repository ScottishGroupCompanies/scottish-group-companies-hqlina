import test from 'node:test';
import assert from 'node:assert/strict';

import { OPERATIONS_MODES } from './contracts.js';
import { normalizeOperationalSnapshot } from './normalizeSnapshot.js';
import {
  getAgentCostSummary,
  getAgentsByCompany,
  getAgentsByTeam,
  getAgentsNeedingAttention,
  getAutomationsByCompany,
  getCompanyCostSummary,
  getOfficialCompanies,
  getPendingApprovals,
  getRecentActivity,
  getSystemFreshness,
  getTasksByAgent,
  getTeamCostSummary,
  getTeamsByCompany,
  getWorkingAgents,
} from './selectors.js';

const NOW = '2026-08-12T12:05:00.000Z';

function sampleSnapshot(overrides = {}) {
  return {
    generatedAt: '2026-08-12T12:00:00.000Z',
    companies: [
      { id: 'ssg', status: 'Active' },
      { id: 'pfw', status: 'Active' },
    ],
    teams: [
      { id: 'ssg-content-seo', status: 'running' },
      { id: 'pfw-content-publishing', status: 'blocked' },
    ],
    agents: [
      { id: 'ssg-editorial-review-stage', status: 'in progress' },
      { id: 'pfw-seo-writer', status: 'needs attention' },
    ],
    tasks: [{
      id: 'task-1', companyId: 'ssg', teamId: 'ssg-content-seo',
      assigneeAgentId: 'ssg-editorial-review-stage', title: 'Review lesson', status: 'running',
    }],
    approvals: [{
      id: 'approval-1', companyId: 'ssg', teamId: 'ssg-classes',
      subjectId: 'task-1', subjectType: 'task', status: 'requested',
    }],
    automations: [{
      id: 'automation-1', companyId: 'ssg', teamId: 'ssg-classes',
      name: 'Lesson publisher', enabled: true, status: 'running',
    }],
    costs: [
      { id: 'cost-1', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-editorial-review-stage', actualCostUsd: 1.25, tokens: 100 },
      { id: 'cost-2', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-editorial-review-stage' },
    ],
    activity: [
      { id: 'activity-older', companyId: 'ssg', message: 'Older event', timestamp: '2026-08-12T11:00:00Z' },
      { id: 'activity-newer', companyId: 'ssg', message: 'Newer event', timestamp: '2026-08-12T11:30:00Z' },
    ],
    outputs: [{ id: 'output-1', companyId: 'ssg', title: 'Draft' }],
    ...overrides,
  };
}

function normalize(snapshot = sampleSnapshot(), options = {}) {
  return normalizeOperationalSnapshot(snapshot, { now: NOW, ...options });
}

test('model construction is deterministic, deeply immutable, and does not mutate input', () => {
  const input = sampleSnapshot();
  const before = structuredClone(input);
  const first = normalize(input);
  const second = normalize(input);

  assert.deepEqual(first, second);
  assert.deepEqual(input, before);
  assert.equal(Object.isFrozen(first), true);
  assert.equal(Object.isFrozen(first.meta), true);
  assert.equal(Object.isFrozen(first.agents), true);
  assert.equal(Object.isFrozen(first.agents[0]), true);
});

test('missing runtime collections become empty while registries remain separate', () => {
  const model = normalize({ generatedAt: '2026-08-12T12:00:00.000Z' });
  for (const name of ['organizations', 'companies', 'teams', 'agents', 'tasks', 'approvals', 'automations', 'pipelines', 'contentRuns', 'costs', 'activity', 'outputs']) {
    assert.deepEqual(model[name], []);
  }
  assert.equal(model.registries.companies.length, 3);
  assert.equal(model.registries.teams.some(team => team.id === 'ssg-classes'), true);
});

test('official companies exclude PFW and SSG Classes resolves underneath SSG', () => {
  const model = normalize();
  assert.deepEqual(getOfficialCompanies(model).map(company => company.id).sort(), ['shi', 'ssg', 'swt']);
  assert.equal(getOfficialCompanies(model).some(company => company.id === 'pfw'), false);
  assert.equal(model.companies.some(company => company.id === 'pfw'), false);
  assert.deepEqual(getTeamsByCompany(model, 'ssg').map(team => team.id), ['ssg-classes']);
});

test('relationship and state selectors use canonical explicit IDs', () => {
  const model = normalize();
  assert.deepEqual(getAgentsByCompany(model, 'ssg').map(agent => agent.id), ['ssg-editorial-review-stage']);
  assert.deepEqual(getAgentsByTeam(model, 'pfw-content-team').map(agent => agent.id), ['pfw-seo-writer']);
  assert.deepEqual(getWorkingAgents(model).map(agent => agent.id), ['ssg-editorial-review-stage']);
  assert.deepEqual(getAgentsNeedingAttention(model).map(agent => agent.id), ['pfw-seo-writer']);
  assert.deepEqual(getTasksByAgent(model, 'ssg-editorial-review-stage').map(task => task.id), ['task-1']);
  assert.deepEqual(getPendingApprovals(model).map(approval => approval.id), ['approval-1']);
  assert.deepEqual(getAutomationsByCompany(model, 'ssg').map(automation => automation.id), ['automation-1']);
});

test('cost selectors preserve unavailable cost instead of treating it as zero', () => {
  const model = normalize();
  for (const summary of [
    getCompanyCostSummary(model, 'ssg'),
    getTeamCostSummary(model, 'ssg-classes'),
    getAgentCostSummary(model, 'ssg-editorial-review-stage'),
  ]) {
    assert.equal(summary.actualCostUsd, 1.25);
    assert.equal(summary.recordCount, 2);
    assert.equal(summary.unavailableCostRecordCount, 1);
  }
  assert.equal(model.costs.find(record => record.id === 'cost-2').actualCostUsd, null);
  assert.equal(getCompanyCostSummary(model, 'swt').actualCostUsd, null);
});

test('recent activity is sorted without mutating canonical model order', () => {
  const model = normalize();
  const originalOrder = model.activity.map(event => event.id);
  assert.deepEqual(getRecentActivity(model, 1).map(event => event.id), ['activity-newer']);
  assert.deepEqual(model.activity.map(event => event.id), originalOrder);
});

test('freshness distinguishes live, stale, demo, and offline modes', () => {
  const live = normalize();
  const stale = normalize(sampleSnapshot({ generatedAt: '2026-08-12T11:30:00.000Z' }));
  const demo = normalize(sampleSnapshot({ mode: 'demo' }));
  const offline = normalize(sampleSnapshot({ mode: 'offline' }));

  assert.deepEqual([live.meta.mode, stale.meta.mode, demo.meta.mode, offline.meta.mode], ['live', 'stale', 'demo', 'offline']);
  assert.deepEqual([getSystemFreshness(live).status, getSystemFreshness(stale).status], ['LIVE', 'STALE']);
  assert.equal(getSystemFreshness(demo).status, 'DEMO');
  assert.notEqual(getSystemFreshness(demo).status, 'LIVE');
  assert.equal(getSystemFreshness(offline).status, 'OFFLINE');
});

test('offline mode fabricates no runtime state and can explicitly retain last-known-good', () => {
  const good = normalize();
  const offline = normalize(sampleSnapshot({ mode: OPERATIONS_MODES.OFFLINE }));
  assert.deepEqual(offline.agents, []);
  assert.deepEqual(offline.tasks, []);
  assert.deepEqual(offline.costs, []);

  const retained = normalize({ mode: 'offline' }, { lastKnownGood: good });
  assert.deepEqual(retained.agents, good.agents);
  assert.deepEqual(retained.tasks, good.tasks);
  assert.deepEqual(retained.costs, good.costs);
  assert.equal(retained.meta.mode, 'offline');
  assert.equal(retained.meta.isLastKnownGood, true);
  assert.equal(retained.meta.lastKnownGoodAt, good.meta.generatedAt);
});

test('unknown legacy IDs remain unresolved and are never arbitrarily assigned', () => {
  const model = normalize(sampleSnapshot({
    companies: [{ id: 'mystery-company', status: 'active' }],
    teams: [{ id: 'mystery-team', status: 'active' }],
    agents: [{ id: 'mystery-agent', status: 'working' }],
    tasks: [
      { id: 'mystery-task', companyId: 'mystery-company', teamId: 'mystery-team', title: 'Unknown' },
      { id: 'known-owner-unknown-team', companyId: 'ssg', teamId: 'mystery-team', title: 'Still unknown' },
    ],
    costs: [{ id: 'mystery-cost', companyId: 'mystery-company', actualCostUsd: 99 }],
  }));

  assert.deepEqual(model.companies, []);
  assert.deepEqual(model.teams, []);
  assert.deepEqual(model.agents, []);
  assert.deepEqual(model.tasks, []);
  assert.deepEqual(model.costs, []);
  assert.equal(model.meta.unresolvedIds.some(item => item.reason === 'unknown_owner'), true);
  assert.equal(model.meta.unresolvedIds.some(item => item.reason === 'unknown_team'), true);
});
