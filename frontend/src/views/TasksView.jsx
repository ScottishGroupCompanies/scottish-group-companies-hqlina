import { useMemo, useState } from 'react';
import TaskCard from '../components/TaskCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { relTime } from '../lib/format.js';
import { CONTENT_TEAM_DEFS } from '../lib/operations.js';

const COLUMNS = [
  { id: 'INBOX',          label: 'Inbox' },
  { id: 'READY',          label: 'Ready' },
  { id: 'WORKING',        label: 'Running' },
  { id: 'NEEDS_APPROVAL', label: 'Needs approval' },
  { id: 'BLOCKED',        label: 'Blocked' },
  { id: 'COMPLETED',      label: 'Completed' },
  { id: 'FAILED',         label: 'Failed' },
];

// Maps assignee id → { team, company, parent }
const WORKER_CONTEXT = {
  // SSG Classes Team workers (skills under ssg-classes)
  'ssg-classes-orchestrator':    { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-keyword-research':{ team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-content-strategist':{ team: 'SSG Classes Team',   company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-blog-writer':     { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-hero-image':      { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-seo-qa':          { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-editorial-qa':    { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-blog-publisher':  { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  'ssg-classes-reporting':       { team: 'SSG Classes Team',     company: 'SSG Classes',  parent: 'ssg-classes' },
  // PFW Content & Publishing Team (subagents)
  'pfwks-seo-creator':           { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
  'pfwks-hero-generator':        { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
  'pfwks-fb-poster':             { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
  'pfwks-ig-poster':             { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
  'pfwks-pin-poster':            { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
  'pfwks-video-producer':        { team: 'PFW Content Team',     company: 'PFW',          parent: 'picture-framing-brand-lead' },
};

function workerCtx(assignee) { return WORKER_CONTEXT[assignee] || null; }

export default function TasksView({ tasks, onSelect, companyFilter, agents }) {
  const [view, setView]               = useState('kanban');
  const [search, setSearch]           = useState('');
  const [statusFilter, setStatus]     = useState(null);
  const [teamFilter, setTeamFilter]   = useState('');

  const companyByAgent = useMemo(() => {
    const m = new Map();
    for (const a of (agents || [])) m.set(a.profile_id, a.brand);
    return m;
  }, [agents]);

  const filtered = useMemo(() => {
    return (tasks || []).filter(t => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (companyFilter) {
        const brand = companyByAgent.get(t.assignee) || workerCtx(t.assignee)?.company || '';
        if (!brand?.toLowerCase().includes(companyFilter.toLowerCase())) return false;
      }
      if (teamFilter) {
        const ctx = workerCtx(t.assignee);
        if (!ctx?.team?.toLowerCase().includes(teamFilter.toLowerCase())) return false;
      }
      if (search) {
        const n = search.toLowerCase();
        const ctx = workerCtx(t.assignee);
        const hay = [t.title, t.assignee, ctx?.team, ctx?.company, ctx?.parent].join(' ').toLowerCase();
        if (!hay.includes(n)) return false;
      }
      return true;
    });
  }, [tasks, statusFilter, search, companyFilter, teamFilter, companyByAgent]);

  const byColumn = useMemo(() => {
    const map = new Map(COLUMNS.map(c => [c.id, []]));
    for (const t of filtered) map.get(map.has(t.status) ? t.status : 'INBOX').push(t);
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
          {['kanban','table'].map(v => (
            <button key={v} type="button" onClick={() => setView(v)} style={{
              padding: '5px 12px', fontSize: 'var(--fs-xs)', fontWeight: 600,
              background: view === v ? 'var(--bg-elevated)' : 'transparent',
              border: 'none', borderRadius: 999,
              color: view === v ? 'var(--text)' : 'var(--text-muted)',
              boxShadow: view === v ? 'var(--shadow-sm)' : 'none',
            }}>{v === 'kanban' ? '▦ Kanban' : '☰ Table'}</button>
          ))}
        </div>
      </header>

      {/* Filter bar */}
      <div style={{ display: 'flex', gap: 'var(--sp-3)', alignItems: 'center', flexWrap: 'wrap' }}>
        <input
          type="search"
          placeholder="Search tasks, assignees, teams, companies…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          style={{ minWidth: 260 }}
        />
        <select value={statusFilter ?? ''} onChange={e => setStatus(e.target.value || null)}>
          <option value="">All statuses</option>
          {COLUMNS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
        <select value={teamFilter} onChange={e => setTeamFilter(e.target.value)}>
          <option value="">All teams</option>
          {CONTENT_TEAM_DEFS.map(team => <option key={team.id} value={team.name}>{team.name}</option>)}
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState title="No matching tasks" />
      ) : view === 'kanban' ? (
        <div style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(220px, 1fr))`,
          gap: 'var(--sp-3)', overflowX: 'auto', paddingBottom: 8,
        }}>
          {COLUMNS.map(col => {
            const list = byColumn.get(col.id) || [];
            return (
              <div key={col.id} style={{
                background: 'var(--bg-subtle)', borderRadius: 'var(--radius)',
                padding: 'var(--sp-3)', display: 'flex', flexDirection: 'column', gap: 6, minHeight: 200,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.06em' }}>
                    {col.label}
                  </span>
                  <span style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border)', borderRadius: 999, padding: '0 8px', fontSize: 11, fontWeight: 600, color: 'var(--text-muted)' }}>
                    {list.length}
                  </span>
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
                        +{list.length - (col.id === 'COMPLETED' ? 20 : 12)} more — switch to Table view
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
                <Th>Company</Th>
                <Th>Team</Th>
                <Th>Assignee</Th>
                <Th>Status</Th>
                <Th>Priority</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 100).map(t => {
                const ctx = workerCtx(t.assignee);
                return (
                  <tr key={t.task_id} onClick={() => onSelect?.(t)} style={{ borderBottom: '1px solid var(--border)', cursor: 'pointer' }}>
                    <Td><span style={{ fontWeight: 500 }}>{t.title}</span></Td>
                    <Td>
                      {ctx?.company ? (
                        <span style={{ fontSize: 11, background: '#f0fdf4', color: '#15803d', padding: '2px 7px', borderRadius: 10, fontWeight: 600 }}>
                          {ctx.company}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{companyByAgent.get(t.assignee) || '—'}</span>
                      )}
                    </Td>
                    <Td>
                      {ctx?.team ? (
                        <span style={{ fontSize: 11, background: '#f5f3ff', color: '#7c3aed', padding: '2px 7px', borderRadius: 10, fontWeight: 600 }}>
                          {ctx.team}
                        </span>
                      ) : '—'}
                    </Td>
                    <Td>
                      <code style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{t.assignee}</code>
                      {ctx?.parent && ctx.parent !== t.assignee && (
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 1 }}>↳ {ctx.parent}</div>
                      )}
                    </Td>
                    <Td>{t.status}</Td>
                    <Td>{t.priority > 0 ? `P${t.priority}` : '—'}</Td>
                    <Td>{t.created_at ? new Date(t.created_at * 1000).toLocaleString() : '—'}</Td>
                  </tr>
                );
              })}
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
  return <td style={{ padding: '10px 14px', fontSize: 'var(--fs-sm)', color: 'var(--text)', verticalAlign: 'top' }}>{children}</td>;
}
