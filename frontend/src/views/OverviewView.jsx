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
import { useEffect, useState } from 'react';

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/* ── Teams Working Now ──────────────────────────────────────────────────── */
function TeamsWorkingNow({ onNavigate }) {
  const [teams, setTeams] = useState(null);

  useEffect(() => {
    fetch(`${API}/api/teams`)
      .then(r => r.ok ? r.json() : null)
      .then(d => d && setTeams(d))
      .catch(() => {});
    const id = setInterval(() =>
      fetch(`${API}/api/teams`).then(r => r.ok ? r.json() : null).then(d => d && setTeams(d)).catch(() => {}),
    20000);
    return () => clearInterval(id);
  }, []);

  if (!teams) return null;

  const fmt = iso => {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d) ? String(iso).slice(0, 16)
      : d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
  };

  return (
    <section className="card">
      <header className="section-head" style={{ marginBottom: 14 }}>
        <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Teams Working Now
        </h3>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          {teams.team_count} teams · {teams.total_pipeline_workers} workers
        </span>
      </header>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
        {(teams.teams || []).map(t => {
          const isPFW = t.id === 'pfw-content-publishing';
          const activeCount = (t.status_counts?.working ?? 0) + (t.status_counts?.waiting_approval ?? 0);
          const route = isPFW ? 'pfw-pipeline' : 'ssg-pipeline';

          return (
            <div key={t.id} onClick={() => onNavigate?.(route)} style={{
              background: isPFW
                ? 'linear-gradient(135deg, #4c1d9511 0%, #1e1b4b08 100%)'
                : 'linear-gradient(135deg, #1e293b0d 0%, #0f172a08 100%)',
              border: `1.5px solid ${isPFW ? '#ddd6fe' : '#e2e8f0'}`,
              borderRadius: 14, padding: '14px 16px', cursor: 'pointer',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>{t.company}</div>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{t.display_name.split('—')[1]?.trim() || t.display_name}</div>
                </div>
                <span style={{
                  background: activeCount > 0 ? '#dbeafe' : '#f1f5f9',
                  color: activeCount > 0 ? '#1d4ed8' : '#64748b',
                  borderRadius: 20, padding: '2px 8px', fontSize: 11, fontWeight: 600,
                }}>
                  {activeCount > 0 ? `${activeCount} active` : t.status_counts?.scheduled ? `${t.status_counts.scheduled} scheduled` : 'idle'}
                </span>
              </div>

              {t.current_article && (
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  📄 {t.current_article}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                <span style={{ color: 'var(--text-muted)' }}>{t.schedule}</span>
                <span style={{ color: '#7c3aed', fontWeight: 600 }}>Open →</span>
              </div>

              {t.next_scheduled_run && (
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>
                  Next: {fmt(t.next_scheduled_run)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default function OverviewView({
  agents, tasks, activity, metrics, summary, outputs, tasksByDay,
  apiOnline, dbAvailable, lastPoll, refresh, companyFilter, onSelectAgent, onNavigate,
}) {
  // Primary agents only (exclude pfwks- subagents from primary counts)
  const primaryAgents = (agents || []).filter(a => !a.profile_id.startsWith('pfwks-'));
  const workingAgents = primaryAgents.filter(a => a.current_status === 'WORKING');
  const idleAgents    = primaryAgents.filter(a => a.current_status === 'IDLE' || a.current_status === 'INBOX');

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

      {/* KPI grid — uses real summary from reconciled snapshot */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--sp-4)' }}>
        <MetricCard label="Primary agents"    value={primaryAgents.length} accent="accent" sub={`${workingAgents.length} working · ${idleAgents.length} idle`} />
        <MetricCard label="Specialized teams" value={summary.team_count ?? 2} accent="accent" sub="SSG Blog · PFW Content" />
        <MetricCard label="Pipeline workers"  value={summary.pipeline_workers ?? 15} accent="neutral" sub="Nested under teams" />
        <MetricCard label="Tasks running"     value={summary.working ?? workingAgents.length} accent={summary.working > 0 ? 'ok' : 'neutral'} sub={`${metrics?.total_tasks ?? '—'} total in DB`} />
        <MetricCard label="Completed today"  value={summary.completedToday ?? metrics?.tasks_completed_today ?? 0} accent="ok" sub={`${metrics?.tasks_completed_week ?? '—'} this week · ${summary.timezone ?? 'America/Denver'}`} />
        <MetricCard label="Needs approval"   value={summary.needsApproval ?? 0} accent={summary.needsApproval > 0 ? 'warn' : 'neutral'} sub="Items waiting on you" />
        <MetricCard label="Blocked"          value={summary.blocked} accent={summary.blocked > 0 ? 'danger' : 'neutral'} sub="Active blockers" />
        <MetricCard label="Failed"           value={summary.failed} accent={summary.failed > 0 ? 'danger' : 'neutral'} sub="Recent failures" />
        <MetricCard label="Cost today"       value={null} accent="neutral" sub="Usage data unavailable from provider logs" />
        <MetricCard label="Cost this month"  value={null} accent="neutral" sub="Usage data unavailable from provider logs" />
      </div>

      {/* Featured Visual HQ */}
      <VisualHQ agents={primaryAgents} companyFilter={companyFilter} onOpenFull={onSelectAgent} />

      {/* Mission Control preview card */}
      <section style={{
        background:'linear-gradient(135deg,#050b18 0%,#0d1f3c 100%)',
        border:'1px solid #1e3a5f', borderRadius:16, padding:'20px 24px',
        display:'flex', justifyContent:'space-between', alignItems:'center', gap:20,
      }}>
        <div>
          <div style={{ fontSize:10, letterSpacing:'.16em', textTransform:'uppercase', color:'#3b82f6', marginBottom:6 }}>
            ⊛ SGC Neural Operations Center
          </div>
          <div style={{ fontSize:18, fontWeight:700, color:'#e2e8f0', marginBottom:6 }}>
            Mission Control
          </div>
          <div style={{ fontSize:13, color:'#475569', maxWidth:480 }}>
            Full-page 3D digital twin · real-time team and workflow visualization ·
            SSG Blog Pipeline · PFW Content Team · Approval Center · Publishing Vault
          </div>
        </div>
        <button onClick={() => onNavigate?.('mission-control')} style={{
          background:'#1d4ed8', border:'none', borderRadius:10, color:'#fff',
          fontSize:13, fontWeight:700, padding:'12px 24px', cursor:'pointer', flexShrink:0,
          letterSpacing:'.04em',
        }}>
          Open Mission Control →
        </button>
      </section>

      {/* Teams Working Now */}
      <TeamsWorkingNow onNavigate={onNavigate} />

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
                <div key={a.profile_id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)' }}>
                  <AgentAvatar agent={a} size={32} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{a.display_name}</div>
                    <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{a.current_task_title || a.role}</div>
                  </div>
                  <StatusBadge status={a.current_status} size="sm" />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Deliverables */}
        {outputs && outputs.length > 0 && <RecentDeliverables outputs={outputs} />}

        {/* Tasks by day */}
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
              {activity.slice(0, 6).map((ev, i) => <ActivityEvent key={i} event={ev} />)}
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
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 'var(--fs-2xl)', fontWeight: 600, marginTop: 4, color: 'var(--text)' }}>
        {value === null || value === undefined ? '—' : fmtNumber(value)}
      </div>
      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{sub}</div>
    </div>
  );
}
