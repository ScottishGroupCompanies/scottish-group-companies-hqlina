export const COMPANY_DEFS = [
  { id: 'ssg-classes', name: 'SSG Classes', short: 'SSG', color: '#9a6b22', aliases: ['ssg', 'stained glass', 'classes'] },
  { id: 'pfw', name: 'Picture Framing Workshop', short: 'PFW', color: '#7c3aed', aliases: ['pfw', 'picture framing'] },
  { id: 'shi', name: 'Scottish Home Improvements', short: 'SHI', color: '#b45309', aliases: ['shi', 'home improvements'] },
  { id: 'swt', name: 'Scottish Window Tinting', short: 'SWT', color: '#2563eb', aliases: ['swt', 'window tint', 'window film'] },
];

export function companyDefs() { return COMPANY_DEFS; }

export function companyFor(value = '') {
  const text = String(value || '').toLowerCase();
  return COMPANY_DEFS.find(c => c.aliases.some(a => text.includes(a))) || null;
}

export function companyForAgent(agent = {}) {
  return companyFor(`${agent.brand || ''} ${agent.company || ''} ${agent.display_name || ''}`);
}

export function teamForAgent(agent = {}) {
  const role = `${agent.role || ''} ${agent.display_name || ''} ${agent.profile_id || ''}`.toLowerCase();
  if (role.includes('quality') || role.includes('qa')) return 'QA / Quality Control';
  if (role.includes('publish') || role.includes('poster') || role.includes('delivery')) return 'Publishing / Delivery';
  if (role.includes('director') || role.includes('orchestrat')) return 'Director / Leadership';
  if (role.includes('web') || role.includes('infra') || role.includes('automation')) return 'Automation / Infrastructure';
  if (role.includes('seo') || role.includes('content') || role.includes('blog')) return companyForAgent(agent)?.id === 'ssg-classes' ? 'SSG Classes Team' : companyForAgent(agent)?.id === 'shi' ? 'SHI Content Team' : companyForAgent(agent)?.id === 'pfw' ? 'PFW Content Team' : 'Content Operations';
  return 'Automation / Infrastructure';
}

export const TEAM_DEFS = [
  { id: 'ssg-classes-team', name: 'SSG Classes Team', companyId: 'ssg-classes', route: 'teams', hint: 'SEO, preflight, production, watchdog, final verification' },
  { id: 'pfw-content-team', name: 'PFW Content Team', companyId: 'pfw', route: 'teams', hint: 'SEO, production, deployment and social delivery' },
  { id: 'shi-content-team', name: 'SHI Content Team', companyId: 'shi', route: 'teams', hint: 'SEO, production, retry, WordPress and image gates' },
  { id: 'qa', name: 'QA / Quality Control', companyId: null, hint: 'Validation, approvals and release readiness' },
  { id: 'publishing', name: 'Publishing / Delivery', companyId: null, hint: 'WordPress, social and public delivery surfaces' },
  { id: 'automation', name: 'Automation / Infrastructure', companyId: null, hint: 'Schedules, watchdogs and integration health' },
  { id: 'leadership', name: 'Director / Leadership', companyId: null, hint: 'Cross-company orchestration and attention queue' },
];

export const CONTENT_TEAM_DEFS = TEAM_DEFS.filter(team => team.companyId);

export function teamForAgentId(agent = {}) {
  const company = companyForAgent(agent);
  if (company) return CONTENT_TEAM_DEFS.find(team => team.companyId === company.id)?.id || 'automation';
  const label = teamForAgent(agent);
  return TEAM_DEFS.find(team => team.name === label)?.id || 'automation';
}

export function teamForAgentLabel(agent = {}) {
  return TEAM_DEFS.find(team => team.id === teamForAgentId(agent))?.name || 'Automation / Infrastructure';
}

export function normalizeStatus(value) {
  const s = String(value || '').toLowerCase();
  if (s.includes('fail') || s.includes('error')) return 'FAILED';
  if (s.includes('block')) return 'BLOCKED';
  if (s.includes('approval') || s.includes('waiting')) return 'WAITING';
  if (s.includes('work') || s.includes('run')) return 'WORKING';
  if (s.includes('sched')) return 'SCHEDULED';
  return 'IDLE';
}

export function operationalStatus(agentRows = [], automationRows = [], freshness = 'UNAVAILABLE') {
  if (freshness === 'UNAVAILABLE') return { label: 'UNAVAILABLE', reason: 'No valid operational snapshot is available.' };
  if (freshness === 'STALE') return { label: 'STALE', reason: 'Snapshot is older than the live freshness window.' };
  const failed = [...agentRows, ...automationRows].filter(x => normalizeStatus(x.status || x.current_status || x.last_status) === 'FAILED').length;
  const blocked = [...agentRows, ...automationRows].filter(x => normalizeStatus(x.status || x.current_status || x.last_status) === 'BLOCKED').length;
  if (failed || blocked || freshness === 'PARTIAL') return { label: 'PARTIAL', reason: failed ? `${failed} failed signal${failed === 1 ? '' : 's'}` : blocked ? `${blocked} blocked signal${blocked === 1 ? '' : 's'}` : 'Some operational sources are unavailable.' };
  return { label: 'LIVE', reason: 'All required snapshot sources are reporting.' };
}

export function groupAgents(agents = []) {
  return agents.reduce((groups, agent) => {
    const company = companyForAgent(agent)?.id || 'unattributed';
    (groups[company] ||= []).push(agent);
    return groups;
  }, {});
}

export function labelForCompany(id) { return COMPANY_DEFS.find(c => c.id === id)?.name || 'Unattributed / unavailable'; }

export function companyAutomationRows(automations = [], company) {
  return automations.filter(a => companyFor(a.company || a.business_unit || a.name)?.id === company.id);
}

export function latestActivityForCompany(activity = [], company) {
  return activity.find(e => companyFor(e.company || e.brand)?.id === company.id) || null;
}

export function fmtDate(value) {
  if (!value) return 'Unavailable';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function truthLabel(value) { return value === null || value === undefined || value === '' ? 'Unavailable' : String(value); }

