const WORKING_STATUSES = Object.freeze(new Set(['working', 'running', 'active', 'in_progress', 'processing', 'executing']));
const ATTENTION_STATUSES = Object.freeze(new Set([
  'blocked', 'failed', 'error', 'needs_attention', 'waiting_approval', 'awaiting_approval',
]));
const PENDING_APPROVAL_STATUSES = Object.freeze(new Set(['pending', 'requested', 'waiting', 'waiting_approval']));
const EXECUTABLE_KINDS = Object.freeze(new Set(['primary_agent', 'pipeline_worker', 'service_integration']));

function normalizedStatus(value) {
  return String(value || 'unknown').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function getOfficialCompanies(model) {
  return (model?.registries?.companies || []).filter(company => company.official === true);
}

export function getTeamsByCompany(model, companyId) {
  return (model?.registries?.teams || []).filter(team => team.companyId === companyId);
}

export function selectOfficialTeams(model) {
  const officialIds = new Set(getOfficialCompanies(model).map(company => company.id));
  return (model?.registries?.teams || []).filter(team => team.companyId && officialIds.has(team.companyId));
}

export function selectCompatibilityTeams(model) {
  return (model?.registries?.teams || []).filter(team => Boolean(team.operationalScopeId));
}

export function selectPrimaryAgents(model) {
  return (model?.agents || []).filter(agent => agent.kind === 'primary_agent' && agent.executable === true);
}

export function selectPipelineWorkers(model) {
  return (model?.agents || []).filter(agent => agent.kind === 'pipeline_worker' && agent.executable === true);
}

export function selectExecutableAgents(model) {
  return (model?.agents || []).filter(agent => agent.executable === true && EXECUTABLE_KINDS.has(agent.kind));
}

export function selectOfficialAgents(model) {
  const officialIds = new Set(getOfficialCompanies(model).map(company => company.id));
  return selectExecutableAgents(model).filter(agent => agent.companyId && officialIds.has(agent.companyId));
}

export function selectCompatibilityAgents(model) {
  return selectExecutableAgents(model).filter(agent => Boolean(agent.operationalScopeId));
}

export function selectAgentsByStatus(model, status) {
  const target = normalizedStatus(status);
  return selectExecutableAgents(model).filter(agent => normalizedStatus(agent.status) === target);
}

export function getAgentsByCompany(model, companyId) {
  return (model?.agents || []).filter(agent => agent.companyId === companyId);
}

export function getAgentsByTeam(model, teamId) {
  return (model?.agents || []).filter(agent => agent.teamId === teamId);
}

export function getWorkingAgents(model) {
  return (model?.agents || []).filter(agent => WORKING_STATUSES.has(normalizedStatus(agent.status)));
}

export function getAgentsNeedingAttention(model) {
  return (model?.agents || []).filter(agent => ATTENTION_STATUSES.has(normalizedStatus(agent.status)));
}

export function getTasksByAgent(model, agentId) {
  return (model?.tasks || []).filter(task => task.assigneeAgentId === agentId);
}

export function getTasksByCompany(model, companyId) {
  return (model?.tasks || []).filter(task => task.companyId === companyId);
}

export function selectTasksByTeam(model, teamId) {
  return (model?.tasks || []).filter(task => task.teamId === teamId);
}

export function selectTasksByStatus(model, status) {
  const target = normalizedStatus(status);
  return (model?.tasks || []).filter(task => normalizedStatus(task.status) === target);
}

export function getPendingApprovals(model) {
  return (model?.approvals || []).filter(approval => PENDING_APPROVAL_STATUSES.has(normalizedStatus(approval.status)));
}

export function getPendingApprovalsByCompany(model, companyId) {
  return getPendingApprovals(model).filter(approval => approval.companyId === companyId);
}

export function getAutomationsByCompany(model, companyId) {
  return (model?.automations || []).filter(automation => automation.companyId === companyId);
}

export function selectAutomationsByStatus(model, status) {
  const target = normalizedStatus(status);
  return (model?.automations || []).filter(automation => normalizedStatus(automation.status) === target);
}

export function selectOfficialAutomations(model) {
  const officialIds = new Set(getOfficialCompanies(model).map(company => company.id));
  return (model?.automations || []).filter(automation => automation.companyId && officialIds.has(automation.companyId));
}

export function selectCompatibilityAutomations(model) {
  return (model?.automations || []).filter(automation => Boolean(automation.operationalScopeId));
}

function summarizeCosts(records) {
  const knownCosts = records.filter(record => typeof record.actualCostUsd === 'number' && Number.isFinite(record.actualCostUsd));
  const knownTokens = records.filter(record => typeof record.tokens === 'number' && Number.isFinite(record.tokens));
  return Object.freeze({
    actualCostUsd: knownCosts.length
      ? knownCosts.reduce((total, record) => total + record.actualCostUsd, 0)
      : null,
    tokens: knownTokens.length
      ? knownTokens.reduce((total, record) => total + record.tokens, 0)
      : null,
    recordCount: records.length,
    knownCostRecordCount: knownCosts.length,
    unavailableCostRecordCount: records.length - knownCosts.length,
  });
}

export function getCompanyCostSummary(model, companyId) {
  return summarizeCosts((model?.costs || []).filter(record => record.companyId === companyId));
}

export function getTeamCostSummary(model, teamId) {
  return summarizeCosts((model?.costs || []).filter(record => record.teamId === teamId));
}

export function getAgentCostSummary(model, agentId) {
  return summarizeCosts((model?.costs || []).filter(record => record.agentId === agentId));
}

export function selectOfficialCosts(model) {
  const officialIds = new Set(getOfficialCompanies(model).map(company => company.id));
  return (model?.costs || []).filter(record => record.companyId && officialIds.has(record.companyId));
}

export function selectCompatibilityCosts(model) {
  return (model?.costs || []).filter(record => Boolean(record.operationalScopeId));
}

export function selectOfficialCostTotal(model) {
  return summarizeCosts(selectOfficialCosts(model));
}

export function getRecentActivity(model, limit = 20) {
  return [...(model?.activity || [])]
    .sort((left, right) => {
      const leftTime = Date.parse(left.occurredAt || '') || 0;
      const rightTime = Date.parse(right.occurredAt || '') || 0;
      return rightTime - leftTime;
    })
    .slice(0, Math.max(0, limit));
}

export function getRecentActivityByCompany(model, companyId, limit = 20) {
  return getRecentActivity(model, Number.MAX_SAFE_INTEGER)
    .filter(event => event.companyId === companyId)
    .slice(0, Math.max(0, limit));
}

export function getSystemFreshness(model) {
  return Object.freeze({
    mode: model?.meta?.mode || 'offline',
    status: model?.meta?.freshnessStatus || 'OFFLINE',
    generatedAt: model?.meta?.generatedAt || null,
    lastUpdatedAt: model?.meta?.lastUpdatedAt || null,
    lastKnownGoodAt: model?.meta?.lastKnownGoodAt || null,
    isLastKnownGood: model?.meta?.isLastKnownGood === true,
  });
}
