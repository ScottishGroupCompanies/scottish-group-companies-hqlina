import { useMemo, useState } from 'react';
import ActivityEvent from '../components/ActivityEvent.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function ActivityView({ activity, agents }) {
  const [filters, setFilters] = useState({ agent: '', kind: '', search: '', date: '' });

  const byAgent = useMemo(() => {
    const m = new Map();
    for (const a of (agents || [])) m.set(a.profile_id, a.display_name);
    return m;
  }, [agents]);

  const filtered = useMemo(() => {
    return (activity || []).filter(ev => {
      if (filters.agent && ev.agent !== filters.agent) return false;
      if (filters.kind && ev.kind !== filters.kind) return false;
      if (filters.search) {
        const n = filters.search.toLowerCase();
        if (!ev.message?.toLowerCase().includes(n) && !ev.task_title?.toLowerCase().includes(n)) return false;
      }
      if (filters.date) {
        const d = new Date(ev.created_at);
        if (d.toDateString() !== new Date(filters.date).toDateString()) return false;
      }
      return true;
    });
  }, [activity, filters]);

  const kinds = useMemo(() => [...new Set((activity || []).map(e => e.kind).filter(Boolean))], [activity]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
      <header className="section-head">
        <div>
          <h2>Activity</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            {filtered.length} of {activity?.length || 0} events
          </div>
        </div>
      </header>

      <div style={{ display: 'flex', gap: 'var(--sp-3)', flexWrap: 'wrap', alignItems: 'center' }}>
        <input type="search" placeholder="Search events…" value={filters.search} onChange={e => setFilters(f => ({ ...f, search: e.target.value }))} style={{ minWidth: 240 }} />
        <select value={filters.agent} onChange={e => setFilters(f => ({ ...f, agent: e.target.value }))}>
          <option value="">All agents</option>
          {[...new Set((activity || []).map(e => e.agent).filter(Boolean))].map(a => (
            <option key={a} value={a}>{byAgent.get(a) || a}</option>
          ))}
        </select>
        <select value={filters.kind} onChange={e => setFilters(f => ({ ...f, kind: e.target.value }))}>
          <option value="">All event types</option>
          {kinds.map(k => <option key={k} value={k}>{k}</option>)}
        </select>
        <input type="date" value={filters.date} onChange={e => setFilters(f => ({ ...f, date: e.target.value }))} />
        {(filters.agent || filters.kind || filters.search || filters.date) && (
          <button type="button" onClick={() => setFilters({ agent: '', kind: '', search: '', date: '' })}>Clear</button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No events match your filters" />
      ) : (
        <div className="card" style={{ padding: '0 var(--sp-4)' }}>
          {filtered.slice(0, 200).map((ev, i) => <ActivityEvent key={i} event={ev} />)}
          {filtered.length > 200 && (
            <div style={{ textAlign: 'center', padding: 12, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
              Showing 200 of {filtered.length}
            </div>
          )}
        </div>
      )}
    </div>
  );
}