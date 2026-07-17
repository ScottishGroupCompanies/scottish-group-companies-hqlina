/* Small formatting helpers */

export function relTime(input) {
  if (!input) return '—';
  const ts = typeof input === 'number' ? input : new Date(input).getTime();
  if (Number.isNaN(ts)) return '—';
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  const mo = Math.floor(d / 30);
  if (mo < 12) return `${mo}mo ago`;
  return `${Math.floor(mo / 12)}y ago`;
}

export function shortDate(input) {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function shortTime(input) {
  if (!input) return '—';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function fmtNumber(n) {
  if (n === null || n === undefined) return '—';
  if (typeof n !== 'number') return String(n);
  if (Math.abs(n) >= 1_000_000) return `${(n/1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n/1_000).toFixed(1)}k`;
  return String(n);
}

export function fmtPct(n) {
  if (n === null || n === undefined) return '—';
  if (typeof n !== 'number') return String(n);
  return `${(n * 100).toFixed(0)}%`;
}

export function fmtCurrency(n) {
  if (n === null || n === undefined) return null;
  if (typeof n !== 'number') return String(n);
  if (Math.abs(n) >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(4)}`;
}

export function initialsOf(name) {
  if (!name) return '·';
  return String(name).split(/\s+/).slice(0, 2).map(s => s[0] || '').join('').toUpperCase();
}