import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { AGENT_KINDS } from '../domain/contracts.js';
import { normalizeOperationalSnapshot } from '../domain/normalizeSnapshot.js';
import {
  AGENT_WORLD_STATES,
  createAgentWorldModel,
  normalizeAgentWorldState,
  resolveAgentWorldZone,
  selectAgentWorldAgents,
} from './agentWorldModel.js';

function snapshot(overrides = {}) {
  const base = normalizeOperationalSnapshot({
    generatedAt: overrides.generatedAt || '2026-08-12T12:00:00.000Z',
    mode: overrides.mode,
  }, { now: new Date('2026-08-12T12:01:00.000Z') });
  if (base.meta.mode === 'offline') return base;
  const agents = overrides.agents || [
    { id: 'ssg-research-agent', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, teamId: 'ssg-classes', displayName: 'SSG Research Agent', kind: AGENT_KINDS.PIPELINE_WORKER, executable: true, status: 'working' },
    { id: 'swt-operations-agent', organizationId: 'sgc', companyId: 'swt', operationalScopeId: null, teamId: 'swt-operations', displayName: 'SWT Operations Agent', kind: AGENT_KINDS.PRIMARY, executable: true, status: 'idle' },
    { id: 'shi-content-agent', organizationId: 'sgc', companyId: 'shi', operationalScopeId: null, teamId: 'shi-content-team', displayName: 'SHI Content Agent', kind: AGENT_KINDS.PRIMARY, executable: true, status: 'blocked' },
    { id: 'pfw-seo-writer', organizationId: null, companyId: null, operationalScopeId: 'pfw', teamId: 'pfw-content-team', displayName: 'PFW SEO Writer', kind: AGENT_KINDS.PIPELINE_WORKER, executable: true, status: 'waiting_approval' },
    { id: 'ssg-editorial-review-stage', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, teamId: 'ssg-classes', displayName: 'Editorial Review', kind: AGENT_KINDS.WORKFLOW_STAGE, executable: false, status: 'working' },
  ];
  return {
    ...base,
    registries: { ...base.registries, agents },
    agents,
    tasks: overrides.tasks || [{ id: 'task-1', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, teamId: 'ssg-classes', assigneeAgentId: 'ssg-research-agent', title: 'Prepare article', status: 'working', taskType: 'research', workflowStage: 'research' }],
    approvals: overrides.approvals || [{ id: 'approval-1', organizationId: null, companyId: null, operationalScopeId: 'pfw', teamId: 'pfw-content-team', subjectType: 'task', subjectId: 'task-pfw', status: 'pending', requestedByAgentId: 'pfw-seo-writer' }],
    costs: overrides.costs || [
      { id: 'cost-1', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, teamId: 'ssg-classes', agentId: 'ssg-research-agent', actualCostUsd: 1.25 },
      { id: 'cost-2', organizationId: 'sgc', companyId: 'swt', operationalScopeId: null, teamId: 'swt-operations', agentId: 'swt-operations-agent', actualCostUsd: null },
    ],
    activity: overrides.activity || [{ id: 'activity-1', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, teamId: 'ssg-classes', agentId: 'ssg-research-agent', eventType: 'task_started', message: 'Started work', status: 'working', occurredAt: '2026-08-12T11:59:00.000Z' }],
  };
}

test('known operational statuses normalize deterministically', () => {
  assert.equal(normalizeAgentWorldState('RUNNING'), AGENT_WORLD_STATES.WORKING);
  assert.equal(normalizeAgentWorldState('awaiting approval'), AGENT_WORLD_STATES.WAITING_APPROVAL);
  assert.equal(normalizeAgentWorldState('error'), AGENT_WORLD_STATES.FAILED);
  assert.equal(normalizeAgentWorldState('not-a-state'), AGENT_WORLD_STATES.UNKNOWN);
});

test('model construction is deterministic and does not mutate input', () => {
  const input = snapshot();
  const before = JSON.stringify(input);
  assert.deepEqual(createAgentWorldModel(input), createAgentWorldModel(input));
  assert.equal(JSON.stringify(input), before);
});

test('only executable agents enter Agent World', () => {
  const world = createAgentWorldModel(snapshot());
  assert.deepEqual(world.agents.map(agent => agent.id).sort(), ['pfw-seo-writer', 'shi-content-agent', 'ssg-research-agent', 'swt-operations-agent']);
});

test('official company agents use explicit company zones', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(world.agents.find(agent => agent.id === 'ssg-research-agent').zoneId, 'ssg');
  assert.equal(world.agents.find(agent => agent.id === 'swt-operations-agent').zoneId, 'swt');
});

test('waiting approval and attention states use operational rooms', () => {
  assert.equal(resolveAgentWorldZone({ companyId: 'ssg' }, AGENT_WORLD_STATES.WAITING_APPROVAL), 'approval-room');
  assert.equal(resolveAgentWorldZone({ companyId: 'shi' }, AGENT_WORLD_STATES.BLOCKED), 'troubleshooting');
  assert.equal(resolveAgentWorldZone({ companyId: 'shi' }, AGENT_WORLD_STATES.FAILED), 'troubleshooting');
});

test('PFW always resolves to the separate compatibility lab', () => {
  assert.equal(resolveAgentWorldZone({ operationalScopeId: 'pfw' }, AGENT_WORLD_STATES.WAITING_APPROVAL), 'pfw-compatibility-lab');
  assert.equal(createAgentWorldModel(snapshot()).compatibilityAgents[0].companyId, null);
});

test('task, approval, activity, and cost context are joined by stable IDs', () => {
  const world = createAgentWorldModel(snapshot());
  const ssg = world.agents.find(agent => agent.id === 'ssg-research-agent');
  const pfw = world.agents.find(agent => agent.id === 'pfw-seo-writer');
  assert.equal(ssg.task.id, 'task-1');
  assert.equal(ssg.lastActivity.id, 'activity-1');
  assert.equal(ssg.cost.actualCostUsd, 1.25);
  assert.equal(pfw.approval.id, 'approval-1');
});

test('missing cost remains unavailable and known zero remains zero', () => {
  const world = createAgentWorldModel(snapshot({
    costs: [
      { id: 'cost-null', companyId: 'swt', teamId: 'swt-operations', agentId: 'swt-operations-agent', actualCostUsd: null },
      { id: 'cost-zero', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-research-agent', actualCostUsd: 0 },
    ],
  }));
  assert.equal(world.agents.find(agent => agent.id === 'swt-operations-agent').cost.actualCostUsd, null);
  assert.equal(world.agents.find(agent => agent.id === 'ssg-research-agent').cost.actualCostUsd, 0);
});

test('company and status filters preserve official taxonomy', () => {
  const world = createAgentWorldModel(snapshot());
  assert.deepEqual(selectAgentWorldAgents(world, { companyId: 'ssg' }).map(agent => agent.id), ['ssg-research-agent']);
  assert.deepEqual(selectAgentWorldAgents(world, { status: 'blocked' }).map(agent => agent.id), ['shi-content-agent']);
});

test('compatibility data is opt-in and never enters official totals', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(world.summary.officialAgentCount, 3);
  assert.equal(world.summary.compatibilityAgentCount, 1);
  assert.equal(selectAgentWorldAgents(world).some(agent => agent.compatibility), false);
  assert.equal(selectAgentWorldAgents(world, { showCompatibility: true }).some(agent => agent.compatibility), true);
});

test('offline mode contains no fabricated operational records', () => {
  const world = createAgentWorldModel(normalizeOperationalSnapshot({ mode: 'offline' }));
  assert.deepEqual(world.agents, []);
  assert.equal(world.summary.officialAgentCount, null);
});

test('stale and demo modes remain explicit and queryable', () => {
  const stale = createAgentWorldModel(snapshot({ generatedAt: '2026-08-12T11:30:00.000Z' }));
  const demo = createAgentWorldModel(snapshot({ mode: 'demo' }));
  assert.equal(stale.meta.mode, 'stale');
  assert.equal(stale.agents.length, 4);
  assert.equal(demo.meta.mode, 'demo');
  assert.notEqual(demo.meta.mode, 'live');
});

test('unknown ownership is surfaced and never assigned to an arbitrary zone', () => {
  const unknownAgent = { ...snapshot().registries.agents.find(agent => agent.id === 'ssg-research-agent'), id: 'unknown-owner', organizationId: 'external', companyId: null, teamId: 'external-team' };
  const model = {
    ...snapshot(),
    agents: [unknownAgent],
    registries: { ...snapshot().registries, agents: [unknownAgent] },
  };
  const world = createAgentWorldModel(model);
  assert.equal(world.agents[0].zoneId, null);
  assert.equal(world.agents[0].unresolvedOwnership, true);
});

test('returned world data is immutable', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(Object.isFrozen(world), true);
  assert.equal(Object.isFrozen(world.agents[0].cost), true);
  assert.throws(() => world.agents.push({}), TypeError);
});

test('SSG Classes resolves inside Scottish Stained Glass', () => {
  const agent = createAgentWorldModel(snapshot()).agents.find(item => item.id === 'ssg-research-agent');
  assert.equal(agent.teamId, 'ssg-classes');
  assert.equal(agent.companyId, 'ssg');
});

test('idle maps to the home company area', () => {
  const agent = createAgentWorldModel(snapshot()).agents.find(item => item.id === 'swt-operations-agent');
  assert.equal(agent.spatialState, 'idle');
  assert.equal(agent.zoneId, 'swt');
});

test('blocked agent is included in attention items', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(world.attentionItems.some(item => item.agentId === 'shi-content-agent' && item.zoneId === 'troubleshooting'), true);
});

test('failed status remains distinct from blocked', () => {
  assert.equal(normalizeAgentWorldState('failed'), 'failed');
  assert.notEqual(normalizeAgentWorldState('failed'), normalizeAgentWorldState('blocked'));
});

test('scheduled status remains explicit and does not become working', () => {
  assert.equal(normalizeAgentWorldState('scheduled'), 'scheduled');
  assert.notEqual(normalizeAgentWorldState('scheduled'), 'working');
});

test('world model contains static stations separate from agents', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(world.stations.some(station => station.id === 'approval-room-station'), true);
  assert.equal(world.agents[0].stationId.endsWith('-station'), true);
});

test('summary reports idle, blocked, and failed independently', () => {
  const world = createAgentWorldModel(snapshot());
  assert.equal(world.summary.idleCount, 1);
  assert.equal(world.summary.blockedCount, 1);
  assert.equal(world.summary.failedCount, 0);
  assert.equal(world.summary.workingCount, 1);
  assert.equal(world.summary.waitingApprovalCount, 0);
});

test('Agent World view performs no direct network calls', () => {
  const source = readFileSync(new URL('../views/AgentWorldView.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /\bfetch\s*\(|operationsApi|httpClient|\/api\//);
  assert.match(source, /useOperations\(\)/);
});

test('legacy shell polling is paused while Agent World is active', () => {
  const source = readFileSync(new URL('../shell/ModernHQ.jsx', import.meta.url), 'utf8');
  assert.match(source, /useHQData\(\{ enabled: section !== 'agent-world' \}\)/);
});

test('application mounts exactly one OperationsProvider', () => {
  const source = readFileSync(new URL('../main.jsx', import.meta.url), 'utf8');
  assert.equal((source.match(/<OperationsProvider\b/g) || []).length, 1);
});

test('visible navigation includes Agent World and excludes AI Headquarters', () => {
  const source = readFileSync(new URL('../shell/Shell.jsx', import.meta.url), 'utf8');
  assert.match(source, /id: 'agent-world'.*label: 'Agent World'/);
  assert.doesNotMatch(source, /label: 'AI Headquarters'/);
});
