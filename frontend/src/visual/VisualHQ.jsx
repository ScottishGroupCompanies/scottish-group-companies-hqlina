import { useMemo, useState } from 'react';
import MiniatureOffice from './MiniatureOffice.jsx';
import { VisualAgentGrid, VisualAgentList } from './VisualAgent.jsx';
import WorkspaceToolbar, { applyStatusFilter } from './WorkspaceToolbar.jsx';
import WorkspaceLegend from './WorkspaceLegend.jsx';
import AgentQuickInspect from './AgentQuickInspect.jsx';
import AssignTaskDialog from './AssignTaskDialog.jsx';
import { matchesCompany } from '../components/CompanyFilter.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { STATIONS } from './stations.js';

/**
 * VisualHQ — the featured module on the Overview page.
 * Default view: "Workspace" (the new miniature office).
 * Tabs: Workspace · Grid · List.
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

  /* Apply company + status filters */
  const filtered = useMemo(() => {
    let list = agents || [];
    if (companyFilter) list = list.filter(a => matchesCompany(a, companyFilter));
    list = applyStatusFilter(list, filter);
    return list;
  }, [agents, companyFilter, filter]);

  /* Counts per status — always from full list so chip badges reflect truth */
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

  const workingList = useMemo(() =>
    (agents || []).filter(a => a.current_status === 'WORKING'), [agents]);
  const attentionList = useMemo(() =>
    (agents || []).filter(a => {
      const s = (a.current_status || '').toUpperCase();
      return s === 'BLOCKED' || s === 'FAILED' || s === 'KAREL_APPROVAL' || s === 'NEEDS_APPROVAL';
    }), [agents]);

  /* Per-station occupancy for the sidebar */
  const occupancyByStation = useMemo(() => {
    const m = new Map();
    for (const s of STATIONS) m.set(s.id, []);
    for (const a of filtered) {
      const sid = (STATIONS.find(s => s.id === a.profile_id) || {}).id
        || (STATIONS.find(s => ['sgc-director'].includes(a.profile_id)) || {}).id
        || 'approval';
      // We can't reach agentStationId here without importing; do a quick lookup:
      let station = sid;
      const map = {
        'sgc-director': 'director',
        'content-seo': 'content_seo',
        'web-builder': 'web_dev',
        'qa-controller': 'qa',
        'picture-framing-brand-lead': 'pfw_pod',
        'pfwks-seo-creator': 'pfw_pod',
        'pfwks-hero-generator': 'pfw_pod',
        'pfwks-fb-poster': 'pfw_pod',
        'pfwks-ig-poster': 'pfw_pod',
        'pfwks-pin-poster': 'pfw_pod',
        'pfwks-video-producer': 'pfw_pod',
        'swt-brand-lead': 'window_film',
        'shi-brand-lead': 'home_improvements',
        'ssg-brand-lead': 'ssg_studio',
        'ssg-church-restoration': 'ssg_studio',
        'ssg-classes': 'ssg_studio',
      };
      station = map[a.profile_id] || 'approval';
      m.get(station)?.push(a);
    }
    return m;
  }, [filtered]);

  function handleSelect(agent) {
    setQuickInspect({ agent });
    if (onSelectAgent) onSelectAgent(agent);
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
            {filtered.length} of {agents?.length || 0} agents · idle agents stay visible
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <WorkspaceToolbar view={view} onView={setView} filter={filter} onFilter={setFilter} counts={counts} />
          <button
            type="button"
            onClick={() => openAssign(null)}
            style={{
              background: 'var(--accent)',
              color: '#fff',
              borderColor: 'var(--accent)',
              padding: '6px 14px',
              fontSize: 'var(--fs-sm)',
              fontWeight: 700,
              boxShadow: 'var(--shadow-sm)',
            }}
            title="Create a new task for an agent"
          >
            + Assign Task
          </button>
        </div>
      </header>

      <div className="fw-body">
        <div className="fw-canvas">
          {filtered.length === 0 ? (
            <EmptyState
              icon="◌"
              title="No agents match the current filters"
              sub="Try clearing the status filter or company filter to see idle agents in their zones."
            />
          ) : view === 'workspace' ? (
            <MiniatureOffice
              agents={filtered}
              onSelectAgent={handleSelect}
              selectedProfileId={quickInspect?.agent?.profile_id}
            />
          ) : view === 'grid' ? (
            <div className="fw-grid" style={{ minHeight: 540 }}>
              {filtered.map(a => (
                <VisualAgentGrid
                  key={a.profile_id}
                  agent={a}
                  onSelect={handleSelect}
                  selected={quickInspect?.agent?.profile_id === a.profile_id}
                />
              ))}
            </div>
          ) : (
            <div className="fw-list" style={{ minHeight: 540 }}>
              {filtered.map(a => (
                <VisualAgentList
                  key={a.profile_id}
                  agent={a}
                  onSelect={handleSelect}
                  selected={quickInspect?.agent?.profile_id === a.profile_id}
                />
              ))}
            </div>
          )}

          {quickInspect && view !== 'workspace' && (
            <AgentQuickInspect
              agent={quickInspect.agent}
              position={{ x: 12, y: 12 }}
              onOpenFull={(a) => { onOpenFull?.(a); setQuickInspect(null); }}
              onClose={() => setQuickInspect(null)}
              onAssign={(a) => openAssign(a.profile_id)}
            />
          )}
        </div>

        <aside className="fw-sidebar">
          <div className="fw-stat">
            <div className="fw-stat-label">Working now</div>
            {workingList.length === 0 ? (
              <div style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                No agents are actively running tasks right now.
              </div>
            ) : (
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {workingList.slice(0, 5).map(a => (
                  <button
                    key={a.profile_id}
                    type="button"
                    onClick={() => handleSelect(a)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '6px 8px',
                      background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer', fontSize: 'var(--fs-sm)',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{a.display_name}</span>
                    <span style={{ color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
                      {a.profile_id}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="fw-stat">
            <div className="fw-stat-label">Needs attention</div>
            {attentionList.length === 0 ? (
              <div style={{ marginTop: 6, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>
                Nothing blocked, failed, or waiting on you.
              </div>
            ) : (
              <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                {attentionList.slice(0, 5).map(a => (
                  <button
                    key={a.profile_id}
                    type="button"
                    onClick={() => handleSelect(a)}
                    style={{
                      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                      padding: '6px 8px',
                      background: 'var(--bg-subtle)', border: '1px solid var(--border)',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer', fontSize: 'var(--fs-sm)',
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{a.display_name}</span>
                    <span style={{ color: 'var(--text-faint)' }}>{a.current_status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="fw-stat">
            <div className="fw-stat-label">Stations</div>
            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {STATIONS.map(z => {
                const n = (occupancyByStation.get(z.id) || []).length;
                return (
                  <div key={z.id} className="fw-stat-row">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 2, background: z.color }} />
                      {z.label}
                    </span>
                    <span className="num">{n}</span>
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
          onCreated={(task) => {
            onTaskCreated?.(task);
          }}
        />
      )}

      {/* In workspace view, the Quick Inspect opens as a floating card anchored to the canvas */}
      {quickInspect && view === 'workspace' && (
        <AgentQuickInspect
          agent={quickInspect.agent}
          position={{ x: 12, y: 12 }}
          onOpenFull={(a) => { onOpenFull?.(a); setQuickInspect(null); }}
          onClose={() => setQuickInspect(null)}
          onAssign={(a) => openAssign(a.profile_id)}
        />
      )}
    </section>
  );
}