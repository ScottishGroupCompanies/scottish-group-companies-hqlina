import { useMemo, useState } from 'react';

import { useOperations, useOperationsSelector } from '../app/OperationsProvider.js';
import { buildCommandCenterModel, formatCanonicalCost } from './commandCenterModel.js';

const STATUS = {
  working: ['Working', 'cc8c4a'],
  idle: ['Idle', '7b8794'],
  blocked: ['Blocked', 'b85c5c'],
  failed: ['Failed', 'b85c5c'],
  error: ['Error', 'b85c5c'],
  needs_attention: ['Needs attention', 'b7934a'],
  needs_approval: ['Needs approval', 'b7934a'],
  waiting_approval: ['Needs approval', 'b7934a'],
  pending: ['Pending', 'b7934a'],
  requested: ['Pending', 'b7934a'],
  scheduled: ['Scheduled', '557b96'],
  demo: ['Demo', '557b96'],
};

function statusFor(value) {
  const key = String(value || 'idle').toLowerCase().replaceAll(' ', '_');
  return STATUS[key] || [key || 'Unknown', '7b8794'];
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

function metricValue(available, value) {
  return available ? value : 'Unavailable';
}

function freshnessLabel(view) {
  if (view.freshness.mode === 'demo') return 'DEMO · Explicit fixture data';
  if (view.freshness.mode === 'stale') return 'STALE · Last-known-good data';
  if (view.freshness.mode === 'live') return 'LIVE · Current operational snapshot';
  return 'OFFLINE · Operational data unavailable';
}

export default function CommandCenterView({ onNavigate, onSelectAgent }) {
  const operations = useOperations();
  const [company, setCompany] = useState('all');
  const providerState = useMemo(() => ({
    status: operations.status,
    sourceMode: operations.sourceMode,
    connectionState: operations.connectionState,
    freshness: operations.freshness,
    lastSuccessfulRefreshAt: operations.lastSuccessfulRefreshAt,
    error: operations.error,
  }), [
    operations.status,
    operations.sourceMode,
    operations.connectionState,
    operations.freshness,
    operations.lastSuccessfulRefreshAt,
    operations.error,
  ]);
  const view = useOperationsSelector(useMemo(
    () => model => buildCommandCenterModel(model, company, providerState),
    [company, providerState],
  ));

  const lastUpdated = view.freshness.lastSuccessfulRefreshAt
    ? new Date(view.freshness.lastSuccessfulRefreshAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Not yet';
  const connectionLabel = freshnessLabel(view);
  const isCurrent = view.freshness.mode === 'live';

  return <div className="cc-page">
    <header className="cc-hero">
      <div>
        <div className="cc-kicker">SCOTTISH GROUP COMPANIES · AI OPERATIONS</div>
        <h1>Command Center</h1>
        <p>One verified view of agents, automations, approvals, and delivery risk.</p>
      </div>
      <div className="cc-hero-meta">
        <span className={`cc-live-dot ${isCurrent ? 'is-live' : 'is-offline'}`} />
        <span>{connectionLabel}</span>
        <button type="button" onClick={() => operations.refresh()}>Refresh</button>
      </div>
    </header>

    <div className="cc-filter-row">
      <span className="cc-eyebrow">Scope</span>
      <button type="button" className={company === 'all' ? 'is-selected' : ''} onClick={() => setCompany('all')}>All companies</button>
      {view.officialCompanies.map(item => <button
        key={item.id}
        type="button"
        className={company === item.id ? 'is-selected' : ''}
        onClick={() => setCompany(item.id)}
      >{item.shortCode}</button>)}
      <span className="cc-updated">Last successful refresh {lastUpdated} · Mountain Time</span>
    </div>

    <div className="cc-metrics">
      <Metric label="Operational agents" value={metricValue(view.available, view.agents.length)} detail="Official company scope" />
      <Metric label="Working now" value={metricValue(view.available, view.workingAgents.length)} detail="Current canonical state" tone={view.workingAgents.length ? 'good' : 'plain'} />
      <Metric label="Needs attention" value={metricValue(view.available, view.attentionItems.length)} detail="Approval or operational exception" tone={view.attentionItems.length ? 'warn' : 'good'} />
      <Metric label="Automation exceptions" value={metricValue(view.available, view.automationExceptions.length)} detail="Failed, blocked, disabled, or error" tone={view.automationExceptions.length ? 'danger' : 'plain'} />
      <Metric label="Actual API cost" value={view.available ? formatCanonicalCost(view.costs.actualCostUsd) : 'Unavailable'} detail="Official SGC attribution only" />
      <Metric label="Pending approvals" value={metricValue(view.available, view.pendingApprovals.length)} detail="Awaiting a decision" tone={view.pendingApprovals.length ? 'warn' : 'plain'} />
    </div>

    <div className="cc-grid cc-grid--main">
      <Section eyebrow="Priority queue" title="Needs your attention" action={<button type="button" onClick={() => onNavigate?.('approvals')}>Open approvals →</button>} className="cc-attention">
        {!view.available ? <div className="cc-empty"><strong>Operational queue unavailable.</strong><span>{connectionLabel}</span></div>
          : view.attentionItems.length === 0 ? <div className="cc-empty"><strong>Nothing requires a decision.</strong><span>Routine successful activity is intentionally kept out of this queue.</span></div>
            : <div className="cc-list">{view.attentionItems.slice(0, 8).map(item => <div className="cc-list-row" key={item.id}><div><strong>{item.title || item.displayName || 'Operational exception'}</strong><span>{item.status || 'Review required'}</span></div><StatusPill value={item.status || 'needs_attention'} /></div>)}</div>}
      </Section>

      <Section eyebrow="Execution" title="Agents working now" action={<button type="button" onClick={() => onNavigate?.('agents')}>View studio →</button>}>
        {view.available && view.workingAgents.slice(0, 6).map(agent => <button type="button" className="cc-agent-row" key={agent.id} onClick={() => onSelectAgent?.(agent)}><span className="cc-avatar">{String(agent.displayName || '?').slice(0, 1)}</span><span><strong>{agent.displayName}</strong><small>Current task unavailable</small></span><StatusPill value={agent.status} /></button>)}
        {!view.available ? <div className="cc-empty"><strong>Agent status unavailable.</strong><span>No operational success is inferred while offline.</span></div>
          : !view.workingAgents.length && <div className="cc-empty"><strong>No verified agents are working now.</strong><span>Idle is a real state, not a missing-data placeholder.</span></div>}
      </Section>
    </div>

    <div className="cc-grid cc-grid--lower">
      <Section eyebrow="Fleet schedule" title="Automation health" action={<button type="button" onClick={() => onNavigate?.('automations')}>All automations →</button>}>
        {view.available && view.automations.length ? <div className="cc-table">{view.automations.slice(0, 7).map(job => <div className="cc-table-row" key={job.id}><div><strong>{job.displayName}</strong><span>{job.schedule || 'Schedule unavailable'}</span></div><StatusPill value={job.status || (job.enabled === false ? 'blocked' : 'scheduled')} /></div>)}</div> : <div className="cc-empty"><strong>Automation inventory unavailable.</strong><span>No fallback inventory is substituted.</span></div>}
      </Section>

      <Section eyebrow="Content operations" title="What is moving today" action={<button type="button" onClick={() => onNavigate?.('activity')}>Activity →</button>}>
        {view.available && view.tasks.slice(0, 6).map(task => <div className="cc-table-row" key={task.id}><div><strong>{task.title}</strong><span>{task.assigneeAgentId || 'Assignee unavailable'} · {task.workflowStage || task.status || 'State unavailable'}</span></div><StatusPill value={task.status} /></div>)}
        {(!view.available || !view.tasks.length) && <div className="cc-empty"><strong>Content task data unavailable.</strong><span>Pipeline data is not simulated.</span></div>}
      </Section>
    </div>

    <Section eyebrow="Chronological record" title="Recent activity" action={<span className="cc-source-note">{view.available ? `${view.activity.length} observed events` : 'Unavailable'}</span>}>
      {view.available && view.activity.length ? <div className="cc-activity">{view.activity.map(event => <div className="cc-activity-row" key={event.id}><span className="cc-activity-line" /><div><strong>{event.eventType || 'Operational event'}</strong><span>{event.message || 'Event detail unavailable'}</span></div><time>{event.occurredAt || 'Time unavailable'}</time></div>)}</div> : <div className="cc-empty"><strong>Activity unavailable.</strong><span>This surface will not invent routine activity.</span></div>}
    </Section>

    <footer className="cc-footer">Data state · {connectionLabel} · Costs marked Unavailable when attribution is missing · Read-only surface</footer>
  </div>;
}

export { statusFor };
