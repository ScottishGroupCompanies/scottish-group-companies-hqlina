const VIEWS = [
  { id: 'spatial', label: 'Spatial HQ', icon: '◰' },
  { id: 'grid',    label: 'Agent Grid', icon: '▦' },
  { id: 'list',    label: 'List',       icon: '☰' },
  { id: 'dashboard', label: 'Operations', icon: '◧' },
];

export default function ViewSelector({ value, onChange, includeDashboard = true }) {
  const opts = VIEWS.filter(view => view.id !== 'spatial' && (includeDashboard || view.id !== 'dashboard'));
  return (
    <div style={{
      display: 'inline-flex', gap: 2, padding: 3,
      background: 'var(--bg-subtle)',
      borderRadius: 999,
      border: '1px solid var(--border)',
    }}>
      {opts.map(v => {
        const active = v.id === value;
        return (
          <button
            key={v.id}
            type="button"
            onClick={() => onChange?.(v.id)}
            style={{
              padding: '5px 12px',
              fontSize: 'var(--fs-xs)',
              fontWeight: 600,
              border: 'none',
              background: active ? 'var(--bg-elevated)' : 'transparent',
              color: active ? 'var(--text)' : 'var(--text-muted)',
              borderRadius: 999,
              boxShadow: active ? 'var(--shadow-sm)' : 'none',
            }}
            title={v.label}
          >
            <span aria-hidden style={{ marginRight: 6 }}>{v.icon}</span>{v.label}
          </button>
        );
      })}
    </div>
  );
}
