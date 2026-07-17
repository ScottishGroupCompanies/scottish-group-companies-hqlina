import { useMemo, useState } from 'react';
import AgentCard from '../components/AgentCard.jsx';
import SpatialHQ from '../spatial/SpatialHQ.jsx';
import ViewSelector from '../components/ViewSelector.jsx';
import EmptyState from '../components/EmptyState.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { matchesCompany } from '../components/CompanyFilter.jsx';
import { agentZoneId } from '../spatial/zones.js';

export default function AgentsView({ agents, onSelect, companyFilter }) {
  const [view, setView] = useState('grid');
  const [statusFilter, setStatusFilter] = useState(null);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    return (agents || []).filter(a => {
      if (companyFilter && !matchesCompany(a, companyFilter)) return false;
      if (statusFilter && a.current_status !== statusFilter) return false;
      if (search) {
        const n = search.toLowerCase();
        return a.profile_id?.toLowerCase().includes(n) ||
               a.display_name?.toLowerCase().includes(n) ||
               a.role?.toLowerCase().includes(n);
      }
      return true;
    });
  }, [agents, companyFilter, statusFilter, search]);

  const byCompany = useMemo(() => {
    const map = new Map();
    for (const a of filtered) {
      const key = a.brand || 'Other';
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(a);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [filtered]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      <header className="section-head">
        <div>
          <h2>Agents</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            {filtered.length} of {agents?.length || 0} agents · idle agents remain visible
          </div>
        </div>
        <ViewSelector value={view} onChange={setView} includeDashboard={false} />
      </header>

      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="search"
          placeholder="Search agent id, name, role…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ minWidth: 240 }}
        />
        <select value={statusFilter ?? ''} onChange={e => setStatusFilter(e.target.value || null)}>
          <option value="">All statuses</option>
          <option value="WORKING">Working</option>
          <option value="IDLE">Idle</option>
          <option value="BLOCKED">Blocked</option>
          <option value="FAILED">Failed</option>
          <option value="NEEDS_APPROVAL">Needs approval</option>
        </select>
      </div>

      {view === 'spatial' && (
        <SpatialHQ
          agents={filtered}
          onSelect={onSelect}
          companyFilter={companyFilter}
          selectedProfileId={null}
        />
      )}

      {view === 'grid' && (
        filtered.length === 0 ? (
          <EmptyState title="No matching agents" sub="Adjust your filters or company selection." />
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--sp-3)' }}>
            {filtered.map(a => <AgentCard key={a.profile_id} agent={a} onSelect={onSelect} />)}
          </div>
        )
      )}

      {view === 'list' && (
        <div>
          {byCompany.map(([brand, group]) => (
            <section key={brand} style={{ marginBottom: 'var(--sp-5)' }}>
              <h3 className="label-eyebrow" style={{ margin: '0 0 8px 0' }}>{brand} · {group.length}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {group.map(a => (
                  <button
                    key={a.profile_id}
                    type="button"
                    onClick={() => onSelect?.(a)}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 12,
                      padding: '10px 14px',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border)',
                      borderRadius: 'var(--radius)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <span style={{
                      width: 32, height: 32, borderRadius: '50%',
                      background: a.color, color: '#fff',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: 13, fontWeight: 600,
                    }}>{a.display_name?.[0]}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{a.display_name}</div>
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                        {a.profile_id} · {a.role}
                      </div>
                    </div>
                    <StatusBadge status={a.current_status} size="sm" />
                    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{a.completed_tasks ?? 0} done</span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}