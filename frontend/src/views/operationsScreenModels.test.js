import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createOperationsViewModel } from '../domain/operationsViewModel.js';
import { AGENTS, COMPANIES, OPERATIONAL_SCOPES, ORGANIZATION, TEAMS } from '../domain/registry.js';
import { buildOperationsScreenModel, CANONICAL_CONTROL_ENABLED, filterTasks, groupCanonicalCosts } from './operationsScreenModels.js';

const registries = { organizations:[ORGANIZATION], companies:COMPANIES, operationalScopes:OPERATIONAL_SCOPES, teams:TEAMS, agents:AGENTS };
function model(mode = 'live') { return createOperationsViewModel({ meta:{ mode, freshnessStatus:mode.toUpperCase() }, registries, agents:[
  { ...AGENTS[0], id:'ssg-agent', companyId:'ssg', teamId:'ssg-classes', status:'working' }, { ...AGENTS[1], status:'idle' }, { ...AGENTS[2], status:'failed' }, { ...AGENTS[4], status:'waiting_approval' },
], tasks:[
  { id:'t1', companyId:'ssg', operationalScopeId:null, teamId:'ssg-classes', assigneeAgentId:'sgc-director', title:'Official task', status:'working' },
  { id:'t2', companyId:null, operationalScopeId:'pfw', teamId:'pfw-content-team', assigneeAgentId:'pfw-seo-writer', title:'Compatibility task', status:'blocked' },
  { id:'t3', companyId:null, operationalScopeId:null, teamId:'unknown', assigneeAgentId:null, title:'Unresolved task', status:'failed' },
], automations:[
  { id:'a1', companyId:'ssg', operationalScopeId:null, teamId:'ssg-classes', displayName:'SSG job', status:'failed', enabled:true },
  { id:'a2', companyId:null, operationalScopeId:'pfw', teamId:'pfw-content-team', displayName:'PFW job', status:'disabled', enabled:false },
], costs:[
  { id:'c0', companyId:'ssg', operationalScopeId:null, teamId:'ssg-classes', agentId:'sgc-director', provider:'openrouter', model:'model-a', workflowId:'content', actualCostUsd:0, tokens:10, occurredAt:'2026-01-01' },
  { id:'cn', companyId:'shi', operationalScopeId:null, teamId:'shi-content-team', agentId:null, provider:'openrouter', model:'model-b', workflowId:null, actualCostUsd:null, tokens:null, occurredAt:null },
  { id:'cp', companyId:null, operationalScopeId:'pfw', teamId:'pfw-content-team', agentId:'pfw-seo-writer', provider:'other', model:'model-c', workflowId:'pfw', actualCostUsd:2, tokens:20, occurredAt:'2026-01-02' },
] }); }

test('agents use explicit executable and ownership semantics', () => { const view=buildOperationsScreenModel(model()); assert.equal(view.officialAgents.length,1); assert.equal(view.compatibilityAgents.length,2); assert.ok(view.agents.every(agent=>agent.kind!=='workflow_stage')); assert.equal(view.officialAgents.some(agent=>agent.operationalScopeId==='pfw'),false); });
test('offline exposes no legacy agent counts while stale retains canonical records', () => { assert.equal(buildOperationsScreenModel(model('offline')).agents.length,0); const stale=buildOperationsScreenModel(model('stale')); assert.equal(stale.agents.length,3); assert.equal(stale.mode,'stale'); });
test('tasks filter by canonical status, company and team IDs', () => { const tasks=buildOperationsScreenModel(model()).tasks; assert.deepEqual(filterTasks(tasks,{status:'working'}).map(x=>x.id),['t1']); assert.deepEqual(filterTasks(tasks,{companyId:'ssg'}).map(x=>x.id),['t1']); assert.deepEqual(filterTasks(tasks,{teamId:'pfw-content-team'}).map(x=>x.id),['t2']); assert.equal(tasks.find(x=>x.id==='t3').companyId,null); });
test('canonical control actions remain disabled', () => assert.equal(CANONICAL_CONTROL_ENABLED,false));
test('official and compatibility teams remain separate', () => { const view=buildOperationsScreenModel(model()); assert.ok(view.officialTeams.every(team=>team.companyId)); assert.deepEqual(view.compatibilityTeams.map(team=>team.id),['pfw-content-team']); assert.equal(view.officialTeams.some(team=>team.id==='pfw-content-team'),false); assert.equal(view.officialTeams.find(team=>team.id==='ssg-classes').companyId,'ssg'); });
test('automations preserve status and separate compatibility records', () => { const view=buildOperationsScreenModel(model()); assert.deepEqual(view.officialAutomations.map(x=>x.status),['failed']); assert.deepEqual(view.compatibilityAutomations.map(x=>x.status),['disabled']); assert.equal(view.compatibilityAutomations[0].enabled,false); });
test('missing automation data is unavailable rather than a known zero', () => { const empty=createOperationsViewModel({meta:{mode:'live'},registries}); assert.equal(buildOperationsScreenModel(empty).officialAutomations.length,0); assert.equal(buildOperationsScreenModel(empty).available,true); });
test('costs retain null and zero while excluding PFW from official total', () => { const view=buildOperationsScreenModel(model()); assert.equal(view.officialCostSummary.actualCostUsd,0); assert.equal(view.officialCostSummary.knownCostRecordCount,1); assert.equal(view.officialCostSummary.unavailableCostRecordCount,1); assert.equal(view.compatibilityCosts[0].actualCostUsd,2); });
test('cost groupings preserve provider/model attribution and only consume records supplied', () => { const view=buildOperationsScreenModel(model()); assert.deepEqual(groupCanonicalCosts(view.officialCosts,'provider').map(x=>x.key),['openrouter']); assert.deepEqual(groupCanonicalCosts(view.officialCosts,'model').map(x=>x.key),['model-a','model-b']); assert.equal(groupCanonicalCosts([], 'provider').length,0); });
test('view model is not mutated by screen helpers', () => { const source=model(); const before=JSON.stringify(source); buildOperationsScreenModel(source); filterTasks(source.tasks,{status:'working'}); groupCanonicalCosts(source.costs,'provider'); assert.equal(JSON.stringify(source),before); assert.ok(Object.isFrozen(source)); });
test('one shared OperationsProvider mount owns canonical polling', () => { const main=readFileSync(new URL('../main.jsx',import.meta.url),'utf8'); const shell=readFileSync(new URL('../shell/ModernHQ.jsx',import.meta.url),'utf8'); assert.equal((main.match(/<OperationsProvider(?:\s[^>]*)?>/g)||[]).length,1); assert.equal(shell.includes('<OperationsProvider'),false); });
