import { useMemo, useState } from 'react';
import HeroOfficeScene from './HeroOfficeScene.jsx';
import { VisualAgentGrid, VisualAgentList } from './VisualAgent.jsx';
import WorkspaceToolbar, { applyStatusFilter } from './WorkspaceToolbar.jsx';
import WorkspaceLegend from './WorkspaceLegend.jsx';
import AgentQuickInspect from './AgentQuickInspect.jsx';
import AssignTaskDialog from './AssignTaskDialog.jsx';
import { matchesCompany } from '../components/CompanyFilter.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { STATIONS, agentStationId } from './stations.js';
import { statusInfo } from '../lib/status.js';
import { relTime } from '../lib/format.js';

/** Status dot color */
const STATUS_DOT = { ok: '#10b981', warn: '#f59e0b', danger: '#ef4444', info: '#3b82f6', neutral: '#94a3b8' };

/** Compact agent card for the sidebar panels */
function AgentSideCard({ agent, onSelect, accent }) {
  const info = statusInfo(agent.current_status);
  const dotColor = STATUS_DOT[info.color] || STATUS_DOT.neutral;
  return (
    <button
      type="button"
      onClick={() => onSelect(agent)}
      style={{
        display: 'flex', flexDirection: 'column', gap: 3,
        padding: '8px 10px',
        background: 'var(--bg-elevated)',
        border: `1px solid ${accent || 'var(--border)'}`,
        borderLeft: `3px solid ${accent || dotColor}`,
        borderRadius: 'var(--radius-sm)',
        cursor: 'pointer', textAlign: 'left', width: '100%',
        transition: 'box-shadow .12s',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <span style={{ fontWeight: 600, fontSize: 'var(--fs-sm)', color: 'var(--text)' }}>
          {agent.display_name}
        </span>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: 4,
          fontSize: 10, fontWeight: 700, padding: '1px 6px',
          background: accent ? `${accent}18` : 'var(--bg-subtle)',
          color: accent || dotColor, borderRadius: 999,
        }}>
          <span style={{ width: 5, height: 5, borderRadius: '50%', background: dotColor }} />
          {info.label}
        </span>
      </div>
      {agent.current_task_title && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {agent.current_task_title}
        </div>
      )}
      {agent.last_activity && (
        <div style={{ fontSize: 10, color: 'var(--text-faint)' }}>
          {relTime(agent.last_activity)}
        </div>
      )}
    </button>
  );
}

/**
 * VisualHQ — the featured module on the Overview page.
 * Tabs: Workspace (isometric office) · Grid · List.
 */
export default function VisualHQ({
  agents,
  companyFilter,
  onOpenFull,
  onSelectAgent,
  onTaskCreated,
}) {
  const [view, setView] = useState('workspace');
  const [filter, setFilter] = useState('all');
  const [quickInspect, setQuickInspect] = useState(null);
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignInitialAgent, setAssignInitialAgent] = useState(null);

  const filtered = useMemo(() => {
    let list = agents || [];
    if (companyFilter) list = list.filter(a => matchesCompany(a, companyFilter));
    list = applyStatusFilter(list, filter);
    return list;
  }, [agents, companyFilter, filter]);

  const counts = useMemo(() => {
    const c = { all: (agents || []).length, working: 0, idle: 0, needs_approval: 0, blocked: 0, failed: 0, scheduled: 0 };
    for (const a of (agents || [])) {
      const s = (a.current_status || 'OFFLINE').toUpperCase();
      if (s === 'WORKING') c.working++;
      else if (s === 'IDLE' || s === 'INBOX' || s === 'OFFLINE') c.idle++;
      else if (s === 'KAREL_APPROVAL' || s === 'NEEDS_APPROVAL') c.needs_approval++;
      else if (s === 'BLOCKED') c.blocked++;
      else if (s === 'FAILED') c.failed++;
      else if (s === 'SCHEDULED' || s === 'READY') c.scheduled++;
    }
    return c;
  }, [agents]);

  const workingList    = useMemo(() => (agents || []).filter(a => a.current_status === 'WORKING'), [agents]);
  const attentionList  = useMemo(() => (agents || []).filter(a => {
    const s = (a.current_status || '').toUpperCase();
    return s === 'BLOCKED' || s === 'FAILED' || s === 'KAREL_APPROVAL' || s === 'NEEDS_APPROVAL';
  }), [agents]);

  const occupancyByStation = useMemo(() => {
    const m = new Map();
    for (const s of STATIONS) m.set(s.id, []);
    for (const a of filtered) { m.get(agentStationId(a.profile_id))?.push(a); }
    return m;
  }, [filtered]);

  function handleSelect(agent) {
    setQuickInspect({ agent });
    onSelectAgent?.(agent);
  }

  function openAssign(initialAgent = null) {
    setAssignInitialAgent(initialAgent);
    setAssignOpen(true);
  }

  return (
    <section className="fw-root" aria-label="Live Agent Workspace">
      <header className="fw-header">
        <div className="fw-title">
          <h3>Live Agent Workspace</h3>
          <span className="sub">
            {filtered.length} of {agents?.length || 0} agents
            {counts.working > 0 && ` · ${counts.working} working`}
            {counts.needs_approval > 0 && ` · ${counts.needs_approval} need approval`}
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <WorkspaceToolbar view={view} onView={setView} filter={filter} onFilter={setFilter} counts={counts} />
          <button
            type="button"
            onClick={() => openAssign(null)}
            style={{
              background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)',
              padding: '6px 16px', fontSize: 'var(--fs-sm)', fontWeight: 700,
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            + Assign Task
          </button>
        </div>
      </header>

      <div className="fw-body">
        {/* ── Main canvas ───────────────────────────────────────────── */}
        <div className="fw-canvas">
          {filtered.length === 0 ? (
            <EmptyState icon="◌" title="No agents match the current filters"
              sub="Clear the status or company filter to see all agents in their zones." />
          ) : view === 'workspace' ? (
            <HeroOfficeScene
              agents={filtered}
              onSelect={handleSelect}
              selectedProfileId={quickInspect?.agent?.profile_id}
            />
          ) : view === 'grid' ? (
            <div className="fw-grid" style={{ minHeight: 520 }}>
              {filtered.map(a => (
                <VisualAgentGrid key={a.profile_id} agent={a} onSelect={handleSelect}
                  selected={quickInspect?.agent?.profile_id === a.profile_id} />
              ))}
            </div>
          ) : (
            <div className="fw-list" style={{ minHeight: 520 }}>
              {filtered.map(a => (
                <VisualAgentList key={a.profile_id} agent={a} onSelect={handleSelect}
                  selected={quickInspect?.agent?.profile_id === a.profile_id} />
              ))}
            </div>
          )}

          {/* Quick inspect popover (non-workspace views) */}
          {quickInspect && view !== 'workspace' && (
            <AgentQuickInspect
              agent={quickInspect.agent}
              position={{ x: 12, y: 12 }}
              onOpenFull={a => { onOpenFull?.(a); setQuickInspect(null); }}
              onClose={() => setQuickInspect(null)}
              onAssign={a => openAssign(a.profile_id)}
            />
          )}
        </div>

        {/* ── Right sidebar ─────────────────────────────────────────── */}
        <aside className="fw-sidebar">

          {/* Working now */}
          <div className="fw-stat">
            <div className="fw-stat-label">
              Working now
              {workingList.length > 0 && (
                <span style={{
                  marginLeft: 8, background: '#10b981', color: '#fff',
                  fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 999,
                }}>
                  {workingList.length}
                </span>
              )}
            </div>
            {workingList.length === 0 ? (
              <div style={{ marginTop: 8, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                All agents are idle.
              </div>
            ) : (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {workingList.slice(0, 6).map(a => (
                  <AgentSideCard key={a.profile_id} agent={a} onSelect={handleSelect} accent="#10b981" />
                ))}
              </div>
            )}
          </div>

          {/* Needs attention */}
          <div className="fw-stat">
            <div className="fw-stat-label">
              Needs attention
              {attentionList.length > 0 && (
                <span style={{
                  marginLeft: 8, background: '#f59e0b', color: '#fff',
                  fontSize: 9, fontWeight: 700, padding: '1px 6px', borderRadius: 999,
                }}>
                  {attentionList.length}
                </span>
              )}
            </div>
            {attentionList.length === 0 ? (
              <div style={{ marginTop: 8, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                Nothing blocked or waiting on you.
              </div>
            ) : (
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {attentionList.slice(0, 5).map(a => {
                  const s = (a.current_status || '').toUpperCase();
                  const accent = s === 'FAILED' || s === 'BLOCKED' ? '#ef4444' : '#f59e0b';
                  return <AgentSideCard key={a.profile_id} agent={a} onSelect={handleSelect} accent={accent} />;
                })}
              </div>
            )}
          </div>

          {/* Station occupancy */}
          <div className="fw-stat">
            <div className="fw-stat-label">Stations</div>
            <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 2 }}>
              {STATIONS.filter(z => z.seats.length > 0).map(z => {
                const n = (occupancyByStation.get(z.id) || []).length;
                return (
                  <div key={z.id} className="fw-stat-row">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: z.color, flexShrink: 0 }} />
                      <span style={{ color: n > 0 ? 'var(--text)' : 'var(--text-muted)' }}>{z.label}</span>
                    </span>
                    <span className="num" style={{ color: n > 0 ? 'var(--text)' : 'var(--text-faint)' }}>{n}</span>
                  </div>
                );
              })}
            </div>
          </div>

        </aside>
      </div>

      <WorkspaceLegend counts={counts} />

      {assignOpen && (
        <AssignTaskDialog
          initialAgent={assignInitialAgent}
          agents={agents}
          onClose={() => setAssignOpen(false)}
          onCreated={task => onTaskCreated?.(task)}
        />
      )}

      {/* Quick inspect in workspace view */}
      {quickInspect && view === 'workspace' && (
        <AgentQuickInspect
          agent={quickInspect.agent}
          position={{ x: 12, y: 12 }}
          onOpenFull={a => { onOpenFull?.(a); setQuickInspect(null); }}
          onClose={() => setQuickInspect(null)}
          onAssign={a => openAssign(a.profile_id)}
        />
      )}
    </section>
  );
}
