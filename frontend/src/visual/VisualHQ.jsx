import { useMemo, useState } from 'react';
import SpatialHQ from '../spatial/SpatialHQ.jsx';
import { ZONES, agentZoneId } from '../spatial/zones.js';
import { VisualAgentGrid, VisualAgentList } from './VisualAgent.jsx';
import VisualZone from './VisualZone.jsx';
import WorkspaceToolbar, { applyStatusFilter } from './WorkspaceToolbar.jsx';
import WorkspaceLegend from './WorkspaceLegend.jsx';
import AgentQuickInspect from './AgentQuickInspect.jsx';
import { matchesCompany } from '../components/CompanyFilter.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { relTime } from '../lib/format.js';

/**
 * VisualHQ — the featured module on the Overview page.
 * Three tabs (Spatial / Grid / List), status filter, click → quick inspect
 * (or full inspector via onOpenFull). Driven entirely by the live
 * backend data passed in via props.
 */
export default function VisualHQ({
  agents,
  companyFilter,
  onOpenFull,        // (agent) => open full AgentInspector
  onSelectAgent,     // optional fallback when no popover handler
}) {
  const [view, setView] = useState('spatial');
  const [filter, setFilter] = useState('all');
  const [quickInspect, setQuickInspect] = useState(null);

  /* Apply company + status filters */
  const filtered = useMemo(() => {
    let list = agents || [];
    if (companyFilter) list = list.filter(a => matchesCompany(a, companyFilter));
    list = applyStatusFilter(list, filter);
    return list;
  }, [agents, companyFilter, filter]);

  /* Group agents by zone for spatial view */
  const grouped = useMemo(() => {
    const map = new Map(ZONES.map(z => [z.id, []]));
    for (const a of filtered) {
      const zid = agentZoneId(a.profile_id);
      if (map.has(zid)) map.get(zid).push(a);
    }
    return map;
  }, [filtered]);

  /* Counts per status (computed from the FULL list, not filtered, so the
   * chip badges always reflect ground truth) */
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

  /* Working agents (for the sidebar summary card) */
  const workingList = useMemo(() =>
    (agents || []).filter(a => a.current_status === 'WORKING'),
  [agents]);
  const attentionList = useMemo(() =>
    (agents || []).filter(a => {
      const s = (a.current_status || '').toUpperCase();
      return s === 'BLOCKED' || s === 'FAILED' || s === 'KAREL_APPROVAL' || s === 'NEEDS_APPROVAL';
    }),
  [agents]);

  /* Quick inspect coordinates — relative to the canvas */
  function handleSelect(agent) {
    setQuickInspect({ agent });
    if (onSelectAgent) onSelectAgent(agent);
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
        <WorkspaceToolbar view={view} onView={setView} filter={filter} onFilter={setFilter} counts={counts} />
      </header>

      <div className="fw-body">
        {/* Canvas */}
        <div className="fw-canvas">
          {filtered.length === 0 ? (
            <EmptyState
              icon="◌"
              title="No agents match the current filters"
              sub="Try clearing the status filter or company filter to see idle agents in their zones."
            />
          ) : view === 'spatial' ? (
            <SpatialHQ
              agents={filtered}
              onSelect={handleSelect}
              companyFilter={companyFilter}
              selectedProfileId={quickInspect?.agent?.profile_id}
            />
          ) : view === 'grid' ? (
            <div className="fw-grid" style={{ minHeight: 460 }}>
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
            <div className="fw-list" style={{ minHeight: 460 }}>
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

          {quickInspect && (
            <AgentQuickInspect
              agent={quickInspect.agent}
              position={{ x: 12, y: 12 }}
              onOpenFull={(a) => { onOpenFull?.(a); setQuickInspect(null); }}
              onClose={() => setQuickInspect(null)}
            />
          )}
        </div>

        {/* Sidebar summary */}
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
                    <span style={{ color: 'var(--text-faint)' }}>
                      {a.current_status}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="fw-stat">
            <div className="fw-stat-label">By zone</div>
            <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 3 }}>
              {ZONES.map(z => {
                const n = (grouped.get(z.id) || []).length;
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
    </section>
  );
}