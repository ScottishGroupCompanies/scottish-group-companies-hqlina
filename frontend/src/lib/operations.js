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

const PRIMARY_DISPLAY_NAMES = {
  'sgc-director': 'SGC Director',
  'ssg-brand-lead': 'SSG Brand Lead',
  'ssg-church-restoration': 'Church Restoration',
  'ssg-classes': 'SSG Classes',
  'swt-brand-lead': 'Window Tinting Brand Lead',
  'shi-brand-lead': 'Home Improvements Brand Lead',
  'picture-framing-brand-lead': 'Picture Framing Brand Lead',
  'web-builder': 'PFW Web Builder',
  'content-seo': 'Content & SEO',
  'qa-controller': 'QA Controller',
};

export function primaryDisplayName(agent = {}) {
  return PRIMARY_DISPLAY_NAMES[agent.profile_id] || agent.display_name || agent.profile_id || 'Unavailable';
}

export function companyForAgent(agent = {}) {
  return companyFor(`${agent.brand || ''} ${agent.company || ''} ${agent.display_name || ''} ${agent.profile_id || ''}`);
}

export function agentUsageSummary(rows = [], agentId) {
  const own = rows.filter(row => row.agent_id === agentId);
  const actual = own.filter(row => typeof row.actual_cost_usd === 'number');
  return {
    requests: own.length,
    cost: actual.length ? actual.reduce((sum, row) => sum + row.actual_cost_usd, 0) : null,
    tokens: own.some(row => typeof row.total_tokens === 'number') ? own.reduce((sum, row) => sum + (row.total_tokens || 0), 0) : null,
    lastError: [...own].reverse().find(row => String(row.status || '').toLowerCase() === 'error')?.error || null,
  };
}

export function sanitizeOperationalError(value) {
  if (!value) return null;
  return String(value).replace(/[\r\n]+/g, ' ').replace(/(\/Users\/|~\/|\/tmp\/|\.hermes|Bearer\s+|api[_-]?key|token|secret|password)/gi, '[REDACTED]').slice(0, 240);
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

const LEGACY_TEAM_MAP = {
  'ssg-content-seo': 'ssg-classes-team',
  'ssg-classes-seo-blog': 'ssg-classes-team',
  'pfw-content-publishing': 'pfw-content-team',
  'pfw-shadow-test': 'unattributed',
};

export function normalizeLedgerTeamId(row = {}) {
  if (LEGACY_TEAM_MAP[row.team_id]) return LEGACY_TEAM_MAP[row.team_id];
  const agent = String(row.agent_id || '').toLowerCase();
  if (agent.startsWith('ssg-') || agent.includes('stained')) return 'ssg-classes-team';
  if (agent.startsWith('pfw') || agent.startsWith('picture')) return 'pfw-content-team';
  if (agent.startsWith('shi-') || agent.includes('home-improvement')) return 'shi-content-team';
  if (agent.includes('qa') || agent.includes('quality')) return 'qa';
  if (agent.includes('publish') || agent.includes('poster') || agent.includes('delivery')) return 'publishing';
  if (agent.includes('web') || agent.includes('infra') || agent.includes('automation')) return 'automation';
  if (agent.includes('director') || agent.includes('orchestrat')) return 'leadership';
  return 'unattributed';
}

export function normalizeUsageRow(row = {}) {
  const teamId = normalizeLedgerTeamId(row);
  const company = companyFor(row.business_unit || row.company || '')?.id ||
    (teamId === 'ssg-classes-team' ? 'ssg-classes' : teamId === 'pfw-content-team' ? 'pfw' : teamId === 'shi-content-team' ? 'shi' : 'unattributed');
  return { ...row, normalized_team_id: teamId, normalized_company_id: company, actual_cost_usd: typeof row.actual_cost_usd === 'number' ? row.actual_cost_usd : null, input_tokens: row.input_tokens ?? null, output_tokens: row.output_tokens ?? null, total_tokens: row.total_tokens ?? null, requests: 1 };
}

export function aggregateUsage(rows = [], key) {
  const groups = new Map();
  for (const raw of rows) {
    const row = normalizeUsageRow(raw);
    const value = row[key] || 'unattributed';
    const current = groups.get(value) || { key: value, cost: null, input_tokens: 0, output_tokens: 0, total_tokens: 0, requests: 0, hasCost: false };
    if (typeof row.actual_cost_usd === 'number') { current.cost = (current.cost || 0) + row.actual_cost_usd; current.hasCost = true; }
    if (typeof row.input_tokens === 'number') current.input_tokens += row.input_tokens;
    if (typeof row.output_tokens === 'number') current.output_tokens += row.output_tokens;
    if (typeof row.total_tokens === 'number') current.total_tokens += row.total_tokens;
    current.requests += 1;
    groups.set(value, current);
  }
  return [...groups.values()].map(x => ({ ...x, cost: x.hasCost ? x.cost : null }));
}

export const SHI_WORKFLOW_DEFS = [
  'SEO', 'Production', 'Retry', 'WordPress publish', 'Hero image', 'Supporting graphic',
];

export function teamLabel(teamId) { return TEAM_DEFS.find(team => team.id === teamId)?.name || 'Unattributed'; }

export function teamIdForCompany(companyId) { return CONTENT_TEAM_DEFS.find(team => team.companyId === companyId)?.id || 'unattributed'; }

// Verified workflow stages are not Hermes profiles. They are displayable only
// because the referenced runner/skill/API inventory documents their execution.
export const PIPELINE_WORKER_DEFS = {
  'shi-content-team': [
    { id: 'shi-seo-intelligence', name: 'SHI SEO Intelligence', responsibility: 'Dated Colorado search-demand and homeowner-query brief', model: 'OpenRouter text · Unavailable', evidence: 'SHI controlled runner: live topic/keyword selection' },
    { id: 'shi-content-writer', name: 'SHI Content Writer', responsibility: 'Article generation and editorial content', model: 'OpenRouter text · Unavailable', evidence: 'SHI controlled runner: article generation' },
    { id: 'shi-facts-editorial-qa', name: 'SHI Facts & Editorial QA', responsibility: 'Facts, HTML, links, claims and editorial gates', model: 'Validation workflow', evidence: 'SHI controlled runner: validation gates' },
    { id: 'shi-hero-image-producer', name: 'SHI Hero Image Producer', responsibility: '16:9 hero via Higgsfield Nano Banana 2', model: 'Higgsfield · nano_banana_2', evidence: 'SHI two-asset runner pattern' },
    { id: 'shi-supporting-graphic-producer', name: 'SHI Supporting Graphic Producer', responsibility: 'Educational 4:3 article graphic and insertion', model: 'Higgsfield · nano_banana_2', evidence: 'SHI two-asset runner pattern' },
    { id: 'shi-wordpress-publisher', name: 'SHI WordPress Publisher', responsibility: 'Media readback, post publish and public URL verification', model: 'WordPress REST', evidence: 'SHI controlled runner: publish/readback gates' },
  ],
  'ssg-classes-team': [
    { id: 'ssg-classes-seo-intelligence', name: 'SSG Classes SEO Intelligence', responsibility: 'Classes-first Colorado/Denver search research', model: 'OpenRouter text · runtime varies', evidence: 'SSG Classes pipeline: keyword research + content strategy' },
    { id: 'ssg-classes-writer', name: 'SSG Classes Writer', responsibility: 'BlogPost TSX article draft', model: 'OpenRouter text · runtime varies', evidence: 'SSG Classes pipeline: article draft stage' },
    { id: 'ssg-visual-producer', name: 'SSG Visual Producer', responsibility: 'Classes article hero image', model: 'Higgsfield · runtime varies', evidence: 'SSG Classes pipeline: hero image stage' },
    { id: 'ssg-editorial-technical-qa', name: 'SSG Editorial & Technical QA', responsibility: 'SEO, editorial, unicode and technical gates', model: 'Validation workflow', evidence: 'SSG Classes pipeline: SEO/editorial QA stages' },
    { id: 'ssg-lovable-package-builder', name: 'Lovable Package Builder', responsibility: 'Ready-for-Lovable publish package', model: 'Build/package tooling', evidence: 'SSG Classes pipeline: manual Lovable publish terminus' },
  ],
  // Only the six workers present in the verified /api/teams inventory are shown.
  'pfw-content-team': [
    { id: 'pfwks-seo-creator', name: 'PFW SEO Intelligence', responsibility: 'Professional custom-framing search demand', model: 'Runtime varies', evidence: 'Verified /api/teams worker' },
    { id: 'pfwks-hero-generator', name: 'PFW Hero Image Producer', responsibility: 'Blog hero image generation', model: 'Higgsfield · runtime varies', evidence: 'Verified /api/teams worker' },
    { id: 'pfwks-fb-poster', name: 'PFW Facebook Publisher', responsibility: 'Facebook social delivery', model: 'Meta publishing tool', evidence: 'Verified /api/teams worker' },
    { id: 'pfwks-ig-poster', name: 'PFW Instagram Publisher', responsibility: 'Instagram social delivery', model: 'Meta publishing tool', evidence: 'Verified /api/teams worker' },
    { id: 'pfwks-pin-poster', name: 'PFW Pinterest Publisher', responsibility: 'Pinterest social delivery', model: 'Pinterest publishing tool', evidence: 'Verified /api/teams worker' },
    { id: 'pfwks-video-producer', name: 'PFW Video Producer', responsibility: 'Short-form video production', model: 'Video workflow · runtime varies', evidence: 'Verified /api/teams worker' },
  ],
};

export const AUTOMATION_DEFS = {
  'shi-content-team': [
    { id: 'shi-primary-production', name: 'SHI Primary Production', evidence: 'SHI controlled production runner reference' },
    { id: 'shi-retry-monitor', name: 'SHI Retry Monitor', evidence: 'SHI controlled runner retry/suppression rules' },
  ],
  'ssg-classes-team': [{ id: 'ssg-manual-lovable-publish', name: 'Manual Lovable Publish / Update', evidence: 'SSG Classes pipeline auto_publish=false/manual publish gate' }],
  'pfw-content-team': [],
};

export function pipelineWorkersForTeam(teamId) { return PIPELINE_WORKER_DEFS[teamId] || []; }
export function automationsForTeam(teamId) { return AUTOMATION_DEFS[teamId] || []; }

export function runtimeWorkerState(teamId, worker, runtimeTeams = []) {
  const aliases = { 'ssg-classes-team': ['ssg-classes-team', 'ssg-classes-seo-blog'], 'pfw-content-team': ['pfw-content-team', 'pfw-content-publishing'] };
  const runtime = runtimeTeams.find(team => aliases[teamId]?.includes(team.id));
  const runtimeWorker = runtime?.workers?.find(item => item.id === worker.id || item.display_name?.toLowerCase().includes(worker.name.replace(/^.*? /, '').toLowerCase()));
  if (runtimeWorker) return { ...worker, state: runtimeWorker.status === 'waiting_approval' ? 'Waiting for Approval' : runtimeWorker.status === 'working' ? 'Researching' : runtimeWorker.status === 'scheduled' ? 'Scheduled' : runtimeWorker.status === 'blocked' ? 'Blocked' : 'Idle', currentTask: runtime.current_article || 'Unavailable', heartbeat: runtimeWorker.last_activity || 'Unavailable' };
  return { ...worker, state: 'Idle', currentTask: 'Unavailable', heartbeat: 'Unavailable' };
}

