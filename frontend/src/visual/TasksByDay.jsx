/**
 * TasksByDay — panel that shows task creation/completion grouped by day.
 * Reads from /api/tasks/by-day (real data, no fabrication).
 */
import { relTime } from '../lib/format.js';

const STATUS_COLORS = {
  created:   '#3b82f6',  // blue
  completed: '#10b981',  // green
  failed:    '#ef4444',  // red
  blocked:   '#f59e0b',  // amber
};

function DayRow({ day, stats, maxCreated }) {
  const total = stats.created;
  const completedPct = total ? Math.round((stats.completed / total) * 100) : 0;
  const failedPct = total ? Math.round((stats.failed / total) * 100) : 0;
  const blockedPct = total ? Math.round((stats.blocked / total) * 100) : 0;
  const agents = Object.entries(stats.by_agent || {})
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: '120px 1fr auto',
      alignItems: 'center',
      gap: 12,
      padding: '10px 12px',
      borderBottom: '1px solid var(--border)',
    }}>
      <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-sm)', color: 'var(--text)' }}>
        {day}
      </div>
      <div>
        <div style={{
          height: 22,
          background: 'var(--bg-subtle)',
          borderRadius: 4,
          overflow: 'hidden',
          display: 'flex',
          border: '1px solid var(--border)',
        }}>
          <div style={{
            width: `${(stats.completed / maxCreated) * 100}%`,
            background: STATUS_COLORS.completed,
            transition: 'width 0.3s',
          }} />
          {stats.failed > 0 && (
            <div style={{
              width: `${(stats.failed / maxCreated) * 100}%`,
              background: STATUS_COLORS.failed,
            }} title={`${stats.failed} failed`} />
          )}
          {stats.blocked > 0 && (
            <div style={{
              width: `${(stats.blocked / maxCreated) * 100}%`,
              background: STATUS_COLORS.blocked,
            }} title={`${stats.blocked} blocked`} />
          )}
        </div>
        {agents.length > 0 && (
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>
            {agents.map(([a, n]) => `${a}×${n}`).join('  ·  ')}
          </div>
        )}
      </div>
      <div style={{ textAlign: 'right', minWidth: 110 }}>
        <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text)' }}>
          {total} task{total === 1 ? '' : 's'}
        </div>
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          <span style={{ color: STATUS_COLORS.completed }}>{stats.completed} done</span>
          {stats.failed > 0 && <span> · <span style={{ color: STATUS_COLORS.failed }}>{stats.failed} fail</span></span>}
          {stats.blocked > 0 && <span> · <span style={{ color: STATUS_COLORS.blocked }}>{stats.blocked} blk</span></span>}
        </div>
      </div>
    </div>
  );
}

export default function TasksByDay({ data, title = 'Tasks by day' }) {
  if (!data || !data.by_day || Object.keys(data.by_day).length === 0) {
    return null;
  }
  // Sort days newest first
  const days = Object.keys(data.by_day).sort().reverse().slice(0, 14);
  const maxCreated = Math.max(...days.map(d => data.by_day[d].created), 1);

  return (
    <section className="card" style={{ padding: 0 }}>
      <header className="section-head" style={{ padding: 'var(--sp-3) var(--sp-4)', borderBottom: '1px solid var(--border)' }}>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-md)' }}>{title}</h3>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            {data.totals && (
              <>
                {data.totals.created} created · {data.totals.completed} completed
                {data.totals.failed > 0 && ` · ${data.totals.failed} failed`}
                {data.totals.blocked > 0 && ` · ${data.totals.blocked} blocked`}
                {' '}· last 14 days
              </>
            )}
          </div>
        </div>
      </header>
      <div>
        {days.map(d => <DayRow key={d} day={d} stats={data.by_day[d]} maxCreated={maxCreated} />)}
      </div>
    </section>
  );
}
