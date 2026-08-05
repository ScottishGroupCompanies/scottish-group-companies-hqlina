import { COMPANY_DEFS, TEAM_DEFS, SHI_WORKFLOW_DEFS, companyForAgent, teamForAgent, companyAutomationRows, latestActivityForCompany, fmtDate, truthLabel, normalizeStatus } from '../lib/operations.js';

const tone = {
  live: ['#dff7eb', '#147a50'],
  brass: ['#f8edcf', '#8a641f'],
  partial: ['#fff0d8', '#a65d16'],
  muted: ['#edf1f4', '#526474'],
};

function Pill({ children, variant = 'muted' }) {
  const [background, color] = tone[variant] || tone.muted;
  return <span className="ops-pill" style={{ background, color }}>{children}</span>;
}

function Stat({ label, value, accent = false }) {
  return <div className={accent ? 'ops-stat ops-stat-accent' : 'ops-stat'}><div className="label-eyebrow">{label}</div><strong>{truthLabel(value)}</strong></div>;
}

function TeamMetrics({ members }) {
  const states = members.map(a => normalizeStatus(a.current_status));
  const count = state => states.filter(s => s === state).length;
  return <div className="team-metrics">
    <Stat label="Total" value={members.length} accent />
    <Stat label="Active now" value={count('WORKING')} />
    <Stat label="Idle" value={count('IDLE')} />
    <Stat label="Scheduled" value={count('SCHEDULED')} />
    <Stat label="Blocked" value={count('BLOCKED')} />
    <Stat label="Waiting approval" value={count('WAITING')} />
  </div>;
}

function TeamCard({ team, agents, automations }) {
  const members = agents.filter(agent => {
    const company = companyForAgent(agent);
    return team.companyId ? company?.id === team.companyId : teamForAgent(agent) === team.name;
  });
  const company = COMPANY_DEFS.find(c => c.id === team.companyId);
  const companyAutomations = company ? companyAutomationRows(automations, company) : [];
  const next = companyAutomations.find(a => a.next_run || a.nextRun);
  const latest = members.find(a => a.current_task_title || a.last_activity);
  const models = [...new Set(members.map(a => a.model || a.provider).filter(Boolean))];
  const active = members.filter(a => normalizeStatus(a.current_status) === 'WORKING').length;
  return <article className="ops-team-card" style={{ '--team-color': company?.color || '#b48c28' }}>
    <div className="ops-team-card-top">
      <div><div className="ops-kicker">{company?.short || 'CROSS-COMPANY'} TEAM</div><h3>{team.name}</h3><p>{team.hint}</p></div>
      <Pill variant={active ? 'live' : 'muted'}>{active ? `${active} ACTIVE` : 'STANDBY'}</Pill>
    </div>
    <div className="ops-team-owner"><span>Company</span><strong>{company?.name || 'Cross-company operations'}</strong></div>
    <TeamMetrics members={members} />
    <div className="ops-team-details">
      <div><span>Next automation</span><strong>{fmtDate(next?.next_run || next?.nextRun)}</strong></div>
      <div><span>Current focus</span><strong>{latest?.current_task_title || 'No current job observed'}</strong></div>
      <div><span>Core models</span><strong>{models.length ? models.join(' · ') : 'Unavailable'}</strong></div>
      <div><span>Latest output</span><strong>{latest?.last_activity || 'Unavailable'}</strong></div>
    </div>
    {team.id === 'shi-content-team' && <div className="ops-workflow-strip">{SHI_WORKFLOW_DEFS.map(workflow => <span key={workflow}>{workflow}</span>)}</div>}
    <div className="ops-agent-roster">{members.length ? members.map(agent => <div className="ops-agent-row" key={agent.profile_id}><span className="ops-agent-dot" /><span><b>{agent.display_name}</b><small>{agent.role || 'Specialist'}</small></span><Pill variant={normalizeStatus(agent.current_status) === 'WORKING' ? 'live' : 'muted'}>{normalizeStatus(agent.current_status)}</Pill></div>) : <div className="ops-empty">No verified agents are assigned to this team yet. Team definition remains visible; metrics are not invented.</div>}</div>
  </article>;
}

function CompanyCard({ company, agents, automations, activity }) {
  const rows = companyAutomationRows(automations, company);
  const own = agents.filter(a => companyForAgent(a)?.id === company.id);
  const active = own.filter(a => normalizeStatus(a.current_status) === 'WORKING').length;
  const blockers = own.filter(a => ['BLOCKED', 'FAILED', 'WAITING'].includes(normalizeStatus(a.current_status)));
  const latest = latestActivityForCompany(activity, company);
  const retry = rows.find(r => /retry/i.test(r.name || ''));
  const isActive = active > 0 || rows.some(r => /running|working/i.test(r.status || r.last_status || ''));
  return <article className="ops-company-card" style={{ '--company-color': company.color }}>
    <div className="ops-company-head"><div><div className="ops-kicker">{company.short} · OPERATING GROUP</div><h3>{company.name}</h3></div><Pill variant={blockers.length ? 'partial' : isActive ? 'live' : 'muted'}>{blockers.length ? 'PARTIAL' : isActive ? 'ACTIVE TODAY' : 'STANDBY'}</Pill></div>
    <div className="ops-company-summary"><strong>{own.length}</strong><span>verified agents</span><strong>{active}</strong><span>active now</span></div>
    <div className="ops-company-grid"><Stat label="Next SEO run" value={rows.find(r => /seo|blog/i.test(r.name || ''))?.next_run || rows.find(r => /seo|blog/i.test(r.name || ''))?.nextRun} /><Stat label="Next production" value={rows.find(r => /production|publish/i.test(r.name || ''))?.next_run || rows.find(r => /production|publish/i.test(r.name || ''))?.nextRun} /><Stat label="Retry policy" value={retry?.retry_behavior || retry?.retryBehavior || 'Unavailable'} /><Stat label="Today cost" value="Unavailable" /></div>
    <div className="ops-company-foot"><div><b>Latest</b><span>{latest?.message || 'Unavailable'}</span></div><div><b>Attention</b><span>{blockers.length ? blockers.map(a => a.error_state || normalizeStatus(a.current_status)).join(' · ') : 'None observed'}</span></div><div><b>Approval</b><span>{company.id === 'ssg-classes' ? 'Manual publish required' : 'No approval observed'}</span></div></div>
  </article>;
}

export function CompaniesView({ agents = [], automations = [], activity = [] }) {
  return <div className="ops-page"><header className="ops-hero"><div><div className="ops-kicker">SCOTTISH GROUP COMPANIES · PORTFOLIO CONTROL</div><h2>One operating view.<br /><em>Four distinct businesses.</em></h2><p>See ownership, momentum, attention and operational truth without flattening the companies into one generic dashboard.</p></div><Pill variant="live">SNAPSHOT SURFACE</Pill></header><div className="ops-company-grid">{COMPANY_DEFS.map(company => <CompanyCard key={company.id} company={company} agents={agents} automations={automations} activity={activity} />)}</div></div>;
}

export function TeamsView({ agents = [], automations = [] }) {
  return <div className="ops-page"><header className="ops-hero ops-hero-compact"><div><div className="ops-kicker">TEAM OPERATING SYSTEM</div><h2>Teams with <em>clear ownership.</em></h2><p>Each team is tied to a company, a purpose, a workload and a real operational signal.</p></div><div className="ops-team-count"><strong>{TEAM_DEFS.length}</strong><span>defined teams</span></div></header><div className="ops-team-grid">{TEAM_DEFS.map(team => <TeamCard key={team.id} team={team} agents={agents} automations={automations} />)}</div></div>;
}

export function ContentPipelineView({ automations = [] }) {
  return <div className="ops-page"><header className="ops-hero ops-hero-compact"><div><div className="ops-kicker">CONTENT PIPELINE · SEO TO DELIVERY</div><h2>The work moves through <em>visible stages.</em></h2><p>SSG, PFW, SHI and SWT remain distinct while the operating sequence stays easy to follow.</p></div></header><div className="ops-company-grid">{COMPANY_DEFS.map(company => { const rows = companyAutomationRows(automations, company); return <article className="ops-pipeline-card" style={{ '--company-color': company.color }} key={company.id}><div className="ops-kicker">{company.short}</div><h3>{company.name}</h3><div className="ops-stage-row">{['SEO', 'Production', 'QA', 'Publish'].map(stage => <span key={stage} className="ops-stage">{stage}</span>)}</div><div className="ops-pipeline-jobs">{rows.length ? rows.map(job => <div key={job.id || job.name}><b>{job.name}</b><span>{job.schedule_display || job.schedule || 'Unavailable'} · {job.retry_behavior || job.retryBehavior || 'Retry unavailable'}</span></div>) : <div className="ops-empty">No automation rows observed. This is not a zero-cost or zero-job claim.</div>}</div></article>; })}</div></div>;
}
