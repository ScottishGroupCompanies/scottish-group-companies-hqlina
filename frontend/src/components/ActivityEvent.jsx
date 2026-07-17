export default function ActivityEvent({ event }) {
  if (!event) return null;
  const kindColor = {
    created: 'var(--info)',
    heartbeat: 'var(--neutral)',
    blocked: 'var(--warn)',
    commented: 'var(--accent)',
    completed: 'var(--ok)',
    failed: 'var(--danger)',
  }[event.kind] || 'var(--neutral)';

  return (
    <div style={{
      display: 'flex', gap: 12, alignItems: 'flex-start',
      padding: '12px 0',
      borderBottom: '1px solid var(--border)',
    }}>
      <span style={{
        width: 8, height: 8, marginTop: 6, flexShrink: 0,
        borderRadius: 999, background: kindColor,
        boxShadow: `0 0 0 3px color-mix(in srgb, ${kindColor} 25%, transparent)`,
      }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontSize: 'var(--fs-sm)', color: 'var(--text)',
          lineHeight: 1.45,
          wordBreak: 'break-word',
        }}>
          {event.message}
        </div>
        <div style={{
          marginTop: 4,
          display: 'flex', gap: 8, flexWrap: 'wrap',
          fontSize: 'var(--fs-xs)', color: 'var(--text-muted)',
        }}>
          {event.agent && (
            <span style={{ fontFamily: 'var(--font-mono)' }}>{event.agent}</span>
          )}
          {event.kind && (
            <span style={{
              padding: '1px 6px', borderRadius: 4,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
              textTransform: 'uppercase',
              fontWeight: 600, fontSize: 10, letterSpacing: '0.04em',
              color: kindColor,
            }}>{event.kind}</span>
          )}
          {event.created_at && (
            <span>{new Date(event.created_at).toLocaleString()}</span>
          )}
        </div>
      </div>
    </div>
  );
}