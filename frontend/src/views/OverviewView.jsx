import MetricCard from '../components/MetricCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import AgentAvatar from '../components/AgentAvatar.jsx';
import ConnectionStatus from '../components/ConnectionStatus.jsx';
import ActivityEvent from '../components/ActivityEvent.jsx';
import EmptyState from '../components/EmptyState.jsx';
import VisualHQ from '../visual/VisualHQ.jsx';
import RecentDeliverables from '../visual/RecentDeliverables.jsx';
import TasksByDay from '../visual/TasksByDay.jsx';
import { relTime, fmtNumber } from '../lib/format.js';

export default function OverviewView({
  agents, tasks, activity, metrics, summary, outputs, tasksByDay,
  apiOnline, dbAvailable, lastPoll, refresh, companyFilter,
  onSelectAgent,
}) {
  const todayTasks = tasks.filter(t => {
    if (!t.created_at) return false;
    const d = new Date(t.created_at);
    const now = new Date();
    return d.toDateString() === now.toDateString();
  });

  const workingAgents = agents.filter(a => a.current_status === 'WORKING');
  const idleAgents    = agents.filter(a => a.current_status === 'IDLE' || a.current_status === 'INBOX');
  const blockedAgents = agents.filter(a => a.current_status === 'BLOCKED');
  const failedAgents  = agents.filter(a => a.current_status === 'FAILED');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <header className="section-head">
        <div>
          <h2>Overview</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            Real-time state of every Hermes agent, task, and automation.
          </div>
        </div>
        <ConnectionStatus apiOnline={apiOnline} dbAvailable={dbAvailable} lastPoll={lastPoll} />
      </header>

      {/* KPI grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 'var(--sp-4)',
      }}>
        <MetricCard label="Registered agents" value={summary.total} accent="accent" sub={`${summary.working} working · ${idleAgents.length} idle`} />
        <MetricCard label="Tasks running"      value={workingAgents.length} accent={workingAgents.length > 0 ? 'ok' : 'neutral'} sub={`${metrics?.total_tasks ?? '—'} total`} />
        <MetricCard label="Completed today"   value={metrics?.tasks_completed_today ?? 0} accent="ok" sub={`${metrics?.tasks_completed_week ?? '—'} this week`} />
        <MetricCard label="Needs approval"    value={summary.needsApproval} accent={summary.needsApproval > 0 ? 'warn' : 'neutral'} sub="Items waiting on you" />
        <MetricCard label="Blocked"           value={summary.blocked} accent={summary.blocked > 0 ? 'danger' : 'neutral'} sub="Active blockers" />
        <MetricCard label="Failed"            value={summary.failed} accent={summary.failed > 0 ? 'danger' : 'neutral'} sub="Recent failures" />
        <MetricCard label="Cost today"        value={null} accent="neutral" sub="Unavailable — no token data in provider logs" />
        <MetricCard label="Cost this month"   value={null} accent="neutral" sub="Unavailable — no token data in provider logs" />
      </div>

      {/* Featured Visual HQ */}
      <VisualHQ
        agents={agents}
        companyFilter={companyFilter}
        onOpenFull={onSelectAgent}
      />

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--sp-5)' }}>
        {/* Active agents */}
        <section className="card">
          <header className="section-head">
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
              Active agents
            </h3>
            <span style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)' }}>{workingAgents.length} working</span>
          </header>
          {workingAgents.length === 0 ? (
            <EmptyState icon="○" title="No agents working" sub="When an agent picks up a task it will appear here. Idle agents remain visible on the Agents page." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {workingAgents.slice(0, 8).map(a => (
                <div key={a.profile_id} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '8px 10px', borderRadius: 8,
                  background: 'var(--bg-subtle)',
                }}>
                  <AgentAvatar agent={a} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{a.display_name}</div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                      {a.current_task_title || a.role}
                    </div>
                  </div>
                  <StatusBadge status={a.current_status} size="sm" />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Deliverables — real outputs from filesystem */}
        {outputs && outputs.length > 0 && <RecentDeliverables outputs={outputs} />}

        {/* Tasks by day — real activity from kanban.db */}
        {tasksByDay && tasksByDay.by_day && Object.keys(tasksByDay.by_day).length > 0 && (
          <TasksByDay data={tasksByDay} />
        )}

        {/* Recent activity */}
        <section className="card">
          <header className="section-head">
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>Recent activity</h3>
            <button type="button" onClick={refresh} style={{ fontSize: 'var(--fs-xs)' }}>Refresh</button>
          </header>
          {activity.length === 0 ? (
            <EmptyState icon="⌁" title="No activity yet" />
          ) : (
            <div>
              {activity.slice(0, 6).map((ev, i) => (
                <ActivityEvent key={i} event={ev} />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Automations health strip */}
      <section className="card" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--sp-4)' }}>
        <HealthBox label="Scheduled automations" value={metrics?.active_automations ?? '—'} sub="Active cron jobs" />
        <HealthBox label="Total automations"     value={metrics?.total_automations ?? '—'} sub="Across all companies" />
        <HealthBox label="Healthy cron jobs"     value="—" sub="See Automations page for detail" />
      </section>
    </div>
  );
}

function HealthBox({ label, value, sub }) {
  return (
    <div>
      <div className="label-eyebrow">{label}</div>
      <div style={{
        fontFamily: 'var(--font-display)',
        fontSize: 'var(--fs-2xl)', fontWeight: 600,
        marginTop: 4, color: 'var(--text)',
      }}>{value === null || value === undefined ? '—' : fmtNumber(value)}</div>
      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{sub}</div>
    </div>
  );
}