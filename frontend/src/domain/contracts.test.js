import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import {
  AGENT_KINDS,
  SNAPSHOT_FRESHNESS,
  defineAgent,
  defineCostRecord,
  isExecutableAgentKind,
} from './contracts.js';
import {
  AGENTS,
  COMPANIES,
  OPERATIONAL_SCOPES,
  ORGANIZATION,
  TEAMS,
  normalizeLegacyCompanyId,
  normalizeLegacyOperationalScopeId,
  normalizeLegacyTeamId,
  validateRegistry,
} from './registry.js';
import { normalizeOperationalSnapshot, snapshotFreshness } from './normalizeSnapshot.js';

function uniqueIds(items) {
  return new Set(items.map(item => item.id)).size === items.length;
}

test('company, team, and agent IDs are unique', () => {
  assert.equal(uniqueIds(COMPANIES), true);
  assert.equal(uniqueIds(TEAMS), true);
  assert.equal(uniqueIds(AGENTS), true);
});

test('SGC is the parent organization and official companies belong to it', () => {
  assert.equal(ORGANIZATION.id, 'sgc');
  assert.equal(ORGANIZATION.kind, 'parent_group');
  assert.deepEqual(COMPANIES.map(item => item.id).sort(), ['shi', 'ssg', 'swt']);
  for (const company of COMPANIES) {
    assert.equal(company.organizationId, ORGANIZATION.id);
    assert.equal(company.official, true);
  }
});

test('SSG Classes is a team under SSG and cannot be classified as a company', () => {
  assert.equal(COMPANIES.some(item => item.id === 'ssg-classes'), false);
  const classes = TEAMS.find(item => item.id === 'ssg-classes');
  assert.equal(classes.companyId, 'ssg');
  assert.equal(classes.organizationId, 'sgc');
  assert.equal(classes.kind, 'program_pipeline');
  assert.equal(normalizeLegacyCompanyId('ssg-classes'), 'ssg');
});

test('PFW is a non-official compatibility scope with deterministic legacy mappings', () => {
  assert.equal(COMPANIES.some(item => item.id === 'pfw'), false);
  const pfw = OPERATIONAL_SCOPES.find(item => item.id === 'pfw');
  assert.equal(pfw.official, false);
  assert.equal(pfw.classification, 'legacy_incubating');
  assert.equal(normalizeLegacyOperationalScopeId('picture-framing-workshop'), 'pfw');
  assert.equal(normalizeLegacyOperationalScopeId('pfwks'), 'pfw');
  assert.equal(normalizeLegacyTeamId('pfw-content-publishing'), 'pfw-content-team');
  assert.equal(TEAMS.find(item => item.id === 'pfw-content-team').operationalScopeId, 'pfw');
});

test('every team and agent has valid explicit relationships', () => {
  assert.deepEqual(validateRegistry(), []);
  const companyIds = new Set(COMPANIES.map(item => item.id));
  const scopeIds = new Set(OPERATIONAL_SCOPES.map(item => item.id));
  const teamIds = new Set(TEAMS.map(item => item.id));
  for (const team of TEAMS) {
    if (team.companyId) assert.equal(companyIds.has(team.companyId), true);
    if (team.operationalScopeId) assert.equal(scopeIds.has(team.operationalScopeId), true);
  }
  for (const agent of AGENTS) {
    if (agent.companyId) assert.equal(companyIds.has(agent.companyId), true);
    if (agent.operationalScopeId) assert.equal(scopeIds.has(agent.operationalScopeId), true);
    assert.equal(teamIds.has(agent.teamId), true);
  }
});

test('workflow stages cannot be executable agents', () => {
  assert.equal(isExecutableAgentKind(AGENT_KINDS.WORKFLOW_STAGE), false);
  assert.throws(() => defineAgent({
    id: 'invalid-stage',
    operationalScopeId: 'pfw',
    teamId: 'pfw-content-team',
    displayName: 'Invalid stage',
    kind: AGENT_KINDS.WORKFLOW_STAGE,
    executable: true,
  }), /cannot be an executable agent/);
  assert.equal(AGENTS.find(item => item.kind === AGENT_KINDS.WORKFLOW_STAGE).executable, false);
});

test('missing or invalid actual cost remains null', () => {
  const base = { id: 'cost-test', operationalScopeId: 'pfw' };
  assert.equal(defineCostRecord(base).actualCostUsd, null);
  assert.equal(defineCostRecord({ ...base, actualCostUsd: undefined }).actualCostUsd, null);
  assert.equal(defineCostRecord({ ...base, actualCostUsd: '0.25' }).actualCostUsd, null);
  assert.equal(defineCostRecord({ ...base, actualCostUsd: 0 }).actualCostUsd, 0);
});

test('known legacy team IDs normalize deterministically', () => {
  assert.equal(normalizeLegacyTeamId('ssg-content-seo'), 'ssg-classes');
  assert.equal(normalizeLegacyTeamId('ssg-classes-team'), 'ssg-classes');
  assert.equal(normalizeLegacyTeamId('ssg-classes-seo-blog'), 'ssg-classes');
  assert.equal(normalizeLegacyTeamId('pfw-content-publishing'), 'pfw-content-team');
  assert.equal(normalizeLegacyTeamId('pfw-shadow-test'), null);
  assert.equal(normalizeLegacyTeamId('new-team'), 'new-team');
});

test('snapshot freshness follows live, stale, and unavailable boundaries', () => {
  const generated = '2026-08-04T21:35:08.747364+00:00';
  assert.equal(snapshotFreshness(generated, '2026-08-04T21:45:08.747364+00:00'), SNAPSHOT_FRESHNESS.LIVE);
  assert.equal(snapshotFreshness(generated, '2026-08-04T21:45:09.747364+00:00'), SNAPSHOT_FRESHNESS.STALE);
  assert.equal(snapshotFreshness(generated, '2026-08-04T22:35:09.747364+00:00'), SNAPSHOT_FRESHNESS.UNAVAILABLE);
  assert.equal(snapshotFreshness('not-a-date'), SNAPSHOT_FRESHNESS.UNAVAILABLE);
});

test('existing sanitized operational snapshot normalizes into OperationsViewModel', async () => {
  const fixtureUrl = new URL('../../../snapshot-evidence/snapshot-20260804T213508Z.json', import.meta.url);
  const snapshot = JSON.parse(await readFile(fixtureUrl, 'utf8'));
  const model = normalizeOperationalSnapshot(snapshot, { now: new Date(snapshot.generatedAt) });

  assert.equal(model.meta.schemaVersion, '2.0');
  assert.equal(model.meta.freshnessStatus, SNAPSHOT_FRESHNESS.LIVE);
  assert.equal(model.meta.generatedAt, snapshot.generatedAt);
  assert.equal(model.registries.organizations[0].id, 'sgc');
  assert.equal(model.companies.length, COMPANIES.length);
  assert.equal(model.companies.find(item => item.id === 'ssg').status, 'unavailable');
  assert.equal(model.companies.some(item => item.id === 'ssg-classes'), false);
  assert.equal(model.companies.some(item => item.id === 'pfw'), false);
  assert.equal(model.registries.operationalScopes.find(item => item.id === 'pfw').status, 'compatibility');
  assert.deepEqual(model.teams, []);
  assert.deepEqual(model.agents, []);
  assert.deepEqual(model.tasks, []);
  assert.deepEqual(model.approvals, []);
  assert.deepEqual(model.automations, []);
  assert.deepEqual(model.costs, []);
  assert.deepEqual(model.activity, []);
  assert.equal(model.systemHealth.sourceStatuses.length, snapshot.sourceStatuses.length);
});
