import { useMemo, useState } from 'react';

const STATUS = {
  working: ['Working', 'cc8c4a'],
  idle: ['Idle', '7b8794'],
  blocked: ['Blocked', 'b85c5c'],
  failed: ['Failed', 'b85c5c'],
  needs_approval: ['Needs approval', 'b7934a'],
  waiting_approval: ['Needs approval', 'b7934a'],
  scheduled: ['Scheduled', '557b96'],
};

function safeArray(value, key) {
  if (Array.isArray(value)) return value;
  if (value && Array.isArray(value[key])) return value[key];
  return [];
}

function statusFor(value) {
  const key = String(value || 'idle').toLowerCase().replaceAll(' ', '_');
  return STATUS[key] || [key || 'Unknown', '7b8794'];
}

function countMatching(items, predicate) {
  return items.filter(predicate).length;
}

function money(record) {
  const value = record?.cost ?? record?.actual_cost ?? record?.total_cost;
  return Number.isFinite(Number(value)) ? `$${Number(value).toFixed(2)}` : 'Unavailable';
}

function sourceLabel(value) {
  if (value === 'static-configuration' || value === 'static-fallback') return 'Configuration snapshot';
  if (value === 'live-kv') return 'Live KV snapshot';
  return 'Observed source';
}

function Metric({ label, value, detail, tone = 'plain' }) {
  return <div className={`cc-metric cc-metric--${tone}`}>
    <div className="cc-eyebrow">{label}</div>
    <strong>{value}</strong>
    <span>{detail}</span>
  </div>;
}

function Section({ eyebrow, title, action, children, className = '' }) {
  return <section className={`cc-section ${className}`}>
    <div className="cc-section-head">
      <div><div className="cc-eyebrow">{eyebrow}</div><h2>{title}</h2></div>
      {action}
    </div>
    {children}
  </section>;
}

function StatusPill({ value }) {
  const [label, color] = statusFor(value);
  return <span className="cc-status"><i style={{ background: `#${color}` }} />{label}</span>;
}

export default function CommandCenterView({
  agents = [], tasks = [], activity = [], approvals, automation, companies = [], usage,
  cronHealth, apiOnline, dbAvailable, lastPoll, onNavigate, onSelectAgent, refresh,
}) {
  const [company, setCompany] = useState('all');
  const approvalItems = safeArray(approvals, 'approvals');
  const cronItems = safeArray(automation, 'all_crons').length
    ? safeArray(automation, 'all_crons')
    : safeArray(automation, 'business_automations');
  const visibleAgents = useMemo(() => company === 'all' ? agents : agents.filter(a =>
    [a.brand, a.company, a.company_id, a.profile_id].some(v => String(v || '').toLowerCase().includes(company.toLowerCase()))
  ), [agents, company]);
  const work = countMatching(visibleAgents, a => ['working', 'WORKING'].includes(a.current_status || a.status));
  const failed = countMatching(visibleAgents, a => ['failed', 'FAILED', 'blocked', 'BLOCKED'].includes(a.current_status || a.status));
  const attention = [...approvalItems, ...visibleAgents.filter(a => ['failed', 'FAILED', 'blocked', 'BLOCKED', 'needs_approval', 'KAREL_APPROVAL'].includes(a.current_status || a.status))];
  const lastUpdated = lastPoll ? new Date(lastPoll).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Not yet';
  const dataState = !apiOnline ? 'Offline' : !dbAvailable ? 'Connected · source unavailable' : 'Read-only operational view';

  return <div className="cc-page">
    <header className="cc-hero">
      <div>
        <div className="cc-kicker">SCOTTISH GROUP COMPANIES · AI OPERATIONS</div>
        <h1>Command Center</h1>
        <p>One verified view of agents, automations, approvals, and delivery risk.</p>
      </div>
      <div className="cc-hero-meta">
        <span className={`cc-live-dot ${apiOnline ? 'is-live' : 'is-offline'}`} />
        <span>{dataState}</span>
        <button type="button" onClick={refresh}>Refresh</button>
      </div>
    </header>

    <div className="cc-filter-row">
      <span className="cc-eyebrow">Scope</span>
      <button type="button" className={company === 'all' ? 'is-selected' : ''} onClick={() => setCompany('all')}>All companies</button>
      {companies.map(c => <button key={c.id || c.name} type="button" className={company === (c.id || c.name) ? 'is-selected' : ''} onClick={() => setCompany(c.id || c.name)}>{c.short_code || c.name}</button>)}
      <span className="cc-updated">Last refresh {lastUpdated} · Mountain Time</span>
    </div>

    <div className="cc-metrics">
      <Metric label="Primary agents" value={visibleAgents.length || 'Unavailable'} detail="Verified roster" />
      <Metric label="Working now" value={work || 0} detail="Current state" tone={work ? 'good' : 'plain'} />
      <Metric label="Needs attention" value={attention.length || 0} detail="Human decision or blocker" tone={attention.length ? 'warn' : 'good'} />
      <Metric label="Failed / blocked" value={failed || 0} detail="Observed state" tone={failed ? 'danger' : 'plain'} />
      <Metric label="OpenRouter" value={usage?.available ? money(usage) : 'Unavailable'} detail="Attributable data only" />
      <Metric label="Higgsfield" value="Unavailable" detail="Credits source not connected" />
    </div>

    <div className="cc-grid cc-grid--main">
      <Section eyebrow="Priority queue" title="Needs your attention" action={<button type="button" onClick={() => onNavigate('approvals')}>Open approvals →</button>} className="cc-attention">
        {attention.length === 0 ? <div className="cc-empty"><strong>Nothing requires a decision.</strong><span>Routine successful activity is intentionally kept out of this queue.</span></div> : <div className="cc-list">{attention.slice(0, 8).map((item, index) => <div className="cc-list-row" key={item.id || item.approval_id || item.profile_id || index}><div><strong>{item.title || item.task_title || item.display_name || 'Operational exception'}</strong><span>{item.reason || item.role || item.status || 'Review required'}</span></div><StatusPill value={item.status || item.current_status || 'needs_approval'} /></div>)}</div>}
      </Section>

      <Section eyebrow="Execution" title="Agents working now" action={<button type="button" onClick={() => onNavigate('agents')}>View studio →</button>}>
        {visibleAgents.filter(a => ['working', 'WORKING'].includes(a.current_status || a.status)).slice(0, 6).map(agent => <button type="button" className="cc-agent-row" key={agent.profile_id || agent.id} onClick={() => onSelectAgent(agent)}><span className="cc-avatar">{String(agent.display_name || agent.name || '?').slice(0, 1)}</span><span><strong>{agent.display_name || agent.name}</strong><small>{agent.current_task_title || agent.role || 'Current task unavailable'}</small></span><StatusPill value={agent.current_status || agent.status} /></button>)}
        {!work && <div className="cc-empty"><strong>No verified agents are working now.</strong><span>Idle is a real state, not a missing-data placeholder.</span></div>}
      </Section>
    </div>

    <div className="cc-grid cc-grid--lower">
      <Section eyebrow="Fleet schedule" title="Automation health" action={<button type="button" onClick={() => onNavigate('automations')}>All automations →</button>}>
        {cronItems.length ? <div className="cc-table">{cronItems.slice(0, 7).map(job => <div className="cc-table-row" key={job.id || job.cron_id}><div><strong>{job.display_label || job.name || 'Automation'}</strong><span>{job.schedule_display || job.schedule || 'Schedule unavailable'} · {job.business_unit || job.profile || 'Profile unavailable'}</span></div><StatusPill value={job.status || (job.enabled === false ? 'blocked' : 'scheduled')} /></div>)}</div> : <div className="cc-empty"><strong>Automation inventory unavailable.</strong><span>No static fallback is substituted for missing live run history.</span></div>}
        {cronHealth?.status && <div className="cc-source-note">Health source: {cronHealth.status}</div>}
      </Section>

      <Section eyebrow="Content operations" title="What is moving today" action={<button type="button" onClick={() => onNavigate('activity')}>Activity →</button>}>
        {tasks.slice(0, 6).map(task => <div className="cc-table-row" key={task.task_id || task.id}><div><strong>{task.title || task.task_type || 'Untitled operational task'}</strong><span>{task.assignee || 'Assignee unavailable'} · {task.current_stage || task.workflow_stage || task.status || 'State unavailable'}</span></div><StatusPill value={task.status} /></div>)}
        {!tasks.length && <div className="cc-empty"><strong>No content tasks returned.</strong><span>Pipeline data is not simulated.</span></div>}
      </Section>
    </div>

    <Section eyebrow="Chronological record" title="Recent activity" action={<span className="cc-source-note">{activity.length} observed events</span>}>
      {activity.length ? <div className="cc-activity">{activity.slice(0, 8).map((event, index) => <div className="cc-activity-row" key={event.id || event.event_id || index}><span className="cc-activity-line" /><div><strong>{event.title || event.kind || event.event_type || 'Operational event'}</strong><span>{event.description || event.message || event.agent || 'Event detail unavailable'}</span></div><time>{event.created_at || event.timestamp || 'Time unavailable'}</time></div>)}</div> : <div className="cc-empty"><strong>No activity events returned.</strong><span>This surface will not invent routine activity.</span></div>}
    </Section>

    <footer className="cc-footer">Data source status · {sourceLabel(automation?.data_source)} · Costs marked Unavailable when attribution is missing · Read-only surface</footer>
  </div>;
}

export { statusFor };
