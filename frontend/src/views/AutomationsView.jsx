import { useMemo } from 'react';
import { COMPANY_DEFS, companyFor, fmtDate, truthLabel } from '../lib/operations.js';

function Pill({ children, tone = 'muted' }) {
  return <span className={`auto-pill auto-pill--${tone}`}>{children}</span>;
}

function jobCompany(job) {
  return companyFor(job.company || job.business_unit || job.name);
}

function AutomationRow({ job }) {
  const status = String(job.status || job.last_status || 'Unavailable');
  const tone = /fail|error|block/i.test(status) ? 'danger' : /healthy|ok|complete|success/i.test(status) ? 'live' : 'muted';
  return <div className="auto-row"><div className="auto-row-head"><strong>{job.name || job.display_label || 'Automation'}</strong><Pill tone={tone}>{status}</Pill></div><div className="auto-row-meta">Job ID: {truthLabel(job.id)} · Schedule: {truthLabel(job.schedule_display || job.schedule)}</div><div className="auto-row-timing"><span>Next<strong>{fmtDate(job.next_run || job.nextRun)}</strong></span><span>Last run<strong>{fmtDate(job.last_run || job.lastRun)}</strong></span><span>Retry<strong>{truthLabel(job.retry_behavior || job.retryBehavior)}</strong></span></div>{(job.blocker || job.last_error) && <div className="auto-blocker">Blocker: {job.blocker || job.last_error}</div>}</div>;
}

function AutomationGroup({ company, jobs, compatibility = false }) {
  return <section className={`auto-group${compatibility ? ' auto-group--compatibility' : ''}`}><header><div><span>{compatibility ? 'Compatibility scope' : company.short}</span><h3>{company.name}</h3></div><Pill tone={jobs.length ? 'live' : 'muted'}>{jobs.length} jobs</Pill></header>{compatibility && <p className="auto-compatibility-note">Non-official operating scope retained for automation continuity.</p>}{jobs.length ? jobs.map(job => <AutomationRow key={job.id || job.name} job={job} />) : <div className="auto-empty">No automation rows were observed for this scope. This does not imply zero usage or cost.</div>}</section>;
}

export default function AutomationsView({ automation }) {
  const jobs = automation?.all_crons || automation?.cron_summary || automation?.crons || automation?.automations || [];
  const groups = useMemo(() => COMPANY_DEFS.map(company => ({ company: company.id === 'ssg-classes' ? { ...company, name: 'Scottish Stained Glass' } : company, jobs: jobs.filter(job => jobCompany(job)?.id === company.id) })), [jobs]);
  const officialGroups = groups.filter(group => group.company.id !== 'pfw');
  const compatibilityGroups = groups.filter(group => group.company.id === 'pfw');
  return <div className="auto-page"><header className="section-head"><div><h2>Automations</h2><div>Schedules, outcomes and retry behavior across official and compatibility scopes.</div></div><Pill tone={jobs.length ? 'live' : 'muted'}>{jobs.length ? 'LIVE DATA' : 'NO DATA OBSERVED'}</Pill></header><section><div className="auto-section-head"><div><span>Official operations</span><h3>SGC company automations</h3></div><small>Scottish Stained Glass, Window Tinting and Home Improvements</small></div><div className="auto-grid">{officialGroups.map(group => <AutomationGroup key={group.company.id} {...group} />)}</div></section><section className="auto-compatibility"><div className="auto-section-head"><div><span>Compatibility automations</span><h3>Incubating and legacy scopes</h3></div><small>Operationally visible, outside the official SGC portfolio.</small></div><div className="auto-grid">{compatibilityGroups.map(group => <AutomationGroup compatibility key={group.company.id} {...group} />)}</div></section><section className="auto-markers"><span>Required workflow markers</span><div>{['SSG SEO','SSG Preflight','SSG Production','SSG Watchdog','SSG Final verification','Manual publish required','PFW SEO','PFW Production','PFW Deployment','SHI SEO','SHI Production','SHI Retry','WordPress publish','Hero image gates'].map(marker => <Pill key={marker}>{marker}</Pill>)}</div><p>Markers identify required operating stages. A marker is not presented as a successful run unless a real automation row reports it.</p></section></div>;
}
