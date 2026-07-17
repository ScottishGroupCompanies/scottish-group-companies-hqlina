import { statusInfo, STATUS_COLORS_CSS } from '../lib/status.js';

export default function StatusBadge({ status, size = 'md', title }) {
  const info = statusInfo(status);
  const c = STATUS_COLORS_CSS[info.color] || STATUS_COLORS_CSS.neutral;
  const sz = size === 'sm' ? { fontSize: 10, padding: '2px 6px' }
            : size === 'lg' ? { fontSize: 13, padding: '4px 10px' }
            : { fontSize: 11, padding: '3px 8px' };
  return (
    <span
      title={title || info.label}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5,
        ...sz,
        background: c.bg,
        color: c.fg,
        borderRadius: 999,
        fontWeight: 600,
        letterSpacing: '0.02em',
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{
        width: 6, height: 6, borderRadius: 999, background: c.fg,
        boxShadow: `0 0 0 3px ${c.ring}`,
      }} />
      {info.label}
    </span>
  );
}