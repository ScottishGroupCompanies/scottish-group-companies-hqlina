import { statusInfo } from '../lib/status.js';

/**
 * WorkspaceToolbar — tab switcher (Spatial / Grid / List) and filter chips.
 */
export default function WorkspaceToolbar({ view, onView, filter, onFilter, counts }) {
  const tabs = [
    { id: 'spatial', label: '◰ Spatial' },
    { id: 'grid',    label: '▦ Grid' },
    { id: 'list',    label: '☰ List' },
  ];

  const chips = [
    { id: 'all',              label: 'All' },
    { id: 'working',          label: 'Working' },
    { id: 'idle',             label: 'Idle' },
    { id: 'needs_approval',   label: 'Needs approval' },
    { id: 'blocked',          label: 'Blocked' },
    { id: 'failed',           label: 'Failed' },
    { id: 'scheduled',        label: 'Scheduled' },
  ];

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <div className="fw-tabs" role="tablist">
        {tabs.map(t => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={view === t.id}
            className={`fw-tab ${view === t.id ? 'active' : ''}`}
            onClick={() => onView?.(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="fw-filters" role="radiogroup" aria-label="Filter by status">
        {chips.map(c => {
          const count = counts?.[c.id] ?? null;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={filter === c.id}
              className={`fw-chip ${filter === c.id ? 'active' : ''}`}
              onClick={() => onFilter?.(c.id)}
            >
              {c.label}
              {count != null && <span className="num">{count}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const FILTER_MAP = {
  working:        ['WORKING'],
  idle:           ['IDLE', 'INBOX', 'OFFLINE'],
  needs_approval: ['KAREL_APPROVAL', 'NEEDS_APPROVAL'],
  blocked:        ['BLOCKED'],
  failed:         ['FAILED'],
  scheduled:      ['SCHEDULED', 'READY'],
  all:            null,
};

export function applyStatusFilter(agents, filterId) {
  const allowed = FILTER_MAP[filterId] ?? null;
  if (!allowed) return agents;
  return agents.filter(a => allowed.includes((a.current_status || 'OFFLINE').toUpperCase()));
}