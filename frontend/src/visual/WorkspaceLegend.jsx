import StatusBadge from '../components/StatusBadge.jsx';

export default function WorkspaceLegend({ counts }) {
  const items = [
    { key: 'WORKING',          label: 'Working',         color: 'var(--ok)' },
    { key: 'IDLE',             label: 'Idle',            color: 'var(--neutral)' },
    { key: 'NEEDS_APPROVAL',   label: 'Needs approval',  color: 'var(--warn)' },
    { key: 'BLOCKED',          label: 'Blocked',         color: 'var(--orange, #f97316)' },
    { key: 'FAILED',           label: 'Failed',          color: 'var(--danger)' },
    { key: 'SCHEDULED',        label: 'Scheduled',       color: 'var(--info)' },
  ];
  return (
    <div className="fw-legend" role="list" aria-label="Status legend">
      {items.map(i => (
        <span key={i.key} role="listitem" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: i.color }} />
          {i.label}
          {counts && counts[i.key] != null && (
            <span style={{ marginLeft: 4, color: 'var(--text-faint)', fontFamily: 'var(--font-mono)' }}>
              {counts[i.key]}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}