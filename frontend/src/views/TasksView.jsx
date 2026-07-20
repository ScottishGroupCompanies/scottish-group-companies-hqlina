import { useMemo, useState } from 'react';
import TaskCard from '../components/TaskCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ViewSelector from '../components/ViewSelector.jsx';
import { relTime } from '../lib/format.js';

const COLUMNS = [
  { id: 'INBOX', label: 'Inbox' },
  { id: 'READY', label: 'Ready' },
  { id: 'WORKING', label: 'Running' },
  { id: 'NEEDS_APPROVAL', label: 'Needs approval' },
  { id: 'BLOCKED', label: 'Blocked' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'FAILED', label: 'Failed' },
];

export default function TasksView({ tasks, onSelect, companyFilter, agents }) {
  const [view, setView] = useState('kanban');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(null);

  const companyByAgent = useMemo(() => {
    const m = new Map();
    for (const a of (agents || [])) m.set(a.profile_id, a.brand);
    return m;
  }, [agents]);

  const filtered = useMemo(() => {
    return (tasks || []).filter(t => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (companyFilter) {
        const brand = companyByAgent.get(t.assignee);
        if (!brand || !brand.toLowerCase().includes(companyFilter.toLowerCase())) return false;
      }
      if (search) {
        const n = search.toLowerCase();
        if (!t.title?.toLowerCase().includes(n) && !t.assignee?.toLowerCase().includes(n)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, search, companyFilter, companyByAgent]);

  const byColumn = useMemo(() => {
    const map = new Map(COLUMNS.map(c => [c.id, []]));
    for (const t of filtered) {
      const col = map.has(t.status) ? t.status : 'INBOX';
      map.get(col).push(t);
    }
    return map;
  }, [filtered]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)', minHeight: 0 }}>
      <header className="section-head">
        <div>
          <h2>Tasks</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            {filtered.length} of {tasks?.length || 0} tasks
          </div>
        </div>
        <div className="actions" style={{ display: 'flex', gap: 4, padding: 3, background: 'var(--bg-subtle)', borderRadius: 999, border: '1px solid var(--border)' }}>
          <button type="button"
            onClick={() => setView('kanban')}
            style={{
              padding: '5px 12px', fontSize: 'var(--fs-xs)', fontWeight: 600,
              background: view === 'kanban' ? 'var(--bg-elevated)' : 'transparent',
              border: 'none', borderRadius: 999,
              color: view === 'kanban' ? 'var(--text)' : 'var(--text-muted)',
              boxShadow: view === 'kanban' ? 'var(--shadow-sm)' : 'none',
            }}>▦ Kanban</button>
          <button type="button"
            onClick={() => setView('table')}
            style={{
              padding: '5px 12px', fontSize: 'var(--fs-xs)', fontWeight: 600,
              background: view === 'table' ? 'var(--bg-elevated)' : 'transparent',
              border: 'none', borderRadius: 999,
              color: view === 'table' ? 'var(--text)' : 'var(--text-muted)',
              boxShadow: view === 'table' ? 'var(--shadow-sm)' : 'none',
            }}>☰ Table</button>
        </div>
      </header>

      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="search" placeholder="Search tasks or assignees…" value={search} onChange={e => setSearch(e.target.value)} style={{ minWidth: 240 }} />
        <select value={statusFilter ?? ''} onChange={e => setStatusFilter(e.target.value || null)}>
          <option value="">All statuses</option>
          {COLUMNS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching tasks" />
      ) : view === 'kanban' ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(220px, 1fr))`,
          gap: 'var(--sp-3)',
          overflowX: 'auto',
          paddingBottom: 8,
        }}>
          {COLUMNS.map(col => {
            const list = byColumn.get(col.id) || [];
            return (
              <div key={col.id} style={{
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius)',
                padding: 'var(--sp-3)',
                display: 'flex', flexDirection: 'column', gap: 6,
                minHeight: 200,
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  marginBottom: 4,
                }}>
                  <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    {col.label}
                  </span>
                  <span style={{
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--border)',
                    borderRadius: 999, padding: '0 8px',
                    fontSize: 11, fontWeight: 600,
                    color: 'var(--text-muted)',
                  }}>{list.length}</span>
                </div>
                {list.length === 0 ? (
                  <div style={{ color: 'var(--text-faint)', fontSize: 'var(--fs-xs)', padding: 8 }}>—</div>
                ) : (
                  <>
                    {list.slice(0, col.id === 'COMPLETED' ? 20 : 12).map(t => (
                      <TaskCard key={t.task_id} task={t} onSelect={onSelect} compact />
                    ))}
                    {list.length > (col.id === 'COMPLETED' ? 20 : 12) && (
                      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)', textAlign: 'center', padding: 6 }}>
                        +{list.length - (col.id === 'COMPLETED' ? 20 : 12)} more — switch to List view to see all
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)' }}>
                <Th>Title</Th>
                <Th>Assignee</Th>
                <Th>Status</Th>
                <Th>Priority</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map(t => (
                <tr key={t.task_id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <Td><span style={{ fontWeight: 500 }}>{t.title}</span></Td>
                  <Td><code style={{ fontFamily: 'var(--font-mono)' }}>{t.assignee}</code></Td>
                  <Td>{t.status}</Td>
                  <Td>{t.priority > 0 ? `P${t.priority}` : '—'}</Td>
                  <Td>{t.created_at ? new Date(t.created_at).toLocaleString() : '—'}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Th({ children }) {
  return <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{children}</th>;
}
function Td({ children }) {
  return <td style={{ padding: '10px 14px', fontSize: 'var(--fs-sm)', color: 'var(--text)' }}>{children}</td>;
}