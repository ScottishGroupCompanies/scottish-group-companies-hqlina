import { fmtCurrency } from '../lib/format.js';

/**
 * CostDisplay — never invents figures. Three explicit states.
 *
 * Props:
 *   - actual: number (real cost we know)
 *   - estimated: number (rough estimate)
 *   - unavailable: boolean (no data, show the explanation)
 *   - currency: string label (default USD)
 */
export default function CostDisplay({ actual, estimated, unavailable, currency = 'USD', note }) {
  let body, label, color, bg, border;
  if (unavailable || (actual == null && estimated == null)) {
    label = 'Unavailable';
    body  = 'No usage data from current provider logs.';
    color = 'var(--text-muted)';
    bg    = 'var(--bg-subtle)';
    border= 'var(--border)';
  } else if (actual != null) {
    label = 'Actual';
    body  = fmtCurrency(actual);
    color = 'var(--ok)';
    bg    = 'var(--ok-soft)';
    border= 'rgba(16,185,129,.3)';
  } else {
    label = 'Estimated';
    body  = fmtCurrency(estimated);
    color = 'var(--warn)';
    bg    = 'var(--warn-soft)';
    border= 'rgba(245,158,11,.3)';
  }
  return (
    <div style={{
      display: 'inline-flex', alignItems: 'center', gap: 8,
      padding: '6px 10px',
      background: bg, border: `1px solid ${border}`,
      borderRadius: 8,
    }}>
      <span style={{
        fontSize: 9, fontWeight: 700, letterSpacing: '0.08em',
        textTransform: 'uppercase',
        color, padding: '2px 6px',
        background: 'rgba(255,255,255,.6)', borderRadius: 4,
      }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-md)', color: 'var(--text)' }}>
        {body}
      </span>
      {note && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>· {note}</span>}
    </div>
  );
}