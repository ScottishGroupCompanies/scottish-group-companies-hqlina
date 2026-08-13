import {
  AGENT_KINDS,
  OPERATIONS_MODES,
  SNAPSHOT_FRESHNESS,
  defineActivityEvent,
  defineAgent,
  defineApproval,
  defineAutomation,
  defineCompany,
  defineCostRecord,
  defineTask,
} from './contracts.js';
import { createOperationsViewModel } from './operationsViewModel.js';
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

const SCOPE_NAME_IDS = Object.freeze({
  'Picture Framing Workshop': 'pfw',
  PFW: 'pfw',
});

const DEFAULT_TEAM_BY_OWNER = Object.freeze({
  ssg: 'ssg-classes',
  swt: 'swt-operations',
  shi: 'shi-content-team',
  pfw: 'pfw-content-team',
});

function resolveCompanyId(value) {
  if (!value) return null;
  const normalized = normalizeLegacyCompanyId(value);
  if (COMPANIES.some(company => company.id === normalized)) return normalized;
  return COMPANY_NAME_IDS[value] || null;
}

function resolveScopeId(value) {
  if (!value) return null;
  const normalized = normalizeLegacyOperationalScopeId(value);
  if (OPERATIONAL_SCOPES.some(scope => scope.id === normalized)) return normalized;
  return SCOPE_NAME_IDS[value] || null;
}

function resolveOwner(item = {}) {
  const companyId = resolveCompanyId(item.companyId || item.company || item.company_id);
  if (companyId) return { organizationId: ORGANIZATION.id, companyId, operationalScopeId: null };
  const operationalScopeId = resolveScopeId(
    item.operationalScopeId || item.operational_scope_id || item.companyId || item.company || item.company_id,
  );
  if (operationalScopeId) return { organizationId: null, companyId: null, operationalScopeId };
  if (item.organizationId === ORGANIZATION.id || item.organization_id === ORGANIZATION.id) {
    return { organizationId: ORGANIZATION.id, companyId: null, operationalScopeId: null };
  }
  return null;
}

function resolveTeamId(value, owner) {
  const normalized = normalizeLegacyTeamId(value);
  if (normalized && TEAMS.some(team => team.id === normalized)) return normalized;
  if (value) return null;
  const ownerId = owner?.companyId || owner?.operationalScopeId;
  return ownerId ? DEFAULT_TEAM_BY_OWNER[ownerId] || null : null;
}

function resolveAgent(item = {}) {
  const rawId = item.id || item.profile_id || item.agentId || item.agent_id;
  const rawName = item.displayName || item.display_name || item.name || item.agent;
  return AGENTS.find(agent => agent.id === rawId || agent.displayName === rawName) || null;
}

function stableId(item = {}) {
  return item.id || item.task_id || item.approval_id || item.automation_id
    || item.safeGenerationReference || item.safe_generation_reference || null;
}

function recordUnresolved(unresolvedIds, collection, item, reason) {
  unresolvedIds.push({ collection, id: stableId(item), reason });
}

function normalizeStatus(value) {
  const status = String(value || 'unknown').trim().toLowerCase().replace(/[\s-]+/g, '_');
  const working = new Set(['active', 'running', 'working', 'in_progress', 'processing', 'executing']);
  const attention = new Set(['blocked', 'failed', 'error', 'needs_attention', 'waiting_approval', 'awaiting_approval']);
  if (working.has(status)) return 'working';
  if (attention.has(status)) return status === 'awaiting_approval' ? 'waiting_approval' : status;
  return status;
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

function modeFromSnapshot(snapshot, freshness) {
  if (snapshot.mode === OPERATIONS_MODES.DEMO) return OPERATIONS_MODES.DEMO;
  if (snapshot.mode === OPERATIONS_MODES.OFFLINE) return OPERATIONS_MODES.OFFLINE;
  if (freshness === SNAPSHOT_FRESHNESS.LIVE) return OPERATIONS_MODES.LIVE;
  if (freshness === SNAPSHOT_FRESHNESS.STALE) return OPERATIONS_MODES.STALE;
  return OPERATIONS_MODES.OFFLINE;
}

function normalizeOwnedCollection(items, collection, unresolvedIds, mapper) {
  return (items || []).flatMap(item => {
    const id = stableId(item);
    const owner = resolveOwner(item);
    if (!id) {
      recordUnresolved(unresolvedIds, collection, item, 'missing_stable_id');
      return [];
    }
    if (!owner) {
      recordUnresolved(unresolvedIds, collection, item, 'unknown_owner');
      return [];
    }
    const rawTeamId = item.teamId || item.team_id;
    const teamId = resolveTeamId(rawTeamId, owner);
    if (rawTeamId && !teamId) {
      recordUnresolved(unresolvedIds, collection, item, 'unknown_team');
      return [];
    }
    return mapper(item, id, owner, teamId, unresolvedIds);
  });
}

/** Legacy/snapshot boundary adapter. Consuming views receive only canonical fields. */
export function normalizeOperationalSnapshot(snapshot = {}, options = {}) {
  const { now = new Date(), registry = {}, lastKnownGood = null } = options;
  const unresolvedIds = [];
  const registries = {
    organizations: [registry.organization || ORGANIZATION],
    companies: registry.companies || COMPANIES,
    operationalScopes: registry.operationalScopes || OPERATIONAL_SCOPES,
    teams: registry.teams || TEAMS,
    agents: registry.agents || AGENTS,
  };
  const freshness = snapshotFreshness(snapshot.generatedAt || snapshot.lastUpdated, now);
  const mode = modeFromSnapshot(snapshot, freshness);

  // Company entries are observed runtime state; registry entries are never
  // copied here merely to make an offline view look populated.
  const companies = (snapshot.companies || []).flatMap(item => {
    const id = resolveCompanyId(item.id || item.companyId)
      || resolveCompanyId(item.displayName || item.name);
    const registered = registries.companies.find(company => company.id === id);
    if (!registered) {
      const scopeId = resolveScopeId(item.id || item.companyId)
        || resolveScopeId(item.displayName || item.name);
      if (!scopeId) recordUnresolved(unresolvedIds, 'companies', item, 'unknown_company');
      return [];
    }
    return [defineCompany({ ...registered, status: normalizeStatus(item.status) })];
  });

  const teams = (snapshot.teams || []).flatMap(item => {
    const id = normalizeLegacyTeamId(item.id || item.teamId || item.team_id);
    const registered = registries.teams.find(team => team.id === id);
    if (!registered) {
      recordUnresolved(unresolvedIds, 'teams', item, 'unknown_team');
      return [];
    }
    return [{ ...registered, status: normalizeStatus(item.status) }];
  });

  const agents = (snapshot.agents || []).flatMap(item => {
    const registered = resolveAgent(item);
    if (!registered) {
      recordUnresolved(unresolvedIds, 'agents', item, 'unknown_agent');
      return [];
    }
    return [defineAgent({
      ...registered,
      kind: registered.kind || AGENT_KINDS.PRIMARY,
      status: normalizeStatus(item.status || item.state || item.current_status),
    })];
  });

  const tasks = normalizeOwnedCollection(snapshot.tasks, 'tasks', unresolvedIds, (item, id, owner, teamId) => {
    const assignee = resolveAgent({ id: item.assigneeAgentId || item.assignee_agent_id, agent: item.assignee });
    if (!teamId) return [];
    return [defineTask({
      id, ...owner, teamId, assigneeAgentId: assignee?.id || null,
      title: item.title || item.name || 'Untitled task',
      status: normalizeStatus(item.status),
      taskType: item.taskType || item.type || null,
      workflowId: item.workflowId || item.workflow_id || null,
      workflowStage: item.workflowStage || item.stage || null,
    })];
  });

  const approvals = normalizeOwnedCollection(snapshot.approvals, 'approvals', unresolvedIds, (item, id, owner, teamId) => {
    if (!teamId || !(item.subjectId || item.subject_id || item.taskId || item.task_id)) return [];
    return [defineApproval({
      id, ...owner, teamId,
      subjectType: item.subjectType || item.subject_type || 'task',
      subjectId: item.subjectId || item.subject_id || item.taskId || item.task_id,
      status: normalizeStatus(item.status || 'pending'),
      requestedByAgentId: resolveAgent({ id: item.requestedByAgentId || item.requested_by_agent_id })?.id || null,
      resolvedByAgentId: resolveAgent({ id: item.resolvedByAgentId || item.resolved_by_agent_id })?.id || null,
    })];
  });

  const automations = normalizeOwnedCollection(snapshot.automations, 'automations', unresolvedIds, (item, id, owner, teamId) => {
    if (!teamId) return [];
    return [defineAutomation({
      id, ...owner, teamId,
      displayName: item.displayName || item.name || 'Unnamed automation',
      enabled: item.enabled,
      status: normalizeStatus(item.status || item.healthStatus || item.result),
      schedule: item.schedule || item.scheduleMountain || null,
      nextRunAt: item.nextRunAt || item.next_run || item.next_run_at || null,
      lastRunAt: item.lastRunAt || item.last_run || item.last_run_at || null,
    })];
  });

  const costs = normalizeOwnedCollection(snapshot.costs || snapshot.usageLedger, 'costs', unresolvedIds, (item, id, owner, teamId) => [defineCostRecord({
    id, ...owner, teamId,
    agentId: resolveAgent({ id: item.agentId || item.agent_id, agent: item.agent })?.id || null,
    taskId: item.taskId || item.task_id || null,
    workflowId: item.workflowId || item.workflow_id || item.taskType || item.task_type || item.policy_id || null,
    provider: item.provider || null,
    model: item.model || null,
    actualCostUsd: item.actualCostUsd ?? item.actualAttributableCost ?? item.actual_cost_usd,
    tokens: item.tokens,
    occurredAt: item.occurredAt || item.date || item.timestamp || null,
  })]);

  const activitySource = snapshot.activity || snapshot.activityEvents || [];
  const activity = activitySource.flatMap(item => {
    const id = stableId(item);
    if (!id) {
      recordUnresolved(unresolvedIds, 'activity', item, 'missing_stable_id');
      return [];
    }
    const owner = resolveOwner(item) || {};
    return [defineActivityEvent({
      id, ...owner,
      teamId: resolveTeamId(item.teamId || item.team_id, owner),
      agentId: resolveAgent({ id: item.agentId || item.agent_id, agent: item.agent })?.id || null,
      taskId: item.taskId || item.task_id || null,
      eventType: item.eventType || item.event_type || item.type || 'activity',
      message: item.message || item.title || 'Operational event',
      status: normalizeStatus(item.status || 'observed'),
      occurredAt: item.occurredAt || item.timestamp || item.created_at || null,
    })];
  });

  const passThrough = name => (snapshot[name] || []).filter(item => {
    if (stableId(item)) return true;
    recordUnresolved(unresolvedIds, name, item, 'missing_stable_id');
    return false;
  });

  return createOperationsViewModel({
    meta: {
      schemaVersion: '2.0',
      mode,
      generatedAt: snapshot.generatedAt || snapshot.lastUpdated || null,
      lastUpdatedAt: snapshot.lastUpdated || snapshot.generatedAt || null,
      freshnessStatus: freshness,
      unresolvedIds,
    },
    registries,
    organizations: passThrough('organizations'),
    companies,
    teams,
    agents,
    tasks,
    approvals,
    automations,
    pipelines: passThrough('pipelines'),
    contentRuns: passThrough('contentRuns'),
    costs,
    activity,
    outputs: passThrough('outputs'),
    systemHealth: {
      ...(snapshot.systemHealth || {}),
      sourceStatuses: snapshot.sourceStatuses || [],
    },
  }, { lastKnownGood });
}

export { normalizeStatus as normalizeOperationalStatus };
