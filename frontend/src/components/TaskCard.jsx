export default function TaskCard({ task, onSelect, compact = false }) {
  const statusColor = {
    COMPLETED: 'var(--ok)',
    WORKING: 'var(--ok)',
    BLOCKED: 'var(--warn)',
    FAILED: 'var(--danger)',
    NEEDS_APPROVAL: 'var(--warn)',
    KAREL_APPROVAL: 'var(--warn)',
    INBOX: 'var(--neutral)',
    READY: 'var(--info)',
    ARCHIVED: 'var(--neutral)',
  }[task.status] || 'var(--neutral)';

  return (
    <button
      type="button"
      onClick={() => onSelect?.(task)}
      style={{
        display: 'block', width: '100%', textAlign: 'left',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderLeft: `3px solid ${statusColor}`,
        borderRadius: 'var(--radius)',
        padding: compact ? '10px 12px' : '14px 16px',
        cursor: 'pointer',
        transition: 'border-color .15s, box-shadow .15s, transform .05s',
      }}
    >
      <div style={{
        fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text)',
        marginBottom: 6, lineHeight: 1.35,
        display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
        overflow: 'hidden',
      }}>{task.title}</div>
      <div style={{
        display: 'flex', flexWrap: 'wrap', gap: 6,
        fontSize: 'var(--fs-xs)', color: 'var(--text-muted)',
        alignItems: 'center',
      }}>
        <span style={{ fontFamily: 'var(--font-mono)' }}>{task.assignee}</span>
        <span style={{ color: 'var(--text-faint)' }}>·</span>
        <span>{task.status}</span>
        {task.created_at && (
          <>
            <span style={{ color: 'var(--text-faint)' }}>·</span>
            <span>{new Date(task.created_at).toLocaleDateString()}</span>
          </>
        )}
        {task.priority > 0 && (
          <>
            <span style={{ color: 'var(--text-faint)' }}>·</span>
            <span style={{
              padding: '1px 6px', borderRadius: 4,
              background: task.priority >= 10 ? 'var(--danger-soft)' : 'var(--warn-soft)',
              color: task.priority >= 10 ? 'var(--danger)' : 'var(--warn)',
              fontWeight: 700, fontSize: 10, letterSpacing: '0.04em',
            }}>P{task.priority}</span>
          </>
        )}
      </div>
    </button>
  );
}