import { fmtNumber } from '../lib/format.js';

export default function MetricCard({
  label, value, sub, accent = 'neutral', icon, trend, source,
}) {
  const accentMap = {
    neutral: { bar: 'var(--neutral)', bg: 'var(--neutral-soft)' },
    ok:      { bar: 'var(--ok)',      bg: 'var(--ok-soft)' },
    warn:    { bar: 'var(--warn)',    bg: 'var(--warn-soft)' },
    danger:  { bar: 'var(--danger)',  bg: 'var(--danger-soft)' },
    info:    { bar: 'var(--info)',    bg: 'var(--info-soft)' },
    accent:  { bar: 'var(--accent)',  bg: 'var(--accent-soft)' },
  };
  const a = accentMap[accent] || accentMap.neutral;

  return (
    <div className="card metric-card" style={{ position: 'relative', overflow: 'hidden' }}>
      <span style={{
        position: 'absolute', left: 0, top: 0, bottom: 0, width: 3,
        background: a.bar, opacity: .85,
      }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <span className="label-eyebrow">{label}</span>
        {icon && <span aria-hidden style={{ fontSize: 14, color: 'var(--text-faint)' }}>{icon}</span>}
      </div>
      <div style={{
        fontFamily: 'var(--font-display)',
        fontSize: 'var(--fs-3xl)',
        fontWeight: 600,
        lineHeight: 1.1,
        color: 'var(--text)',
        letterSpacing: '-0.02em',
        fontVariantNumeric: 'tabular-nums',
      }}>
        {value === null || value === undefined ? '—' : fmtNumber(value)}
      </div>
      {(sub || trend || source) && (
        <div style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center', color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>
          {sub && <span>{sub}</span>}
          {trend && <span style={{ color: trend.color || 'var(--text-muted)' }}>{trend.label}</span>}
          {source && <span style={{ color: 'var(--text-faint)' }}>· {source}</span>}
        </div>
      )}
    </div>
  );
}