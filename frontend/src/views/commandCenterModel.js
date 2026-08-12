import {
  getAgentsByCompany,
  getAgentsNeedingAttention,
  getAutomationsByCompany,
  getCompanyCostSummary,
  getOfficialCompanies,
  getPendingApprovalsByCompany,
  getRecentActivityByCompany,
  getSystemFreshness,
  getTasksByCompany,
  getWorkingAgents,
} from '../domain/selectors.js';

const AVAILABLE_PROVIDER_STATUSES = new Set(['ready', 'stale']);
const AUTOMATION_EXCEPTION_STATUSES = new Set(['blocked', 'failed', 'error', 'needs_attention']);

function scopedItems(model, companyIds, selector) {
  return companyIds.flatMap(companyId => selector(model, companyId));
}

function uniqueById(items) {
  const seen = new Set();
  return items.filter(item => !seen.has(item.id) && seen.add(item.id));
}

function aggregateCost(model, companyIds) {
  const summaries = companyIds.map(companyId => getCompanyCostSummary(model, companyId));
  const known = summaries.reduce((total, summary) => total + summary.knownCostRecordCount, 0);
  return Object.freeze({
    actualCostUsd: known
      ? summaries.reduce((total, summary) => total + (summary.actualCostUsd ?? 0), 0)
      : null,
    tokens: summaries.some(summary => summary.tokens !== null)
      ? summaries.reduce((total, summary) => total + (summary.tokens ?? 0), 0)
      : null,
    recordCount: summaries.reduce((total, summary) => total + summary.recordCount, 0),
    knownCostRecordCount: known,
    unavailableCostRecordCount: summaries.reduce(
      (total, summary) => total + summary.unavailableCostRecordCount,
      0,
    ),
  });
}

export function buildCommandCenterModel(model, companyScope = 'all', providerState = {}) {
  const officialCompanies = getOfficialCompanies(model);
  const officialIds = new Set(officialCompanies.map(company => company.id));
  const scopeValid = companyScope === 'all' || officialIds.has(companyScope);
  const companyIds = companyScope === 'all'
    ? [...officialIds]
    : (scopeValid ? [companyScope] : []);

  const agents = uniqueById(scopedItems(model, companyIds, getAgentsByCompany));
  const agentModel = { ...model, agents };
  const workingAgents = getWorkingAgents(agentModel);
  const attentionAgents = getAgentsNeedingAttention(agentModel);
  const pendingApprovals = uniqueById(scopedItems(model, companyIds, getPendingApprovalsByCompany));
  const automations = uniqueById(scopedItems(model, companyIds, getAutomationsByCompany));
  const automationExceptions = automations.filter(automation =>
    AUTOMATION_EXCEPTION_STATUSES.has(String(automation.status || '').toLowerCase())
    || automation.enabled === false,
  );
  const tasks = uniqueById(scopedItems(model, companyIds, getTasksByCompany));
  const activity = uniqueById(scopedItems(
    model,
    companyIds,
    (source, id) => getRecentActivityByCompany(source, id, 20),
  )).sort((left, right) => (Date.parse(right.occurredAt || '') || 0) - (Date.parse(left.occurredAt || '') || 0));
  const freshness = getSystemFreshness(model);
  const available = scopeValid && AVAILABLE_PROVIDER_STATUSES.has(providerState.status);

  return Object.freeze({
    officialCompanies,
    companyScope,
    scopeValid,
    available,
    agents: Object.freeze(agents),
    workingAgents: Object.freeze(workingAgents),
    attentionAgents: Object.freeze(attentionAgents),
    pendingApprovals: Object.freeze(pendingApprovals),
    attentionItems: Object.freeze([...pendingApprovals, ...attentionAgents]),
    automations: Object.freeze(automations),
    automationExceptions: Object.freeze(automationExceptions),
    tasks: Object.freeze(tasks),
    activity: Object.freeze(activity.slice(0, 8)),
    costs: aggregateCost(model, companyIds),
    freshness: Object.freeze({
      ...freshness,
      mode: providerState.sourceMode || freshness.mode,
      status: providerState.freshness || freshness.status,
      connectionState: providerState.connectionState || 'offline',
      lastSuccessfulRefreshAt: providerState.lastSuccessfulRefreshAt || null,
      error: providerState.error || null,
    }),
  });
}

export function formatCanonicalCost(value) {
  return typeof value === 'number' && Number.isFinite(value)
    ? `$${value.toFixed(2)}`
    : 'Unavailable';
}
