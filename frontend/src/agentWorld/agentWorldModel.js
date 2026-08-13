import { OPERATIONS_MODES } from '../domain/contracts.js';
import { getOfficialCompanies, selectExecutableAgents } from '../domain/selectors.js';

export const AGENT_WORLD_STATES = Object.freeze({
  WORKING: 'working',
  IDLE: 'idle',
  WAITING_APPROVAL: 'waiting_approval',
  BLOCKED: 'blocked',
  FAILED: 'failed',
  SCHEDULED: 'scheduled',
  PRESENTING: 'presenting',
  DELIVERING: 'delivering',
  OFFLINE: 'offline',
  UNKNOWN: 'unknown',
});

export const AGENT_WORLD_ZONES = Object.freeze([
  Object.freeze({ id: 'shared-operations', label: 'Shared Operations', kind: 'shared', cx: 13, cy: 53, w: 18, h: 22 }),
  Object.freeze({ id: 'ssg', label: 'Scottish Stained Glass', kind: 'official_company', companyId: 'ssg', cx: 36, cy: 24, w: 25, h: 27 }),
  Object.freeze({ id: 'swt', label: 'Scottish Window Tinting', kind: 'official_company', companyId: 'swt', cx: 66, cy: 25, w: 23, h: 25 }),
  Object.freeze({ id: 'shi', label: 'Scottish Home Improvements', kind: 'official_company', companyId: 'shi', cx: 48, cy: 70, w: 25, h: 23 }),
  Object.freeze({ id: 'approval-room', label: 'Approval Room', kind: 'operational', cx: 19, cy: 81, w: 15, h: 13 }),
  Object.freeze({ id: 'troubleshooting', label: 'Troubleshooting', kind: 'operational', cx: 88, cy: 43, w: 15, h: 16 }),
  Object.freeze({ id: 'delivery-qa', label: 'Delivery / QA', kind: 'operational', cx: 70, cy: 52, w: 14, h: 12 }),
  Object.freeze({ id: 'pfw-compatibility-lab', label: 'PFW Compatibility Lab', kind: 'compatibility', operationalScopeId: 'pfw', cx: 83, cy: 77, w: 18, h: 17 }),
]);

const STATUS_ALIASES = Object.freeze({
  active: AGENT_WORLD_STATES.WORKING,
  running: AGENT_WORLD_STATES.WORKING,
  processing: AGENT_WORLD_STATES.WORKING,
  executing: AGENT_WORLD_STATES.WORKING,
  in_progress: AGENT_WORLD_STATES.WORKING,
  available: AGENT_WORLD_STATES.IDLE,
  ready: AGENT_WORLD_STATES.IDLE,
  awaiting_approval: AGENT_WORLD_STATES.WAITING_APPROVAL,
  needs_approval: AGENT_WORLD_STATES.WAITING_APPROVAL,
  error: AGENT_WORLD_STATES.FAILED,
  queued: AGENT_WORLD_STATES.SCHEDULED,
  delivery: AGENT_WORLD_STATES.DELIVERING,
  published: AGENT_WORLD_STATES.DELIVERING,
  unavailable: AGENT_WORLD_STATES.OFFLINE,
});

const DISPLAY_ORDER = Object.freeze({
  [AGENT_WORLD_STATES.FAILED]: 0,
  [AGENT_WORLD_STATES.BLOCKED]: 1,
  [AGENT_WORLD_STATES.WAITING_APPROVAL]: 2,
  [AGENT_WORLD_STATES.WORKING]: 3,
  [AGENT_WORLD_STATES.IDLE]: 4,
  [AGENT_WORLD_STATES.SCHEDULED]: 5,
  [AGENT_WORLD_STATES.PRESENTING]: 6,
  [AGENT_WORLD_STATES.DELIVERING]: 7,
  [AGENT_WORLD_STATES.OFFLINE]: 8,
  [AGENT_WORLD_STATES.UNKNOWN]: 9,
});

const TASK_PRIORITY = Object.freeze({
  working: 0,
  running: 0,
  in_progress: 0,
  processing: 0,
  blocked: 1,
  failed: 1,
  waiting_approval: 2,
  pending: 3,
});

function normalizeToken(value) {
  return String(value || 'unknown').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function normalizeAgentWorldState(value) {
  const normalized = normalizeToken(value);
  if (Object.values(AGENT_WORLD_STATES).includes(normalized)) return normalized;
  return STATUS_ALIASES[normalized] || AGENT_WORLD_STATES.UNKNOWN;
}

export function resolveAgentWorldZone(agent, state) {
  if (agent.operationalScopeId === 'pfw') return 'pfw-compatibility-lab';
  if (state === AGENT_WORLD_STATES.WAITING_APPROVAL) return 'approval-room';
  if (state === AGENT_WORLD_STATES.BLOCKED || state === AGENT_WORLD_STATES.FAILED) return 'troubleshooting';
  if (state === AGENT_WORLD_STATES.DELIVERING) return 'delivery-qa';
  if (agent.companyId === 'ssg' || agent.companyId === 'swt' || agent.companyId === 'shi') return agent.companyId;
  if (agent.organizationId === 'sgc' && !agent.companyId) return 'shared-operations';
  return null;
}

function newest(items, dateField) {
  return [...items].sort((left, right) => {
    const leftTime = Date.parse(left[dateField] || '') || 0;
    const rightTime = Date.parse(right[dateField] || '') || 0;
    return rightTime - leftTime || String(left.id).localeCompare(String(right.id));
  })[0] || null;
}

function currentTaskFor(tasks, agentId) {
  return [...tasks]
    .filter(task => task.assigneeAgentId === agentId)
    .sort((left, right) => {
      const lp = TASK_PRIORITY[normalizeToken(left.status)] ?? 99;
      const rp = TASK_PRIORITY[normalizeToken(right.status)] ?? 99;
      return lp - rp || String(left.id).localeCompare(String(right.id));
    })[0] || null;
}

function approvalFor(approvals, agentId, taskId) {
  return approvals.find(approval =>
    normalizeToken(approval.status) === 'pending'
    && (approval.requestedByAgentId === agentId || (taskId && approval.subjectId === taskId))) || null;
}

function costFor(costs, agentId) {
  const records = costs.filter(record => record.agentId === agentId);
  const known = records.filter(record => Number.isFinite(record.actualCostUsd));
  return Object.freeze({
    actualCostUsd: known.length
      ? known.reduce((total, record) => total + record.actualCostUsd, 0)
      : null,
    recordCount: records.length,
    unavailableRecordCount: records.length - known.length,
  });
}

function freeze(value) {
  if (Array.isArray(value)) return Object.freeze(value.map(freeze));
  if (value && typeof value === 'object') {
    return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, freeze(item)])));
  }
  return value;
}

export function createAgentWorldModel(operationsModel) {
  const mode = operationsModel?.meta?.mode || OPERATIONS_MODES.OFFLINE;
  const hasUsableModel = mode !== OPERATIONS_MODES.OFFLINE;
  const officialCompanies = getOfficialCompanies(operationsModel);
  const officialIds = new Set(officialCompanies.map(company => company.id));
  const teams = operationsModel?.registries?.teams || [];
  const teamById = new Map(teams.map(team => [team.id, team]));
  const companyById = new Map(officialCompanies.map(company => [company.id, company]));
  const tasks = hasUsableModel ? (operationsModel?.tasks || []) : [];
  const approvals = hasUsableModel ? (operationsModel?.approvals || []) : [];
  const costs = hasUsableModel ? (operationsModel?.costs || []) : [];
  const activity = hasUsableModel ? (operationsModel?.activity || []) : [];

  const agents = hasUsableModel
    ? selectExecutableAgents(operationsModel).map(agent => {
      const state = normalizeAgentWorldState(agent.status);
      const zoneId = resolveAgentWorldZone(agent, state);
      const team = teamById.get(agent.teamId) || null;
      const task = currentTaskFor(tasks, agent.id);
      const approval = approvalFor(approvals, agent.id, task?.id);
      const lastActivity = newest(activity.filter(event => event.agentId === agent.id), 'occurredAt');
      const agentCost = costFor(costs, agent.id);
      const compatibility = Boolean(agent.operationalScopeId);
      return {
        id: agent.id,
        agentId: agent.id,
        displayName: agent.displayName,
        kind: agent.kind,
        agentKind: agent.kind,
        status: agent.status,
        state,
        spatialState: state,
        zoneId,
        stationId: zoneId ? `${zoneId}-station` : null,
        organizationId: agent.organizationId,
        companyId: agent.companyId,
        companyName: companyById.get(agent.companyId)?.displayName || null,
        operationalScopeId: agent.operationalScopeId,
        teamId: agent.teamId,
        teamName: team?.displayName || null,
        task: task ? { id: task.id, title: task.title, status: task.status, taskType: task.taskType } : null,
        currentTaskId: task?.id || null,
        currentTaskTitle: task?.title || null,
        currentWorkflowStage: task?.workflowStage || null,
        approval: approval ? { id: approval.id, status: approval.status, subjectId: approval.subjectId } : null,
        approvalId: approval?.id || null,
        cost: agentCost,
        costToday: agentCost.actualCostUsd,
        lastActivity: lastActivity ? {
          id: lastActivity.id,
          message: lastActivity.message,
          occurredAt: lastActivity.occurredAt,
          status: lastActivity.status,
        } : null,
        lastActivityAt: lastActivity?.occurredAt || null,
        compatibility,
        unresolvedOwnership: !zoneId,
      };
    }).sort((left, right) =>
      (DISPLAY_ORDER[left.state] ?? 99) - (DISPLAY_ORDER[right.state] ?? 99)
      || left.displayName.localeCompare(right.displayName)
      || left.id.localeCompare(right.id))
    : [];

  const officialAgents = agents.filter(agent => agent.companyId && officialIds.has(agent.companyId));
  const compatibilityAgents = agents.filter(agent => agent.compatibility);
  const sharedAgents = agents.filter(agent => agent.zoneId === 'shared-operations');
  const officialOperationalAgents = agents.filter(agent => !agent.compatibility && !agent.unresolvedOwnership);
  const attentionAgents = agents.filter(agent => [
    AGENT_WORLD_STATES.WAITING_APPROVAL,
    AGENT_WORLD_STATES.BLOCKED,
    AGENT_WORLD_STATES.FAILED,
  ].includes(agent.state));

  return freeze({
    meta: {
      mode,
      freshnessStatus: operationsModel?.meta?.freshnessStatus || 'OFFLINE',
      generatedAt: operationsModel?.meta?.generatedAt || null,
      lastKnownGoodAt: operationsModel?.meta?.lastKnownGoodAt || null,
      isLastKnownGood: operationsModel?.meta?.isLastKnownGood === true,
      available: hasUsableModel,
    },
    zones: AGENT_WORLD_ZONES,
    stations: AGENT_WORLD_ZONES.map(zone => ({ id: `${zone.id}-station`, zoneId: zone.id, kind: zone.kind })),
    officialCompanies,
    agents,
    officialAgents,
    compatibilityAgents,
    sharedAgents,
    attentionAgents,
    attentionItems: attentionAgents.map(agent => ({ agentId: agent.id, state: agent.state, zoneId: agent.zoneId, approvalId: agent.approvalId })),
    summary: hasUsableModel ? {
      officialAgentCount: officialAgents.length,
      compatibilityAgentCount: compatibilityAgents.length,
      workingCount: officialOperationalAgents.filter(agent => agent.state === AGENT_WORLD_STATES.WORKING).length,
      idleCount: officialOperationalAgents.filter(agent => agent.state === AGENT_WORLD_STATES.IDLE).length,
      waitingApprovalCount: officialOperationalAgents.filter(agent => agent.state === AGENT_WORLD_STATES.WAITING_APPROVAL).length,
      blockedCount: officialOperationalAgents.filter(agent => agent.state === AGENT_WORLD_STATES.BLOCKED).length,
      failedCount: officialOperationalAgents.filter(agent => agent.state === AGENT_WORLD_STATES.FAILED).length,
      attentionCount: attentionAgents.filter(agent => !agent.compatibility && !agent.unresolvedOwnership).length,
    } : {
      officialAgentCount: null,
      compatibilityAgentCount: null,
      workingCount: null,
      idleCount: null,
      waitingApprovalCount: null,
      blockedCount: null,
      failedCount: null,
      attentionCount: null,
    },
  });
}

export function selectAgentWorldAgents(model, { companyId = 'all', status = 'all', showCompatibility = false } = {}) {
  if (!model?.meta?.available) return Object.freeze([]);
  const official = companyId === 'all'
    ? model.officialAgents
    : model.officialAgents.filter(agent => agent.companyId === companyId);
  const compatibility = showCompatibility && companyId === 'all' ? model.compatibilityAgents : [];
  const agents = [...official, ...model.sharedAgents, ...compatibility];
  const selected = status === 'all' ? agents : agents.filter(agent => agent.state === status);
  return Object.freeze([...new Map(selected.map(agent => [agent.id, agent])).values()]);
}
