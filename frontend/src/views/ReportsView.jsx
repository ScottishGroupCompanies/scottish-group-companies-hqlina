import { useMemo } from 'react';
import MetricCard from '../components/MetricCard.jsx';
import CostDisplay from '../components/CostDisplay.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { fmtNumber } from '../lib/format.js';

export default function ReportsView({ tasks, agents, activity, metrics }) {
  const completed = (tasks || []).filter(t => t.status === 'COMPLETED');
  const failed    = (tasks || []).filter(t => t.status === 'FAILED');
  const blocked   = (tasks || []).filter(t => t.status === 'BLOCKED');

  const todayTasks = (tasks || []).filter(t => t.created_at && sameDay(new Date(t.created_at), new Date()));
  const weekTasks  = (tasks || []).filter(t => t.created_at && withinDays(new Date(t.created_at), 7));

  /* Output by company */
  const byCompany = useMemo(() => {
    const m = new Map();
    const byAgent = new Map();
    for (const a of (agents || [])) byAgent.set(a.profile_id, a.brand);
    for (const t of completed) {
      const brand = byAgent.get(t.assignee) || 'Unknown';
      m.set(brand, (m.get(brand) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [completed, agents]);

  /* Output by agent */
  const byAgent = useMemo(() => {
    const m = new Map();
    for (const t of completed) m.set(t.assignee, (m.get(t.assignee) || 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [completed]);

  const completionRate = tasks?.length ? Math.round((completed.length / tasks.length) * 100) : null;
  const maxCompany = Math.max(1, ...byCompany.map(([, n]) => n));
  const maxAgent   = Math.max(1, ...byAgent.map(([, n]) => n));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <header className="section-head">
        <div>
          <h2>Reports</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            Real totals derived from kanban.db, agent.log and cron/jobs.json.
          </div>
        </div>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--sp-4)' }}>
        <MetricCard label="Output today"  value={todayTasks.length} accent="ok" sub={`${todayTasks.filter(t => t.status === 'COMPLETED').length} completed`} />
        <MetricCard label="Output 7 days" value={weekTasks.length}  accent="ok" sub={`${weekTasks.filter(t => t.status === 'COMPLETED').length} completed`} />
        <MetricCard label="Completion rate" value={completionRate != null ? `${completionRate}%` : null} accent="accent" sub={`${completed.length} of ${tasks?.length || 0} tasks`} />
        <MetricCard label="Failed tasks"  value={failed.length}  accent={failed.length > 0 ? 'danger' : 'neutral'} sub={`${blocked.length} blocked`} />
        <MetricCard label="Pending approvals" value={metrics?.pending_approvals ?? 0} accent={metrics?.pending_approvals > 0 ? 'warn' : 'neutral'} sub="From approvals endpoint" />
        <MetricCard label="Active agents" value={metrics?.active_agents ?? 0} accent="info" sub={`${agents?.length || 0} registered`} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)' }}>
        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Output by company
          </h3>
          {byCompany.length === 0 ? <EmptyState title="No data" /> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {byCompany.map(([name, n]) => (
                <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 160, fontSize: 'var(--fs-sm)', color: 'var(--text)' }}>{name}</span>
                  <div style={{ flex: 1, height: 18, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${(n / maxCompany) * 100}%`, height: '100%', background: 'var(--ok)' }} />
                  </div>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', minWidth: 32, textAlign: 'right' }}>{n}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Top agents by completed tasks
          </h3>
          {byAgent.length === 0 ? <EmptyState title="No data" /> : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {byAgent.map(([name, n]) => (
                <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 160, fontSize: 'var(--fs-sm)', fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>{name}</span>
                  <div style={{ flex: 1, height: 18, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ width: `${(n / maxAgent) * 100}%`, height: '100%', background: 'var(--accent)' }} />
                  </div>
                  <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', minWidth: 32, textAlign: 'right' }}>{n}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <section className="card">
        <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Cost summary
        </h3>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <CostDisplay unavailable note="today" />
          <CostDisplay unavailable note="this week" />
          <CostDisplay unavailable note="this month" />
        </div>
        <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
          Usage data not available from current provider logs.
        </div>
      </section>
    </div>
  );
}

function sameDay(a, b) {
  return a.getFullYear() === b.getFullYear() &&
         a.getMonth() === b.getMonth() &&
         a.getDate() === b.getDate();
}
function withinDays(date, days) {
  return (Date.now() - date.getTime()) / 86400000 <= days;
}