import { fmtNumber } from '../lib/format.js';

export default function ModelBadge({ provider, model, size = 'sm' }) {
  if (!provider && !model) return null;
  const fs = size === 'lg' ? 13 : 11;
  const pad = size === 'lg' ? '4px 10px' : '3px 8px';
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      padding: pad,
      background: 'var(--bg-subtle)',
      border: '1px solid var(--border)',
      borderRadius: 999,
      fontSize: fs,
      fontFamily: 'var(--font-mono)',
      color: 'var(--text)',
      letterSpacing: '0.01em',
    }}>
      <span style={{
        width: 6, height: 6, borderRadius: 1, background: 'var(--accent)',
      }} />
      <span style={{ color: 'var(--text-muted)' }}>{provider || 'provider'}</span>
      <span style={{ color: 'var(--text-faint)' }}>/</span>
      <span>{model || 'model'}</span>
    </span>
  );
}

export function ModelMetricRow({ label, value, hint }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px dashed var(--border)' }}>
      <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-md)', fontWeight: 600, color: 'var(--text)' }}>
          {value === null || value === undefined ? '—' : fmtNumber(value)}
        </span>
        {hint && <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>{hint}</span>}
      </span>
    </div>
  );
}