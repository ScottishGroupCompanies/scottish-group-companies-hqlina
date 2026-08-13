import {
  AGENT_KINDS,
  defineAgent,
  defineCompany,
  defineOperationalScope,
  defineOrganization,
  defineTeam,
} from './contracts.js';

// Foundation registry only. Runtime adapters are not wired to it in Phase 1.
export const ORGANIZATION = defineOrganization({
  id: 'sgc',
  displayName: 'Scottish Group Companies',
  kind: 'parent_group',
});

export const COMPANIES = Object.freeze([
  defineCompany({ id: 'ssg', organizationId: 'sgc', displayName: 'Scottish Stained Glass', shortCode: 'SSG', official: true, status: 'operational' }),
  defineCompany({ id: 'swt', organizationId: 'sgc', displayName: 'Scottish Window Tinting', shortCode: 'SWT', official: true, status: 'operational' }),
  defineCompany({ id: 'shi', organizationId: 'sgc', displayName: 'Scottish Home Improvements', shortCode: 'SHI', official: true, status: 'operational' }),
]);

export const OPERATIONAL_SCOPES = Object.freeze([
  defineOperationalScope({ id: 'pfw', displayName: 'Picture Framing Workshop', shortCode: 'PFW', classification: 'legacy_incubating', status: 'compatibility' }),
]);

export const TEAMS = Object.freeze([
  defineTeam({ id: 'sgc-leadership', organizationId: 'sgc', displayName: 'SGC Leadership', kind: 'leadership' }),
  defineTeam({ id: 'ssg-classes', organizationId: 'sgc', companyId: 'ssg', displayName: 'SSG Classes', kind: 'program_pipeline' }),
  defineTeam({ id: 'pfw-content-team', operationalScopeId: 'pfw', displayName: 'PFW Content Team', kind: 'content_pipeline' }),
  defineTeam({ id: 'shi-content-team', organizationId: 'sgc', companyId: 'shi', displayName: 'SHI Content Team', kind: 'content_pipeline' }),
  defineTeam({ id: 'swt-operations', organizationId: 'sgc', companyId: 'swt', displayName: 'SWT Operations', kind: 'operations' }),
]);

export const AGENTS = Object.freeze([
  defineAgent({ id: 'sgc-director', organizationId: 'sgc', teamId: 'sgc-leadership', displayName: 'SGC Director', kind: AGENT_KINDS.PRIMARY }),
  defineAgent({ id: 'pfw-seo-writer', operationalScopeId: 'pfw', teamId: 'pfw-content-team', displayName: 'PFW SEO Writer', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'pfw-meta-publisher', operationalScopeId: 'pfw', teamId: 'pfw-content-team', displayName: 'Meta Publishing Integration', kind: AGENT_KINDS.SERVICE_INTEGRATION }),
  defineAgent({ id: 'sgc-operations-owner', organizationId: 'sgc', teamId: 'sgc-leadership', displayName: 'SGC Operations Owner', kind: AGENT_KINDS.HUMAN_OPERATOR, executable: false }),
  defineAgent({ id: 'ssg-editorial-review-stage', organizationId: 'sgc', companyId: 'ssg', teamId: 'ssg-classes', displayName: 'Editorial Review', kind: AGENT_KINDS.WORKFLOW_STAGE, executable: false }),
  defineAgent({ id: 'ssg-classes-keyword-research', organizationId: 'sgc', companyId: 'ssg', teamId: 'ssg-classes', displayName: 'SSG Keyword Research', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'ssg-classes-blog-writer', organizationId: 'sgc', companyId: 'ssg', teamId: 'ssg-classes', displayName: 'SSG Blog Writer', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'swt-brand-lead', organizationId: 'sgc', companyId: 'swt', teamId: 'swt-operations', displayName: 'SWT Brand Lead', kind: AGENT_KINDS.PRIMARY }),
  defineAgent({ id: 'shi-brand-lead', organizationId: 'sgc', companyId: 'shi', teamId: 'shi-content-team', displayName: 'SHI Brand Lead', kind: AGENT_KINDS.PRIMARY }),
  defineAgent({ id: 'ssg-classes-hero-image', organizationId: 'sgc', companyId: 'ssg', teamId: 'ssg-classes', displayName: 'SSG Visual Producer', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'ssg-classes-seo-qa', organizationId: 'sgc', companyId: 'ssg', teamId: 'ssg-classes', displayName: 'SSG SEO QA', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'swt-content-agent', organizationId: 'sgc', companyId: 'swt', teamId: 'swt-operations', displayName: 'SWT Content Agent', kind: AGENT_KINDS.PIPELINE_WORKER }),
  defineAgent({ id: 'shi-operations-agent', organizationId: 'sgc', companyId: 'shi', teamId: 'shi-content-team', displayName: 'SHI Operations Agent', kind: AGENT_KINDS.PIPELINE_WORKER }),
]);

export const LEGACY_TEAM_IDS = Object.freeze({
  'ssg-content-seo': 'ssg-classes',
  'ssg-classes-team': 'ssg-classes',
  'ssg-classes-seo-blog': 'ssg-classes',
  'pfw-content-publishing': 'pfw-content-team',
  'pfw-shadow-test': null,
});

export const LEGACY_COMPANY_IDS = Object.freeze({
  'ssg-classes': 'ssg',
});

export const LEGACY_OPERATIONAL_SCOPE_IDS = Object.freeze({
  'picture-framing-workshop': 'pfw',
  'pfwks': 'pfw',
  'pfw-content-publishing': 'pfw',
});

export function normalizeLegacyTeamId(teamId) {
  if (Object.hasOwn(LEGACY_TEAM_IDS, teamId)) return LEGACY_TEAM_IDS[teamId];
  return teamId || null;
}

export function normalizeLegacyCompanyId(companyId) {
  if (Object.hasOwn(LEGACY_COMPANY_IDS, companyId)) return LEGACY_COMPANY_IDS[companyId];
  return companyId || null;
}

export function normalizeLegacyOperationalScopeId(scopeId) {
  if (Object.hasOwn(LEGACY_OPERATIONAL_SCOPE_IDS, scopeId)) return LEGACY_OPERATIONAL_SCOPE_IDS[scopeId];
  return scopeId || null;
}

function duplicateIds(items) {
  const seen = new Set();
  return items.map(item => item.id).filter(id => seen.has(id) || !seen.add(id));
}

export function validateRegistry({ organization = ORGANIZATION, companies = COMPANIES, operationalScopes = OPERATIONAL_SCOPES, teams = TEAMS, agents = AGENTS } = {}) {
  const errors = [];
  const companyIds = new Set(companies.map(item => item.id));
  const operationalScopeIds = new Set(operationalScopes.map(item => item.id));
  const teamIds = new Set(teams.map(item => item.id));

  if (!organization?.id) errors.push('parent organization is missing');
  for (const id of duplicateIds(companies)) errors.push(`duplicate company id: ${id}`);
  for (const id of duplicateIds(operationalScopes)) errors.push(`duplicate operational scope id: ${id}`);
  for (const id of duplicateIds(teams)) errors.push(`duplicate team id: ${id}`);
  for (const id of duplicateIds(agents)) errors.push(`duplicate agent id: ${id}`);
  for (const company of companies) {
    if (company.organizationId !== organization.id) errors.push(`company ${company.id} references unknown organization ${company.organizationId}`);
    if (!company.official) errors.push(`company ${company.id} is not marked official`);
  }
  for (const team of teams) {
    if (team.organizationId && team.organizationId !== organization.id) errors.push(`team ${team.id} references unknown organization ${team.organizationId}`);
    if (team.companyId && !companyIds.has(team.companyId)) errors.push(`team ${team.id} references unknown company ${team.companyId}`);
    if (team.operationalScopeId && !operationalScopeIds.has(team.operationalScopeId)) errors.push(`team ${team.id} references unknown operational scope ${team.operationalScopeId}`);
  }
  for (const agent of agents) {
    if (agent.organizationId && agent.organizationId !== organization.id) errors.push(`agent ${agent.id} references unknown organization ${agent.organizationId}`);
    if (agent.companyId && !companyIds.has(agent.companyId)) errors.push(`agent ${agent.id} references unknown company ${agent.companyId}`);
    if (agent.operationalScopeId && !operationalScopeIds.has(agent.operationalScopeId)) errors.push(`agent ${agent.id} references unknown operational scope ${agent.operationalScopeId}`);
    if (!teamIds.has(agent.teamId)) errors.push(`agent ${agent.id} references unknown team ${agent.teamId}`);
    const team = teams.find(item => item.id === agent.teamId);
    if (team && team.companyId !== agent.companyId) errors.push(`agent ${agent.id} company does not match team ${agent.teamId}`);
    if (team && team.operationalScopeId !== agent.operationalScopeId) errors.push(`agent ${agent.id} operational scope does not match team ${agent.teamId}`);
    if (agent.kind === AGENT_KINDS.WORKFLOW_STAGE && agent.executable) errors.push(`workflow stage ${agent.id} is executable`);
  }
  return errors;
}
