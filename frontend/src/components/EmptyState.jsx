export default function EmptyState({ icon = '◌', title, sub, action }) {
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
      gap: 8, padding: '32px 16px', color: 'var(--text-muted)',
      textAlign: 'center',
    }}>
      <div style={{
        width: 48, height: 48, borderRadius: '50%',
        background: 'var(--bg-subtle)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 22, color: 'var(--text-faint)',
      }}>
        {icon}
      </div>
      {title && <div style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</div>}
      {sub && <div style={{ fontSize: 'var(--fs-sm)', maxWidth: 360 }}>{sub}</div>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}