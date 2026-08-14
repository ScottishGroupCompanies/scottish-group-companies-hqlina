import {
  getOfficialCompanies,
  selectCompatibilityAgents,
  selectCompatibilityAutomations,
  selectCompatibilityCosts,
  selectCompatibilityTeams,
  selectExecutableAgents,
  selectOfficialAgents,
  selectOfficialAutomations,
  selectOfficialCostTotal,
  selectOfficialCosts,
  selectOfficialTeams,
} from '../domain/selectors.js';

export const normalizedStatus = value => String(value || 'unknown').trim().toLowerCase().replace(/[\s-]+/g, '_');

export function buildOperationsScreenModel(model) {
  const mode = model?.meta?.mode || 'offline';
  const available = mode !== 'offline';
  return Object.freeze({
    mode,
    freshnessStatus: model?.meta?.freshnessStatus || 'OFFLINE',
    isLastKnownGood: model?.meta?.isLastKnownGood === true,
    available,
    officialCompanies: getOfficialCompanies(model),
    officialTeams: available ? selectOfficialTeams(model) : [],
    compatibilityTeams: available ? selectCompatibilityTeams(model) : [],
    agents: available ? selectExecutableAgents(model) : [],
    officialAgents: available ? selectOfficialAgents(model) : [],
    compatibilityAgents: available ? selectCompatibilityAgents(model) : [],
    tasks: available ? (model?.tasks || []) : [],
    officialAutomations: available ? selectOfficialAutomations(model) : [],
    compatibilityAutomations: available ? selectCompatibilityAutomations(model) : [],
    officialCosts: available ? selectOfficialCosts(model) : [],
    compatibilityCosts: available ? selectCompatibilityCosts(model) : [],
    officialCostSummary: available ? selectOfficialCostTotal(model) : null,
  });
}

export function filterTasks(tasks, { status = '', companyId = '', teamId = '' } = {}) {
  return (tasks || []).filter(task => (!status || normalizedStatus(task.status) === normalizedStatus(status))
    && (!companyId || task.companyId === companyId)
    && (!teamId || task.teamId === teamId));
}

export function groupCanonicalCosts(records, key) {
  const groups = new Map();
  for (const record of records || []) {
    const groupKey = record[key] || 'unattributed';
    const current = groups.get(groupKey) || { key: groupKey, requests: 0, tokens: 0, knownTokens: false, cost: 0, knownCost: false };
    current.requests += 1;
    if (typeof record.tokens === 'number') { current.tokens += record.tokens; current.knownTokens = true; }
    if (typeof record.actualCostUsd === 'number') { current.cost += record.actualCostUsd; current.knownCost = true; }
    groups.set(groupKey, current);
  }
  return [...groups.values()].map(group => Object.freeze({
    ...group,
    tokens: group.knownTokens ? group.tokens : null,
    cost: group.knownCost ? group.cost : null,
  }));
}

export const CANONICAL_CONTROL_ENABLED = false;
