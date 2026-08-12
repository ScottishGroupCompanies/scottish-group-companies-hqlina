import {
  SNAPSHOT_FRESHNESS,
  defineActivityEvent,
  defineAgent,
  defineAutomation,
  defineCompany,
  defineCostRecord,
  defineOperationalScope,
  defineOperationsViewModel,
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
} from './registry.js';

const COMPANY_NAME_IDS = Object.freeze({
  'Scottish Stained Glass': 'ssg',
  'SSG Classes': 'ssg',
  'Scottish Home Improvements': 'shi',
  'Scottish Window Tinting': 'swt',
});

const OPERATIONAL_SCOPE_NAME_IDS = Object.freeze({
  'Picture Framing Workshop': 'pfw',
  PFW: 'pfw',
});

function companyId(value) {
  if (!value) return null;
  const normalized = normalizeLegacyCompanyId(value);
  if (COMPANIES.some(company => company.id === normalized)) return normalized;
  return COMPANY_NAME_IDS[value] || null;
}

function operationalScopeId(value) {
  if (!value) return null;
  const normalized = normalizeLegacyOperationalScopeId(value);
  if (OPERATIONAL_SCOPES.some(scope => scope.id === normalized)) return normalized;
  return OPERATIONAL_SCOPE_NAME_IDS[value] || null;
}

function ownerFor(value) {
  const resolvedCompanyId = companyId(value);
  if (resolvedCompanyId) return { organizationId: ORGANIZATION.id, companyId: resolvedCompanyId, operationalScopeId: null };
  const resolvedScopeId = operationalScopeId(value);
  if (resolvedScopeId) return { organizationId: null, companyId: null, operationalScopeId: resolvedScopeId };
  return null;
}

function teamIdForOwner(owner) {
  if (!owner) return null;
  return TEAMS.find(team => owner.companyId && team.companyId === owner.companyId && ['content_pipeline', 'program_pipeline'].includes(team.kind))?.id
    || TEAMS.find(team => owner.operationalScopeId && team.operationalScopeId === owner.operationalScopeId)?.id
    || TEAMS.find(team => team.companyId === owner.companyId)?.id
    || null;
}

export function snapshotFreshness(generatedAt, now = new Date()) {
  const generated = new Date(generatedAt);
  const current = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(generated.getTime()) || Number.isNaN(current.getTime())) return SNAPSHOT_FRESHNESS.UNAVAILABLE;
  const ageSeconds = Math.max(0, (current.getTime() - generated.getTime()) / 1000);
  if (ageSeconds <= 600) return SNAPSHOT_FRESHNESS.LIVE;
  if (ageSeconds <= 3600) return SNAPSHOT_FRESHNESS.STALE;
  return SNAPSHOT_FRESHNESS.UNAVAILABLE;
}

export function normalizeOperationalSnapshot(snapshot, { now = new Date(), registry = {} } = {}) {
  const organization = registry.organization || ORGANIZATION;
  const companyRegistry = registry.companies || COMPANIES;
  const scopeRegistry = registry.operationalScopes || OPERATIONAL_SCOPES;
  const teams = registry.teams || TEAMS;
  const agentRegistry = registry.agents || AGENTS;

  const snapshotCompanies = new Map((snapshot.companies || []).flatMap(item => {
    const id = companyId(item.id) || companyId(item.displayName);
    return id ? [[id, item]] : [];
  }));
  const companies = companyRegistry.map(company => {
    const observed = snapshotCompanies.get(company.id);
    return defineCompany({ ...company, status: observed?.status || company.status });
  });
  const snapshotScopes = new Map((snapshot.companies || []).flatMap(item => {
    const id = operationalScopeId(item.id) || operationalScopeId(item.displayName);
    return id ? [[id, item]] : [];
  }));
  const operationalScopes = scopeRegistry.map(scope => defineOperationalScope({
    ...scope,
    status: snapshotScopes.get(scope.id)?.status || scope.status,
  }));

  // A registry entry establishes identity; it does not fabricate live state.
  // Only agents actually present in the sanitized snapshot enter this view.
  const agents = (snapshot.agents || []).flatMap(item => {
    const registered = agentRegistry.find(agent => agent.id === item.id || agent.displayName === item.displayName);
    if (!registered) return [];
    return [defineAgent({ ...registered, status: item.state || registered.status })];
  });

  const automations = (snapshot.automations || []).flatMap((item, index) => {
    const owner = ownerFor(item.company);
    const resolvedTeamId = normalizeLegacyTeamId(item.teamId) || teamIdForOwner(owner);
    if (!owner || !resolvedTeamId) return [];
    return [defineAutomation({
      id: item.id || `automation-${index}`,
      ...owner,
      teamId: resolvedTeamId,
      displayName: item.name || 'Unnamed automation',
      enabled: item.enabled,
      status: item.healthStatus || item.result || 'unknown',
      schedule: item.scheduleMountain || null,
    })];
  });

  const costs = (snapshot.costs || []).flatMap((item, index) => {
    const owner = ownerFor(item.company);
    if (!owner) return [];
    return [defineCostRecord({
      id: item.safeGenerationReference || `cost-${index}`,
      ...owner,
      teamId: normalizeLegacyTeamId(item.teamId) || teamIdForOwner(owner),
      agentId: item.agentId || null,
      taskId: item.taskId || null,
      provider: item.provider || null,
      model: item.model || null,
      actualCostUsd: item.actualAttributableCost,
      tokens: item.tokens,
      occurredAt: item.date || null,
    })];
  });

  const activity = (snapshot.activityEvents || []).map((item, index) => defineActivityEvent({
    id: item.id || `activity-${index}`,
    ...(ownerFor(item.company) || {}),
    teamId: normalizeLegacyTeamId(item.teamId),
    agentId: item.agent || null,
    taskId: item.taskId || null,
    eventType: item.eventType || 'activity',
    message: item.message || 'Operational event',
    status: item.status || 'observed',
    occurredAt: item.timestamp || null,
  }));

  return defineOperationsViewModel({
    schemaVersion: snapshot.schemaVersion || '1.0',
    generatedAt: snapshot.generatedAt || null,
    freshnessStatus: snapshotFreshness(snapshot.generatedAt, now),
    organization,
    companies,
    operationalScopes,
    teams,
    agents,
    tasks: [],
    approvals: [],
    automations,
    costs,
    activity,
    systemHealth: snapshot.systemHealth || {},
    sourceStatuses: snapshot.sourceStatuses || [],
  });
}
