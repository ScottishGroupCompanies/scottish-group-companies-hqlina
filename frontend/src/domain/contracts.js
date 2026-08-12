/**
 * Canonical SGC Agent Operations OS domain contracts.
 *
 * Foundation 01 deliberately keeps these contracts independent from the
 * current UI and API adapters. They are plain JavaScript + JSDoc so Node tests,
 * Vite, and future telemetry adapters can share them without a new dependency.
 */

export const AGENT_KINDS = Object.freeze({
  PRIMARY: 'primary_agent',
  PIPELINE_WORKER: 'pipeline_worker',
  SERVICE_INTEGRATION: 'service_integration',
  HUMAN_OPERATOR: 'human_operator',
  WORKFLOW_STAGE: 'workflow_stage',
});

export const EXECUTABLE_AGENT_KINDS = Object.freeze(new Set([
  AGENT_KINDS.PRIMARY,
  AGENT_KINDS.PIPELINE_WORKER,
  AGENT_KINDS.SERVICE_INTEGRATION,
]));

export const SNAPSHOT_FRESHNESS = Object.freeze({
  LIVE: 'LIVE',
  STALE: 'STALE',
  UNAVAILABLE: 'UNAVAILABLE',
});

/** @typedef {{id:string, displayName:string, kind:string}} Organization */
/** @typedef {{id:string, organizationId:string, displayName:string, shortCode:string, official:boolean, status:string}} Company */
/** @typedef {{id:string, displayName:string, shortCode:string, classification:string, official:boolean, status:string}} OperationalScope */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, displayName:string, kind:string}} Team */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string, displayName:string, kind:string, executable:boolean, status:string}} Agent */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string, assigneeAgentId:string|null, title:string, status:string, taskType:string|null, workflowId:string|null, workflowStage:string|null}} Task */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string, subjectType:string, subjectId:string, status:string, requestedByAgentId:string|null, resolvedByAgentId:string|null}} Approval */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string, displayName:string, enabled:boolean|null, status:string, schedule:string|null}} Automation */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string|null, agentId:string|null, taskId:string|null, provider:string|null, model:string|null, actualCostUsd:number|null, tokens:number|null, occurredAt:string|null}} CostRecord */
/** @typedef {{id:string, organizationId:string|null, companyId:string|null, operationalScopeId:string|null, teamId:string|null, agentId:string|null, taskId:string|null, eventType:string, message:string, status:string, occurredAt:string|null}} ActivityEvent */
/** @typedef {{schemaVersion:string, generatedAt:string|null, freshnessStatus:string, organization:Organization, companies:Company[], operationalScopes:OperationalScope[], teams:Team[], agents:Agent[], tasks:Task[], approvals:Approval[], automations:Automation[], costs:CostRecord[], activity:ActivityEvent[], systemHealth:object, sourceStatuses:object[]}} OperationsViewModel */

function requiredString(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new TypeError(`${field} must be a non-empty string`);
  }
  return value;
}

function nullableId(value, field) {
  if (value === null || value === undefined || value === '') return null;
  return requiredString(value, field);
}

export function isExecutableAgentKind(kind) {
  return EXECUTABLE_AGENT_KINDS.has(kind);
}

export function defineOrganization(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Organization.id'),
    displayName: requiredString(input.displayName, 'Organization.displayName'),
    kind: input.kind || 'parent_group',
  });
}

export function defineCompany(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Company.id'),
    organizationId: requiredString(input.organizationId, 'Company.organizationId'),
    displayName: requiredString(input.displayName, 'Company.displayName'),
    shortCode: requiredString(input.shortCode, 'Company.shortCode'),
    official: input.official === true,
    status: input.status || 'unknown',
  });
}

export function defineOperationalScope(input) {
  return Object.freeze({
    id: requiredString(input.id, 'OperationalScope.id'),
    displayName: requiredString(input.displayName, 'OperationalScope.displayName'),
    shortCode: requiredString(input.shortCode, 'OperationalScope.shortCode'),
    classification: input.classification || 'legacy_incubating',
    official: false,
    status: input.status || 'unknown',
  });
}

function ownership(input, entity) {
  const result = {
    organizationId: nullableId(input.organizationId, `${entity}.organizationId`),
    companyId: nullableId(input.companyId, `${entity}.companyId`),
    operationalScopeId: nullableId(input.operationalScopeId, `${entity}.operationalScopeId`),
  };
  if (!result.organizationId && !result.companyId && !result.operationalScopeId) {
    throw new TypeError(`${entity} must have an explicit owner ID`);
  }
  if (result.companyId && result.operationalScopeId) {
    throw new TypeError(`${entity} cannot belong to both a company and an operational scope`);
  }
  return result;
}

export function defineTeam(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Team.id'),
    ...ownership(input, 'Team'),
    displayName: requiredString(input.displayName, 'Team.displayName'),
    kind: input.kind || 'operational',
  });
}

export function defineAgent(input) {
  const kind = requiredString(input.kind, 'Agent.kind');
  if (!Object.values(AGENT_KINDS).includes(kind)) {
    throw new TypeError(`Agent.kind is unsupported: ${kind}`);
  }
  const executable = input.executable ?? isExecutableAgentKind(kind);
  if (kind === AGENT_KINDS.WORKFLOW_STAGE && executable) {
    throw new TypeError('A workflow stage cannot be an executable agent');
  }
  return Object.freeze({
    id: requiredString(input.id, 'Agent.id'),
    ...ownership(input, 'Agent'),
    teamId: requiredString(input.teamId, 'Agent.teamId'),
    displayName: requiredString(input.displayName, 'Agent.displayName'),
    kind,
    executable: Boolean(executable),
    status: input.status || 'unknown',
  });
}

export function defineTask(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Task.id'),
    ...ownership(input, 'Task'),
    teamId: requiredString(input.teamId, 'Task.teamId'),
    assigneeAgentId: nullableId(input.assigneeAgentId, 'Task.assigneeAgentId'),
    title: requiredString(input.title, 'Task.title'),
    status: input.status || 'unknown',
    taskType: input.taskType || null,
    workflowId: input.workflowId || null,
    workflowStage: input.workflowStage || null,
  });
}

export function defineApproval(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Approval.id'),
    ...ownership(input, 'Approval'),
    teamId: requiredString(input.teamId, 'Approval.teamId'),
    subjectType: requiredString(input.subjectType, 'Approval.subjectType'),
    subjectId: requiredString(input.subjectId, 'Approval.subjectId'),
    status: input.status || 'pending',
    requestedByAgentId: nullableId(input.requestedByAgentId, 'Approval.requestedByAgentId'),
    resolvedByAgentId: nullableId(input.resolvedByAgentId, 'Approval.resolvedByAgentId'),
  });
}

export function defineAutomation(input) {
  return Object.freeze({
    id: requiredString(input.id, 'Automation.id'),
    ...ownership(input, 'Automation'),
    teamId: requiredString(input.teamId, 'Automation.teamId'),
    displayName: requiredString(input.displayName, 'Automation.displayName'),
    enabled: typeof input.enabled === 'boolean' ? input.enabled : null,
    status: input.status || 'unknown',
    schedule: input.schedule || null,
  });
}

export function normalizeActualCost(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function defineCostRecord(input) {
  return Object.freeze({
    id: requiredString(input.id, 'CostRecord.id'),
    ...ownership(input, 'CostRecord'),
    teamId: nullableId(input.teamId, 'CostRecord.teamId'),
    agentId: nullableId(input.agentId, 'CostRecord.agentId'),
    taskId: nullableId(input.taskId, 'CostRecord.taskId'),
    provider: input.provider || null,
    model: input.model || null,
    actualCostUsd: normalizeActualCost(input.actualCostUsd),
    tokens: typeof input.tokens === 'number' && Number.isFinite(input.tokens) ? input.tokens : null,
    occurredAt: input.occurredAt || null,
  });
}

export function defineActivityEvent(input) {
  return Object.freeze({
    id: requiredString(input.id, 'ActivityEvent.id'),
    organizationId: nullableId(input.organizationId, 'ActivityEvent.organizationId'),
    companyId: nullableId(input.companyId, 'ActivityEvent.companyId'),
    operationalScopeId: nullableId(input.operationalScopeId, 'ActivityEvent.operationalScopeId'),
    teamId: nullableId(input.teamId, 'ActivityEvent.teamId'),
    agentId: nullableId(input.agentId, 'ActivityEvent.agentId'),
    taskId: nullableId(input.taskId, 'ActivityEvent.taskId'),
    eventType: requiredString(input.eventType, 'ActivityEvent.eventType'),
    message: requiredString(input.message, 'ActivityEvent.message'),
    status: input.status || 'observed',
    occurredAt: input.occurredAt || null,
  });
}

export function defineOperationsViewModel(input) {
  return Object.freeze({
    schemaVersion: input.schemaVersion || '1.0',
    generatedAt: input.generatedAt || null,
    freshnessStatus: input.freshnessStatus || SNAPSHOT_FRESHNESS.UNAVAILABLE,
    organization: input.organization || null,
    companies: Object.freeze([...(input.companies || [])]),
    operationalScopes: Object.freeze([...(input.operationalScopes || [])]),
    teams: Object.freeze([...(input.teams || [])]),
    agents: Object.freeze([...(input.agents || [])]),
    tasks: Object.freeze([...(input.tasks || [])]),
    approvals: Object.freeze([...(input.approvals || [])]),
    automations: Object.freeze([...(input.automations || [])]),
    costs: Object.freeze([...(input.costs || [])]),
    activity: Object.freeze([...(input.activity || [])]),
    systemHealth: Object.freeze({ ...(input.systemHealth || {}) }),
    sourceStatuses: Object.freeze([...(input.sourceStatuses || [])]),
  });
}
