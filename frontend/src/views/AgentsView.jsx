/**
 * AgentsView.jsx — Team-aware agent registry
 *
 * Structure:
 *  - Tab bar: All | Primary Agents | Teams | Working | Waiting | Scheduled | Idle | Failed
 *  - All view: "Primary Agents" section + "Specialized Teams" section
 *  - Teams view: team summary cards (not individual worker cards)
 *  - Unified search hits primary agents AND team workers
 *  - Accurate counters: 10 primary agents / 2 teams / 15 workers
 *  - Parent agents show team badge linking to team page
 */
import { useMemo, useState, useEffect, useCallback } from 'react';
import AgentCard from '../components/AgentCard.jsx';
import HeroOfficeScene from '../visual/HeroOfficeScene.jsx';
import ViewSelector from '../components/ViewSelector.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { matchesCompany } from '../components/CompanyFilter.jsx';
import { companyForAgent, teamForAgent, normalizeStatus, truthLabel, primaryDisplayName, agentUsageSummary, sanitizeOperationalError } from '../lib/operations.js';

const API = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/* ── Helpers ──────────────────────────────────────────────────────────── */
function fmt(iso) {
  if (!iso) return '—';
  const d = new Date(typeof iso === 'number' ? iso * 1000 : iso);
  if (isNaN(d)) return String(iso).slice(0, 16);
  return d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
}

function ModelBadge({ model }) {
  if (!model || model === '—') return null;
  const isHiggs = model.toLowerCase().includes('higgsfield');
  return (
    <span style={{
      background: isHiggs ? '#fef3c7' : '#f0fdf4', color: isHiggs ? '#92400e' : '#15803d',
      padding: '2px 7px', borderRadius: 10, fontSize: 10, fontWeight: 600,
    }}>{isHiggs ? '🎨 ' : '🤖 '}{model}</span>
  );
}

const STATUS_STYLE = {
  working:          { bg: '#dbeafe', fg: '#1d4ed8', label: 'Working' },
  waiting_approval: { bg: '#fef9c3', fg: '#b45309', label: 'Waiting' },
  idle:             { bg: '#f1f5f9', fg: '#64748b', label: 'Idle' },
  scheduled:        { bg: '#eff6ff', fg: '#3b82f6', label: 'Scheduled' },
  blocked:          { bg: '#fff7ed', fg: '#c2410c', label: 'Blocked' },
  failed:           { bg: '#fee2e2', fg: '#dc2626', label: 'Failed' },
};

function WorkerStatusChip({ status, small }) {
  const { bg, fg, label } = STATUS_STYLE[status] || { bg: '#f1f5f9', fg: '#94a3b8', label: status || '—' };
  return (
    <span style={{
      background: bg, color: fg, padding: small ? '2px 7px' : '3px 10px',
      borderRadius: 20, fontSize: small ? 10 : 11, fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

/* ── Team Badge (appears on parent agent card) ────────────────────────── */
function TeamBadge({ teamId, label, workerCount, onNavigate }) {
  return (
    <button onClick={e => { e.stopPropagation(); onNavigate(teamId === 'ssg-classes-seo-blog' ? 'ssg-pipeline' : 'pfw-pipeline'); }} style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: '#f5f3ff', color: '#7c3aed',
      border: '1px solid #ddd6fe', borderRadius: 20,
      padding: '3px 10px', fontSize: 11, fontWeight: 600, cursor: 'pointer',
      marginTop: 6,
    }}>
      ✦ {label} · {workerCount} workers →
    </button>
  );
}

/* ── Team Summary Card (in Teams view + All view) ─────────────────────── */
function TeamSummaryCard({ team, onNavigate, expanded, onToggleExpand }) {
  const activeCount = (team.status_counts?.working ?? 0) + (team.status_counts?.waiting_approval ?? 0);
  const isPFW = team.id === 'pfw-content-publishing';

  return (
    <div style={{
      background: 'var(--surface,#fff)', border: '1.5px solid var(--border,#e2e8f0)',
      borderRadius: 16, overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        background: isPFW
          ? 'linear-gradient(135deg, #4c1d95 0%, #1e1b4b 100%)'
          : 'linear-gradient(135deg, #1e293b 0%, #0f172a 100%)',
        color: '#fff', padding: '16px 20px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
      }}>
        <div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,.45)', textTransform: 'uppercase', letterSpacing: '.1em', marginBottom: 4 }}>
            {team.company} · {team.parent_agent_id}
          </div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>{team.display_name.split('—')[1]?.trim() || team.display_name}</div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)', marginTop: 3 }}>{team.schedule}</div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {[
            ['Workers', team.worker_count, '#fff'],
            ['Active', activeCount, activeCount > 0 ? '#93c5fd' : 'rgba(255,255,255,.4)'],
            ['Sched.', team.status_counts?.scheduled ?? 0, '#93c5fd'],
          ].map(([k, v, c]) => (
            <div key={k} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 18, fontWeight: 800, color: c }}>{v}</div>
              <div style={{ fontSize: 9, color: 'rgba(255,255,255,.4)' }}>{k}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '14px 20px' }}>
        {team.current_article && (
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
            📄 {team.current_article}
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {team.model_text && <ModelBadge model={team.model_text} />}
          {team.model_image && <ModelBadge model={team.model_image} />}
          {team.next_scheduled_run && (
            <span style={{ fontSize: 10, color: 'var(--text-muted)', padding: '2px 7px', background: 'var(--surface-alt,#f8fafc)', borderRadius: 10, border: '1px solid var(--border,#e2e8f0)' }}>
              Next: {fmt(team.next_scheduled_run)}
            </span>
          )}
        </div>

        {/* Status counts */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {Object.entries(team.status_counts || {}).map(([k, v]) => v > 0 ? (
            <WorkerStatusChip key={k} status={k} small />
          ) : null)}
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button onClick={() => onNavigate(isPFW ? 'pfw-pipeline' : 'ssg-pipeline')} style={{
            padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: '#7c3aed', color: '#fff', border: 'none', cursor: 'pointer',
          }}>Open Team</button>
          <button onClick={onToggleExpand} style={{
            padding: '6px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: 'var(--surface-alt,#f1f5f9)', border: '1px solid var(--border,#e2e8f0)', cursor: 'pointer',
          }}>{expanded ? 'Collapse workers' : `Expand ${team.worker_count} workers`}</button>
        </div>

        {/* Expanded workers */}
        {expanded && team.workers && (
          <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {team.workers.map(w => (
              <div key={w.id} title={`${w.id}\n${w.responsibility}`} onClick={() => onNavigate(isPFW ? 'pfw-pipeline' : 'ssg-pipeline')} style={{
                background: 'var(--surface-alt,#f8fafc)', border: `1.5px solid ${w.status === 'waiting_approval' ? '#fbbf24' : w.status === 'blocked' ? '#fed7aa' : 'var(--border,#e2e8f0)'}`,
                borderRadius: 10, padding: '8px 12px', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 8, fontSize: 12,
              }}>
                <span style={{ fontSize: 16 }}>{w.icon}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 11 }}>{w.display_name}</div>
                  <WorkerStatusChip status={w.status} small />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Counters Strip ─────────────────────────────────────────────────────── */
function CountersStrip({ primaryCount, teamCount, workerCount, workersByStatus }) {
  const items = [
    { label: 'Primary agents',    value: primaryCount, color: '#1e293b' },
    { label: 'Specialized teams', value: teamCount,    color: '#7c3aed' },
    { label: 'Pipeline workers',  value: workerCount,  color: '#0f766e' },
    { label: 'Active now',        value: (workersByStatus.working ?? 0) + (workersByStatus.waiting_approval ?? 0), color: '#1d4ed8' },
    { label: 'Waiting approval',  value: workersByStatus.waiting_approval ?? 0, color: '#b45309' },
    { label: 'Scheduled',         value: workersByStatus.scheduled ?? 0,  color: '#3b82f6' },
    { label: 'Blocked',           value: workersByStatus.blocked ?? 0,    color: '#c2410c' },
    { label: 'Failed',            value: workersByStatus.failed ?? 0,     color: '#dc2626' },
  ];
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
      {items.map(({ label, value, color }) => (
        <div key={label} style={{ background: 'var(--surface,#fff)', border: '1px solid var(--border,#e2e8f0)', borderRadius: 10, padding: '8px 14px', textAlign: 'center', minWidth: 90 }}>
          <div style={{ fontSize: 22, fontWeight: 800, color }}>{value}</div>
          <div style={{ fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.3 }}>{label}</div>
        </div>
      ))}
    </div>
  );
}

/* ── AgentCard with optional team badge ─────────────────────────────────── */
function AgentCardWithBadge({ agent, onSelect, teamsById, onNavigate }) {
  const teamEntry = Object.values(teamsById).find(t => t.parent_agent_id === agent.profile_id);
  return (
    <div>
      <AgentCard agent={agent} onSelect={onSelect} />
      {teamEntry && (
        <div style={{ marginTop: -6, padding: '0 4px 8px' }}>
          <TeamBadge
            teamId={teamEntry.id}
            label={teamEntry.display_name.split('—')[1]?.trim() || teamEntry.display_name}
            workerCount={teamEntry.worker_count}
            onNavigate={onNavigate}
          />
        </div>
      )}
    </div>
  );
}

function OperationalAgentCard({ agent, onSelect, teamsById, onNavigate }) {
  const company = companyForAgent(agent);
  const team = teamForAgent(agent);
  const status = normalizeStatus(agent.current_status);
  return <article onClick={() => onSelect?.(agent)} style={{ background:'var(--bg-elevated)', border:'1px solid var(--border)', borderRadius:14, padding:16, cursor:'pointer', boxShadow:'var(--shadow-sm)' }}>
    <div style={{ display:'flex', justifyContent:'space-between', gap:10, alignItems:'flex-start' }}><div><div style={{ fontWeight:700 }}>{agent.display_name || agent.profile_id}</div><div style={{ fontSize:11, color:'var(--text-muted)', marginTop:3 }}>{company?.name || 'Unattributed / unavailable'} · {team}</div></div><WorkerStatusChip status={status.toLowerCase()} small /></div>
    <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginTop:14, fontSize:11 }}><div><div className="label-eyebrow">Role</div><div style={{ marginTop:3 }}>{truthLabel(agent.role)}</div></div><div><div className="label-eyebrow">Model</div><div style={{ marginTop:3 }}>{truthLabel(agent.model || agent.provider)}</div></div><div><div className="label-eyebrow">Last action</div><div style={{ marginTop:3 }}>{truthLabel(agent.current_task_title || agent.last_activity)}</div></div><div><div className="label-eyebrow">Next action</div><div style={{ marginTop:3 }}>{truthLabel(agent.next_action)}</div></div><div><div className="label-eyebrow">Today cost</div><div style={{ marginTop:3 }}>{agent.usage?.cost == null ? 'Unavailable' : `$${agent.usage.cost.toFixed(4)}`}</div></div><div><div className="label-eyebrow">Blocker</div><div style={{ marginTop:3, color: agent.error_state ? '#b91c1c' : 'var(--text-muted)' }}>{truthLabel(agent.error_state)}</div></div></div>
  </article>;
}

/* ── Unified search result item ─────────────────────────────────────────── */
function SearchResultItem({ item, onSelect, onNavigate }) {
  if (item._type === 'primary') {
    return <AgentCard agent={item} onSelect={onSelect} />;
  }
  return (
    <div onClick={() => onNavigate(item._teamId === 'ssg-classes-seo-blog' ? 'ssg-pipeline' : 'pfw-pipeline')} style={{
      background: 'var(--surface,#fff)', border: '1px solid #ddd6fe',
      borderRadius: 12, padding: '12px 16px', cursor: 'pointer',
      display: 'flex', alignItems: 'center', gap: 12,
    }}>
      <span style={{ fontSize: 20 }}>{item.icon}</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>{item.display_name}</div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{item.id}</div>
        <div style={{ fontSize: 11, color: '#7c3aed', marginTop: 2 }}>Team worker · {item.responsibility?.slice(0, 60)}…</div>
      </div>
      <WorkerStatusChip status={item.status} small />
    </div>
  );
}

/* ── Main View ──────────────────────────────────────────────────────────── */
const TABS = ['all', 'primary', 'teams', 'working', 'waiting_approval', 'scheduled', 'idle', 'failed'];
const TAB_LABELS = { all: 'All', primary: 'Primary Agents', teams: 'Teams', working: 'Working',
                     waiting_approval: 'Waiting for Approval', scheduled: 'Scheduled', idle: 'Idle', failed: 'Failed' };

export default function AgentsView({ agents, usageLedger = [], onSelect, companyFilter, onNavigate }) {
  const [tab, setTab]           = useState('all');
  const [search, setSearch]     = useState('');
  const [view, setView]         = useState('grid');
  const [teams, setTeams]       = useState(null);
  const [expandedTeams, setExpandedTeams] = useState({});

  const loadTeams = useCallback(async () => {
    try {
      const r = await fetch(`${API}/api/teams`);
      if (r.ok) setTeams(await r.json());
    } catch {}
  }, []);

  useEffect(() => { loadTeams(); const id = setInterval(loadTeams, 15000); return () => clearInterval(id); }, [loadTeams]);

  // Primary agents = the 10 real Hermes profiles (exclude pfwks- subagents)
  const primaryAgents = useMemo(() =>
    (agents || []).filter(a => !a.profile_id.startsWith('pfwks-')),
  [agents]);

  // Filtered primary agents by company
  const filteredPrimary = useMemo(() => {
    if (!companyFilter) return primaryAgents;
    return primaryAgents.filter(a => matchesCompany(a, companyFilter));
  }, [primaryAgents, companyFilter]);

  // Flat list of all team workers (for search + status filter tabs)
  const allWorkers = useMemo(() => {
    if (!teams) return [];
    return (teams.teams || []).flatMap(t =>
      (t.workers || []).map(w => ({ ...w, _teamId: t.id, _teamName: t.display_name, _type: 'worker' }))
    );
  }, [teams]);

  // teamsById map for badge lookup
  const teamsById = useMemo(() => Object.fromEntries((teams?.teams || []).map(t => [t.id, t])), [teams]);

  // Unified search across primary agents + workers
  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    const q = search.toLowerCase();
    const primHits = filteredPrimary
      .filter(a => a.profile_id?.toLowerCase().includes(q) || a.display_name?.toLowerCase().includes(q) ||
                   a.role?.toLowerCase().includes(q))
      .map(a => ({ ...a, _type: 'primary' }));
    const workerHits = allWorkers.filter(w =>
      w.id?.toLowerCase().includes(q) || w.display_name?.toLowerCase().includes(q) ||
      w.responsibility?.toLowerCase().includes(q) || w.model?.toLowerCase().includes(q) ||
      w.station?.toLowerCase().includes(q)
    );
    return [...primHits, ...workerHits];
  }, [search, filteredPrimary, allWorkers]);

  // Status tab worker filtering
  const statusWorkers = useMemo(() => {
    if (!['working','waiting_approval','scheduled','idle','failed'].includes(tab)) return [];
    return allWorkers.filter(w => w.status === tab);
  }, [tab, allWorkers]);

  const toggleExpand = (teamId) =>
    setExpandedTeams(prev => ({ ...prev, [teamId]: !prev[teamId] }));

  const teamDataList = teams?.teams || [];

  // Counters
  const workersByStatus = useMemo(() => {
    const s = {};
    for (const w of allWorkers) s[w.status] = (s[w.status] || 0) + 1;
    return s;
  }, [allWorkers]);

  const primaryCount = primaryAgents.length;
  const teamCount    = teamDataList.length;
  const workerCount  = allWorkers.length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      {/* Header */}
      <header className="section-head">
        <div>
          <h2>Agents</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            {primaryCount} primary · {teamCount} teams · {workerCount} pipeline workers
          </div>
        </div>
        <ViewSelector value={view} onChange={setView} includeDashboard={false} />
      </header>

      {/* Counters */}
      <CountersStrip
        primaryCount={primaryCount}
        teamCount={teamCount}
        workerCount={workerCount}
        workersByStatus={workersByStatus}
      />

      {/* Search */}
      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="search"
          placeholder="Search agents, teams, workers, responsibilities, models…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ minWidth: 300 }}
        />
        {search && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{searchResults.length} results</div>}
      </div>

      {/* Search results */}
      {search.trim() && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {searchResults.length === 0 ? (
            <EmptyState title="No results" sub={`Nothing found for "${search}"`} />
          ) : searchResults.map(item => (
            <SearchResultItem key={item.profile_id || item.id} item={item} onSelect={onSelect} onNavigate={onNavigate} />
          ))}
        </div>
      )}

      {!search.trim() && (
        <>
          {/* Tab bar */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--border)', paddingBottom: 12 }}>
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding: '5px 14px', borderRadius: 20, fontSize: 12, fontWeight: 600,
                background: tab === t ? 'var(--accent, #6366f1)' : 'var(--surface-alt,#f1f5f9)',
                color: tab === t ? '#fff' : 'var(--text-muted)',
                border: '1px solid var(--border,#e2e8f0)', cursor: 'pointer',
              }}>
                {TAB_LABELS[t]}
                {['working','waiting_approval','scheduled','failed'].includes(t) && (workersByStatus[t] ?? 0) > 0 && (
                  <span style={{ marginLeft: 4, opacity: .8 }}>({workersByStatus[t]})</span>
                )}
              </button>
            ))}
          </div>

          {/* ── ALL TAB ── */}
          {tab === 'all' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
              {/* Primary agents section */}
              <section>
                <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                  Primary Agents · {filteredPrimary.length}
                </h3>
                {view === 'workspace' ? (
                  <HeroOfficeScene agents={filteredPrimary} onSelect={onSelect} selectedProfileId={null} />
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--sp-3)' }}>
                    {filteredPrimary.map(a => (
                      <OperationalAgentCard key={a.profile_id} agent={{ ...a, display_name: primaryDisplayName(a), usage: agentUsageSummary(usageLedger, a.profile_id), error_state: sanitizeOperationalError(a.error_state) }} onSelect={onSelect} teamsById={teamsById} onNavigate={onNavigate} />
                    ))}
                  </div>
                )}
              </section>

              {/* Specialized teams section */}
              {teamDataList.length > 0 && (
                <section>
                  <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    Specialized Teams · {teamDataList.length}
                  </h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: 16 }}>
                    {teamDataList.map(t => (
                      <TeamSummaryCard
                        key={t.id} team={t}
                        onNavigate={onNavigate}
                        expanded={!!expandedTeams[t.id]}
                        onToggleExpand={() => toggleExpand(t.id)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* ── PRIMARY TAB ── */}
          {tab === 'primary' && (
            filteredPrimary.length === 0
              ? <EmptyState title="No primary agents" sub="Adjust your company filter." />
              : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--sp-3)' }}>
                  {filteredPrimary.map(a => (
                    <OperationalAgentCard key={a.profile_id} agent={{ ...a, display_name: primaryDisplayName(a), usage: agentUsageSummary(usageLedger, a.profile_id), error_state: sanitizeOperationalError(a.error_state) }} onSelect={onSelect} teamsById={teamsById} onNavigate={onNavigate} />
                  ))}
                </div>
          )}

          {/* ── TEAMS TAB ── */}
          {tab === 'teams' && (
            teamDataList.length === 0
              ? <EmptyState title="No teams loaded" sub="Backend may be unavailable." />
              : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(400px, 1fr))', gap: 16 }}>
                  {teamDataList.map(t => (
                    <TeamSummaryCard
                      key={t.id} team={t}
                      onNavigate={onNavigate}
                      expanded={!!expandedTeams[t.id]}
                      onToggleExpand={() => toggleExpand(t.id)}
                    />
                  ))}
                </div>
          )}

          {/* ── STATUS FILTER TABS ── */}
          {['working','waiting_approval','scheduled','idle','failed'].includes(tab) && (
            statusWorkers.length === 0
              ? <EmptyState title={`No workers with status: ${TAB_LABELS[tab]}`} sub="Workers are shown here when they are in this state." />
              : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                  {statusWorkers.map(w => (
                    <div key={w.id} onClick={() => onNavigate(w._teamId === 'ssg-classes-seo-blog' ? 'ssg-pipeline' : 'pfw-pipeline')} style={{
                      background: 'var(--surface,#fff)', border: '1.5px solid var(--border,#e2e8f0)',
                      borderRadius: 12, padding: '14px 16px', cursor: 'pointer',
                      display: 'flex', gap: 12, alignItems: 'flex-start',
                    }}>
                      <span style={{ fontSize: 22 }}>{w.icon}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: 14 }}>{w.display_name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{w.id}</div>
                        <div style={{ fontSize: 11, color: '#7c3aed', marginTop: 2 }}>{w._teamName?.split('—')[1]?.trim()}</div>
                        {w.model && <div style={{ marginTop: 6 }}><span style={{ fontSize: 10, color: 'var(--text-muted)', background: 'var(--surface-alt,#f1f5f9)', padding: '2px 7px', borderRadius: 10 }}>{w.model}</span></div>}
                        {w.next_scheduled_run && <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 4 }}>Next: {fmt(w.next_scheduled_run)}</div>}
                      </div>
                      <WorkerStatusChip status={w.status} small />
                    </div>
                  ))}
                </div>
          )}
        </>
      )}
    </div>
  );
}
