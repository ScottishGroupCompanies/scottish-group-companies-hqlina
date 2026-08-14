import { useMemo, useState } from 'react';

import { useOperations, useOperationsSelector } from '../app/OperationsProvider.js';
import { buildCommandCenterModel, formatCanonicalCost } from './commandCenterModel.js';

const STATUS = {
  working: ['Working', 'working'], idle: ['Idle', 'idle'], blocked: ['Blocked', 'danger'],
  failed: ['Failed', 'danger'], error: ['Error', 'danger'], needs_attention: ['Needs attention', 'warning'],
  needs_approval: ['Needs approval', 'warning'], waiting_approval: ['Needs approval', 'warning'],
  pending: ['Pending', 'warning'], requested: ['Pending', 'warning'], scheduled: ['Scheduled', 'info'], demo: ['Demo', 'info'],
};

function statusFor(value) {
  const key = String(value || 'idle').toLowerCase().replaceAll(' ', '_');
  return STATUS[key] || [key || 'Unknown', 'idle'];
}

function StatusLabel({ value }) {
  const [label, tone] = statusFor(value);
  return <span className={`cc-status cc-status--${tone}`}><i />{label}</span>;
}

function EmptyModule({ title, detail }) {
  return <div className="cc-empty"><strong>{title}</strong><span>{detail}</span></div>;
}

function SectionHead({ title, action }) {
  return <div className="cc-section-head"><h2>{title}</h2>{action}</div>;
}

function PulseRing({ available, total, working, attention }) {
  const safeTotal = Math.max(total, 1);
  const workingShare = available ? (working / safeTotal) * 100 : 0;
  const attentionShare = available ? (attention / safeTotal) * 100 : 0;
  const style = available ? {
    '--working-share': `${workingShare}%`,
    '--attention-share': `${workingShare + attentionShare}%`,
  } : undefined;
  return <div className={`cc-pulse-ring${available ? '' : ' is-empty'}`} style={style} aria-label={available ? `${working} working and ${attention} needing attention` : 'Agent state unavailable'}>
    <div><strong>{available ? `${Math.round(workingShare)}%` : '—'}</strong><span>{available ? 'working' : 'waiting'}</span></div>
  </div>;
}

function connectionCopy(mode) {
  if (mode === 'demo') return ['DEMO', 'Fixture data for interface validation'];
  if (mode === 'stale') return ['STALE', 'Showing the last successful operational snapshot'];
  if (mode === 'live') return ['LIVE', 'Operational source connected'];
  return ['OFFLINE', 'Operational source unavailable'];
}

function summaryCopy(view) {
  if (!view.available) return 'Last known operational state will appear here when available.';
  return `${view.workingAgents.length} agents working, ${view.automations.length} automations observed, ${view.pendingApprovals.length} approvals waiting.`;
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
  }), [operations.status, operations.sourceMode, operations.connectionState, operations.freshness, operations.lastSuccessfulRefreshAt, operations.error]);
  const view = useOperationsSelector(useMemo(
    () => model => buildCommandCenterModel(model, company, providerState),
    [company, providerState],
  ));

  const lastUpdated = view.freshness.lastSuccessfulRefreshAt
    ? new Date(view.freshness.lastSuccessfulRefreshAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'No successful sync';
  const [connectionLabel, connectionDetail] = connectionCopy(view.freshness.mode);
  const agentCounts = {
    working: view.workingAgents.length,
    waiting: view.attentionAgents.length,
    idle: Math.max(0, view.agents.length - view.workingAgents.length - view.attentionAgents.length),
  };
  const companyOperations = view.officialCompanies.map(item => ({
    ...item,
    agents: view.agents.filter(agent => agent.companyId === item.id),
    tasks: view.tasks.filter(task => task.companyId === item.id),
    automations: view.automations.filter(automation => automation.companyId === item.id),
  }));

  return <div className={`cc-page cc-page--${view.freshness.mode}`}>
    <header className="cc-hero">
      <div className="cc-hero-copy">
        <span className="cc-kicker">Agent Operations</span>
        <h1>Scottish Group Operations</h1>
        <p>{summaryCopy(view)}</p>
      </div>
      <div className="cc-connection">
        <div className="cc-connection-line"><span className="cc-connection-dot" /><strong>{connectionLabel}</strong></div>
        <span>{connectionDetail}</span>
        <small>Last sync: {lastUpdated}</small>
        <button type="button" onClick={() => operations.refresh()}>Refresh source</button>
      </div>
    </header>

    <div className="cc-scope" aria-label="Company scope">
      <span>Company scope</span>
      <div>
        <button type="button" className={company === 'all' ? 'is-selected' : ''} onClick={() => setCompany('all')}>All</button>
        {view.officialCompanies.map(item => <button key={item.id} type="button" className={company === item.id ? 'is-selected' : ''} onClick={() => setCompany(item.id)}>{item.shortCode}</button>)}
      </div>
    </div>

    <div className="cc-primary-grid">
      <section className="cc-pulse">
        <SectionHead title="Operations pulse" />
        <div className="cc-pulse-body">
          <div className="cc-pulse-total"><strong>{view.available ? view.agents.length : '—'}</strong><span>Agents in scope</span></div>
          <PulseRing available={view.available} total={view.agents.length} working={agentCounts.working} attention={agentCounts.waiting} />
          {view.available ? <div className="cc-pulse-states">
            <div><i className="is-working" /><strong>{agentCounts.working}</strong><span>Working</span></div>
            <div><i /><strong>{agentCounts.idle}</strong><span>Idle</span></div>
            <div><i className="is-warning" /><strong>{agentCounts.waiting}</strong><span>Waiting</span></div>
            <div><i className="is-warning" /><strong>{view.pendingApprovals.length}</strong><span>Approvals</span></div>
          </div> : <p className="cc-muted-message">Operational source unavailable.<br />Connect or refresh to restore live telemetry.</p>}
        </div>
      </section>

      <section className="cc-attention">
        <SectionHead title="Needs your attention" action={<button type="button" onClick={() => onNavigate?.('approvals')}>Open approvals</button>} />
        {!view.available ? <EmptyModule title="Queue not connected" detail="Approval requests and operational exceptions will appear here." />
          : view.attentionItems.length === 0 && view.automationExceptions.length === 0 ? <EmptyModule title="No decisions waiting" detail="There are no verified blockers or approvals in this scope." />
            : <div className="cc-priority-list">{[...view.attentionItems, ...view.automationExceptions].slice(0, 6).map(item => <div key={item.id} className="cc-priority-row"><div><strong>{item.title || item.displayName || 'Operational exception'}</strong><span>{item.status || 'Review required'}</span></div><StatusLabel value={item.status || 'needs_attention'} /></div>)}</div>}
      </section>
    </div>

    <section className="cc-live-operations">
      <SectionHead title="Live operations" action={<button type="button" onClick={() => onNavigate?.('agents')}>Open agents</button>} />
      {!view.available ? <EmptyModule title="Company operations unavailable" detail="No agent, task, or automation counts are inferred while offline." /> : <div className="cc-company-strip">
        {companyOperations.filter(item => company === 'all' || item.id === company).map(item => <div className="cc-company-row" key={item.id}><div><strong>{item.shortCode}</strong><span>{item.name}</span></div><div><strong>{item.agents.filter(agent => agent.status === 'working').length}</strong><span>working</span></div><div><strong>{item.tasks.length}</strong><span>tasks</span></div><div><strong>{item.automations.length}</strong><span>automations</span></div></div>)}
      </div>}
    </section>

    <div className="cc-intelligence-grid">
      <section className="cc-cost">
        <SectionHead title="Cost intelligence" action={<button type="button" onClick={() => onNavigate?.('models')}>View costs</button>} />
        <div className="cc-cost-value"><strong>{view.available ? formatCanonicalCost(view.costs.actualCostUsd) : 'Not connected'}</strong><span>Actual attributed API cost</span></div>
        <div className="cc-cost-meta"><span>Known records</span><strong>{view.available ? view.costs.knownCostRecordCount : 'Not available'}</strong></div>
      </section>

      <section className="cc-activity">
        <SectionHead title="Recent activity" action={<button type="button" onClick={() => onNavigate?.('activity')}>View activity</button>} />
        {!view.available ? <EmptyModule title="Activity not connected" detail="Events will appear after a successful operational snapshot." />
          : view.activity.length ? <div className="cc-activity-list">{view.activity.slice(0, 5).map(event => <div className="cc-activity-row" key={event.id}><time>{event.occurredAt ? new Date(event.occurredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Time unavailable'}</time><div><strong>{event.eventType || 'Operational event'}</strong><span>{event.message || 'Event detail unavailable'}</span></div></div>)}</div>
            : <EmptyModule title="No recent events" detail="No verified operational activity is available in this scope." />}
      </section>
    </div>

    {view.available && view.workingAgents.length > 0 && <section className="cc-working-agents">
      <SectionHead title="Working now" />
      <div>{view.workingAgents.slice(0, 8).map(agent => <button type="button" key={agent.id} onClick={() => onSelectAgent?.(agent)}><span className="cc-avatar">{String(agent.displayName || '?').slice(0, 1)}</span><span><strong>{agent.displayName}</strong><small>{agent.teamId || 'Team unavailable'}</small></span><StatusLabel value={agent.status} /></button>)}</div>
    </section>}

    <footer className="cc-footer">Canonical operational model. Missing cost and activity remain unavailable.</footer>
  </div>;
}

export { statusFor };
