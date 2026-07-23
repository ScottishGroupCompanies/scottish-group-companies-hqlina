/**
 * ModelsExecutiveView.jsx — Phase J.4
 * Executive cost-intelligence dashboard for Scottish Group Companies HQ.
 *
 * Structure:
 *   0. Top executive summary cards (9 KPIs + Direct Provider "Unavailable")
 *   1. Filter bar (Company / Team / Agent / Policy / Date range)
 *   A. OpenRouter Intelligence   — actual costs, real breakdowns
 *   B. Legacy / Direct Provider   — usage counts only, cost always Unavailable
 *   C. Combined HQ Usage           — roll-up, never conflates cost sources
 *   +  Charts: cost/req by day, cost/tokens/latency by model, agent/policy,
 *              fallback events over time, failure reasons
 *   +  Full ledger table with tier + fallback columns
 *
 * Data-truth rules (enforced visually):
 *   - "Actual"       → real OpenRouter response cost or real counts
 *   - "Derived"      → averages/ratios computed from actual data
 *   - "Unavailable"  → direct-provider cost / any figure we do not have
 *                     Never shown as $0. Never estimated.
 *
 * Read-only. Never displays or handles API keys, prompts, or model responses.
 */
import { useEffect, useMemo, useState, useCallback } from 'react';
import { safeGet } from '../lib/api.js';

/* ── Formatters ─────────────────────────────────────────────────────────── */
function fmtCost(n) {
  if (n === null || n === undefined) return '—';
  if (n === 0) return '$0.000000';
  if (Math.abs(n) >= 1) return `$${n.toFixed(4)}`;
  if (Math.abs(n) >= 0.01) return `$${n.toFixed(5)}`;
  return `$${n.toFixed(6)}`;
}
function fmtInt(n)     { if (n === null || n === undefined) return '—'; return n.toLocaleString(); }
function fmtTokens(n)  { if (n === null || n === undefined) return '—'; if (n >= 1_000_000) return (n/1_000_000).toFixed(2)+'M'; if (n >= 1_000) return (n/1_000).toFixed(1)+'k'; return String(n); }
function fmtMs(n)      { if (n === null || n === undefined) return '—'; if (n >= 1000) return `${(n/1000).toFixed(2)}s`; return `${Math.round(n)}ms`; }
function fmtShortTs(s) { if (!s) return '—'; return s.replace('T', ' ').replace('Z', '').slice(0, 19); }

/* ── Design-token colors (from tokens.css) ──────────────────────────────── */
const NAVY_DEEP    = '#0b2540';
const NAVY_MEDIUM  = '#1e3a5f';
const NAVY_LIGHT   = '#3b5c8f';
const GREEN_ACTUAL = '#059669';
const GREEN_SOFT   = '#ecfdf5';
const GOLD_ACCENT  = '#b48c28';
const GOLD_SOFT    = '#fdf6e3';
const AMBER        = '#b45309';
const AMBER_SOFT   = '#fffbeb';
const MUTED        = '#64748b';
const MUTED_SOFT   = '#f1f5f9';
const BORDER       = '#e3e8f1';

/* ── Primitives ─────────────────────────────────────────────────────────── */
function Tag({ children, tone = 'actual', size = 'sm' }) {
  const palettes = {
    actual:      { bg: GREEN_SOFT,  color: GREEN_ACTUAL, border: 'rgba(16,185,129,.35)' },
    derived:     { bg: AMBER_SOFT,  color: AMBER,        border: 'rgba(245,158,11,.35)' },
    unavailable: { bg: '#f3f4f6',   color: '#6b7280',    border: '#d1d5db' },
    gold:        { bg: GOLD_SOFT,   color: GOLD_ACCENT,  border: 'rgba(180,140,40,.4)' },
    navy:        { bg: '#dbeafe',   color: NAVY_DEEP,    border: 'rgba(30,58,95,.3)' },
    danger:      { bg: '#fee2e2',   color: '#b91c1c',    border: 'rgba(220,38,38,.35)' },
    muted:       { bg: MUTED_SOFT,  color: MUTED,        border: BORDER },
  };
  const palette = palettes[tone] || palettes.muted;
  const sizes = size === 'sm'
    ? { fs: 9, pad: '2px 7px' }
    : { fs: 10, pad: '3px 9px' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center',
      fontSize: sizes.fs, fontWeight: 700, letterSpacing: '.06em',
      textTransform: 'uppercase', padding: sizes.pad, borderRadius: 999,
      background: palette.bg, color: palette.color,
      border: `1px solid ${palette.border}`, whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

function SectionHeader({ letter, title, subtitle, right }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      gap: 16, marginBottom: 12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div style={{
          width: 32, height: 32, borderRadius: 8,
          background: `linear-gradient(135deg, ${NAVY_DEEP}, ${NAVY_LIGHT})`,
          color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: 'var(--font-display, serif)', fontWeight: 700, fontSize: 15,
          boxShadow: 'var(--shadow-sm)',
        }}>{letter}</div>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display, serif)', fontSize: 17, color: NAVY_DEEP }}>
            {title}
          </h3>
          {subtitle && <div style={{ fontSize: 11.5, color: MUTED, marginTop: 2 }}>{subtitle}</div>}
        </div>
      </div>
      {right}
    </div>
  );
}

function Kard({ label, value, tag, sub, accent = 'navy', big = false }) {
  const gradients = {
    navy:   `linear-gradient(160deg, #fff 0%, #f8fafc 100%)`,
    green:  `linear-gradient(160deg, #fff 0%, ${GREEN_SOFT} 120%)`,
    gold:   `linear-gradient(160deg, #fff 0%, ${GOLD_SOFT} 120%)`,
    amber:  `linear-gradient(160deg, #fff 0%, ${AMBER_SOFT} 120%)`,
    muted:  `linear-gradient(160deg, #fff 0%, ${MUTED_SOFT} 120%)`,
  };
  const border = accent === 'green'
    ? 'rgba(16,185,129,.25)'
    : accent === 'gold'
    ? 'rgba(180,140,40,.25)'
    : accent === 'amber'
    ? 'rgba(245,158,11,.25)'
    : BORDER;
  return (
    <div style={{
      background: gradients[accent] || gradients.navy,
      border: `1px solid ${border}`,
      borderRadius: 14, padding: big ? '18px 20px' : '14px 16px',
      display: 'flex', flexDirection: 'column', gap: 8,
      minWidth: 0, boxShadow: 'var(--shadow-sm)',
      transition: 'transform .15s ease, box-shadow .15s ease',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{
          fontSize: 10.5, color: MUTED, textTransform: 'uppercase',
          letterSpacing: '.06em', fontWeight: 600,
        }}>{label}</span>
        {tag}
      </div>
      <div style={{
        fontFamily: 'var(--font-mono, monospace)',
        fontSize: big ? 26 : 20, fontWeight: 700, color: NAVY_DEEP,
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        letterSpacing: '-0.01em',
      }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: MUTED }}>{sub}</div>}
    </div>
  );
}

function Panel({ title, tag, children, style }) {
  return (
    <section style={{
      background: 'var(--bg-elevated, #fff)',
      border: `1px solid ${BORDER}`, borderRadius: 14, padding: 18,
      boxShadow: 'var(--shadow-sm)', display: 'flex', flexDirection: 'column', gap: 12,
      minWidth: 0, ...style,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h4 style={{ margin: 0, fontFamily: 'var(--font-display, serif)', fontSize: 14, color: NAVY_DEEP }}>{title}</h4>
        {tag}
      </div>
      {children}
    </section>
  );
}

function EmptyChart({ message = 'No data' }) {
  return (
    <div style={{
      minHeight: 120, display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: MUTED, fontSize: 12, fontStyle: 'italic',
      background: MUTED_SOFT, borderRadius: 8, border: `1px dashed ${BORDER}`,
    }}>{message}</div>
  );
}

/* ── Horizontal-bar mini chart (used for by-model, by-agent, by-policy) ─── */
function HBarChart({ data, labelKey, valueKey, formatFn = fmtInt, color = NAVY_MEDIUM }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => Math.abs(d[valueKey] || 0)), 0.000001);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {data.slice(0, 12).map((d, i) => (
        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 90px', gap: 10, alignItems: 'center', fontSize: 11.5 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{
              fontFamily: 'var(--font-mono, monospace)', color: NAVY_DEEP,
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              marginBottom: 3,
            }} title={d[labelKey]}>{d[labelKey]}</div>
            <div style={{ height: 6, background: MUTED_SOFT, borderRadius: 4, overflow: 'hidden' }}>
              <div style={{
                height: '100%',
                width: `${Math.max(((d[valueKey] || 0) / max) * 100, 2)}%`,
                background: `linear-gradient(90deg, ${color}, ${color}dd)`,
                transition: 'width .3s ease',
              }} />
            </div>
          </div>
          <div style={{ fontFamily: 'var(--font-mono, monospace)', fontWeight: 600, color: NAVY_DEEP, textAlign: 'right', fontSize: 11 }}>
            {formatFn(d[valueKey])}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Column chart for by-day series ─────────────────────────────────────── */
function ColumnChart({ data, valueKey, formatFn = fmtInt, color = NAVY_MEDIUM, dateKey = 'date' }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const series = data.slice(0, 14).reverse();  // oldest → newest for reading L→R
  const max = Math.max(...series.map(d => Math.abs(d[valueKey] || 0)), 0.000001);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 120, borderBottom: `1px solid ${BORDER}`, paddingBottom: 4 }}>
        {series.map((d, i) => {
          const h = Math.max(((d[valueKey] || 0) / max) * 100, 3);
          return (
            <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 0 }}>
              <div style={{ fontSize: 9.5, color: MUTED, fontFamily: 'var(--font-mono, monospace)' }}>
                {formatFn(d[valueKey])}
              </div>
              <div title={`${d[dateKey]}: ${formatFn(d[valueKey])}`}
                style={{
                  width: '100%',
                  height: `${h}%`,
                  background: `linear-gradient(180deg, ${color}, ${color}88)`,
                  borderRadius: '4px 4px 0 0',
                  transition: 'height .3s ease',
                }} />
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 6, fontSize: 9, color: MUTED }}>
        {series.map((d, i) => (
          <div key={i} style={{
            flex: 1, textAlign: 'center', minWidth: 0,
            fontFamily: 'var(--font-mono, monospace)',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
          }}>{(d[dateKey] || '').slice(5)}</div>
        ))}
      </div>
    </div>
  );
}

/* ── Ledger table ───────────────────────────────────────────────────────── */
function LedgerTable({ rows }) {
  if (!rows || rows.length === 0) return <EmptyChart message="No ledger rows match the current filters." />;
  const cols = [
    'Timestamp', 'Business Unit', 'Team', 'Agent', 'Policy',
    'Requested Model', 'Actual Model', 'Provider', 'Tier', 'Fallback',
    'In', 'Out', 'Total', 'Actual Cost', 'Latency', 'Status',
  ];
  return (
    <div style={{ overflow: 'auto', maxHeight: 480, border: `1px solid ${BORDER}`, borderRadius: 10 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5 }}>
        <thead>
          <tr style={{
            position: 'sticky', top: 0, background: '#f8fafc', zIndex: 1,
            borderBottom: `2px solid ${BORDER}`,
          }}>
            {cols.map(c => (
              <th key={c} style={{
                textAlign: 'left', padding: '9px 10px', whiteSpace: 'nowrap',
                color: MUTED, fontWeight: 600, fontSize: 10,
                textTransform: 'uppercase', letterSpacing: '.04em',
              }}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const isLegacy = r.tier_used === 'direct_nvidia_legacy';
            const isFallback = r.tier_used === 'openrouter_fallback';
            const isError = r.status === 'error';
            return (
              <tr key={i} style={{
                borderTop: `1px solid ${BORDER}`,
                background: isError ? '#fef2f2' : (isLegacy ? GOLD_SOFT : 'transparent'),
              }}>
                <td style={{ padding: '7px 10px', fontFamily: 'var(--font-mono, monospace)', whiteSpace: 'nowrap', color: MUTED }}>{fmtShortTs(r.timestamp)}</td>
                <td style={{ padding: '7px 10px', fontWeight: 600, color: NAVY_DEEP }}>{r.business_unit || '—'}</td>
                <td style={{ padding: '7px 10px', color: MUTED, whiteSpace: 'nowrap' }}>{r.team_id || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', color: NAVY_DEEP }}>{r.agent_id || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', color: MUTED, fontFamily: 'var(--font-mono, monospace)' }}>{r.policy_id || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono, monospace)', color: NAVY_DEEP }}>{r.requested_model || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono, monospace)', color: NAVY_DEEP }}>{r.actual_model || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', color: MUTED }}>{r.provider || '—'}</td>
                <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                  {r.tier_used === 'openrouter_primary'  && <Tag tone="navy">primary</Tag>}
                  {r.tier_used === 'openrouter_fallback' && <Tag tone="amber">fallback</Tag>}
                  {r.tier_used === 'direct_nvidia_legacy' && <Tag tone="gold">legacy nvidia</Tag>}
                  {r.tier_used === 'development'          && <Tag tone="muted">dev</Tag>}
                  {r.tier_used === 'openrouter_unknown'   && <Tag tone="muted">unknown</Tag>}
                </td>
                <td style={{ padding: '7px 10px' }}>{r.fallback_used ? <Tag tone="amber" size="sm">yes</Tag> : <span style={{ color: MUTED, fontSize: 11 }}>—</span>}</td>
                <td style={{ padding: '7px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(r.input_tokens)}</td>
                <td style={{ padding: '7px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(r.output_tokens)}</td>
                <td style={{ padding: '7px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600 }}>{fmtInt(r.total_tokens)}</td>
                <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: isLegacy ? MUTED : GREEN_ACTUAL, fontWeight: 600 }}>
                  {isLegacy ? <span style={{ fontSize: 10, fontStyle: 'italic' }}>Unavailable</span> : fmtCost(r.actual_cost_usd)}
                </td>
                <td style={{ padding: '7px 10px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: MUTED }}>{fmtMs(r.latency_ms)}</td>
                <td style={{ padding: '7px 10px' }}>
                  <Tag tone={r.status === 'success' ? 'actual' : r.status === 'error' ? 'danger' : 'muted'}>{r.status}</Tag>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ── Filter bar ─────────────────────────────────────────────────────────── */
const DATE_PRESETS = {
  all:      { label: 'All time',      days: null },
  today:    { label: 'Today',         days: 0 },
  'last-7':  { label: 'Last 7 days',  days: 7 },
  'last-30': { label: 'Last 30 days', days: 30 },
};

function todayISO() { return new Date().toISOString().slice(0, 10); }
function daysAgoISO(n) { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); }

function FilterBar({ filters, onChange, options }) {
  const set = (k, v) => onChange({ ...filters, [k]: v || '' });
  const applyPreset = (p) => {
    if (p === 'all')      onChange({ ...filters, date_from: '', date_to: '', _preset: 'all' });
    else if (p === 'today') onChange({ ...filters, date_from: todayISO(), date_to: todayISO(), _preset: 'today' });
    else if (p === 'last-7') onChange({ ...filters, date_from: daysAgoISO(7), date_to: todayISO(), _preset: 'last-7' });
    else if (p === 'last-30') onChange({ ...filters, date_from: daysAgoISO(30), date_to: todayISO(), _preset: 'last-30' });
  };
  const sel = { padding: '7px 10px', fontSize: 12, borderRadius: 8, border: `1px solid ${BORDER}`, background: '#fff', color: NAVY_DEEP, fontFamily: 'inherit', minWidth: 0 };
  const activePreset = filters._preset || 'all';
  return (
    <div style={{
      background: 'var(--bg-elevated, #fff)', border: `1px solid ${BORDER}`,
      borderRadius: 12, padding: 12, display: 'flex', flexWrap: 'wrap',
      gap: 10, alignItems: 'center', boxShadow: 'var(--shadow-sm)',
    }}>
      <span style={{ fontSize: 10, color: MUTED, textTransform: 'uppercase', letterSpacing: '.06em', fontWeight: 600, marginRight: 4 }}>Filters</span>
      <select style={sel} value={filters.business_unit} onChange={e => set('business_unit', e.target.value)}>
        <option value="">Company: All</option>
        {(options?.companies || []).map(v => <option key={v} value={v}>{options?.known_labels?.[v] || v}</option>)}
      </select>
      <select style={sel} value={filters.team_id} onChange={e => set('team_id', e.target.value)}>
        <option value="">Team: All</option>
        {(options?.teams || []).map(v => <option key={v} value={v}>{v}</option>)}
      </select>
      <select style={sel} value={filters.agent_id} onChange={e => set('agent_id', e.target.value)}>
        <option value="">Agent: All</option>
        {(options?.agents || []).map(v => <option key={v} value={v}>{v}</option>)}
      </select>
      <select style={sel} value={filters.policy_id} onChange={e => set('policy_id', e.target.value)}>
        <option value="">Policy: All</option>
        {(options?.policies || []).map(v => <option key={v} value={v}>{v}</option>)}
      </select>
      <div style={{ display: 'flex', gap: 4, marginLeft: 4 }}>
        {Object.entries(DATE_PRESETS).map(([k, p]) => (
          <button key={k} type="button" onClick={() => applyPreset(k)} style={{
            padding: '7px 10px', fontSize: 11, borderRadius: 8, cursor: 'pointer',
            border: `1px solid ${activePreset === k ? NAVY_DEEP : BORDER}`,
            background: activePreset === k ? NAVY_DEEP : '#fff',
            color: activePreset === k ? '#fff' : NAVY_DEEP,
            fontWeight: activePreset === k ? 600 : 400,
          }}>{p.label}</button>
        ))}
      </div>
      <input type="date" style={sel} value={filters.date_from} onChange={e => onChange({ ...filters, date_from: e.target.value, _preset: 'custom' })} />
      <span style={{ color: MUTED }}>→</span>
      <input type="date" style={sel} value={filters.date_to} onChange={e => onChange({ ...filters, date_to: e.target.value, _preset: 'custom' })} />
      {(filters.business_unit || filters.team_id || filters.agent_id || filters.policy_id || filters.date_from || filters.date_to) && (
        <button type="button" onClick={() => onChange({ business_unit: '', team_id: '', agent_id: '', policy_id: '', date_from: '', date_to: '', _preset: 'all' })}
          style={{ ...sel, cursor: 'pointer', marginLeft: 'auto', color: MUTED }}>
          Clear
        </button>
      )}
    </div>
  );
}

/* ── Main view ──────────────────────────────────────────────────────────── */
function qs(f) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (v && !k.startsWith('_')) p.set(k, v);
  }
  const s = p.toString();
  return s ? `?${s}` : '';
}

export default function ModelsExecutiveView() {
  const [filters, setFilters] = useState({
    business_unit: '', team_id: '', agent_id: '', policy_id: '',
    date_from: '', date_to: '', _preset: 'all',
  });
  const [options, setOptions] = useState(null);
  const [summary, setSummary] = useState(null);
  const [orByDay, setOrByDay] = useState(null);
  const [orByModel, setOrByModel] = useState(null);
  const [orByAgent, setOrByAgent] = useState(null);
  const [orByPolicy, setOrByPolicy] = useState(null);
  const [fallbackByDay, setFallbackByDay] = useState(null);
  const [failReasons, setFailReasons] = useState(null);
  const [legacy, setLegacy] = useState(null);
  const [combined, setCombined] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [loading, setLoading] = useState(true);

  // One-time filter options load
  useEffect(() => {
    (async () => { setOptions(await safeGet('/models/filter-options')); })();
  }, []);

  const reload = useCallback(async () => {
    const q = qs(filters);
    const [s, byDay, byModel, byAgent, byPolicy, fb, fr, lg, cb, lgr] = await Promise.all([
      safeGet(`/models/executive-summary${q}`),
      safeGet(`/models/openrouter/by-day${q}`),
      safeGet(`/models/openrouter/by-model${q}`),
      safeGet(`/models/openrouter/by-agent${q}`),
      safeGet(`/models/openrouter/by-policy${q}`),
      safeGet(`/models/openrouter/fallback-by-day${q}`),
      safeGet(`/models/openrouter/failure-reasons${q}`),
      safeGet(`/models/legacy/summary${q}`),
      safeGet(`/models/combined/summary${q}`),
      safeGet(`/models/ledger?limit=300${q ? '&' + q.slice(1) : ''}`),
    ]);
    setSummary(s); setOrByDay(byDay); setOrByModel(byModel); setOrByAgent(byAgent);
    setOrByPolicy(byPolicy); setFallbackByDay(fb); setFailReasons(fr);
    setLegacy(lg); setCombined(cb); setLedger(lgr); setLoading(false);
  }, [filters]);

  useEffect(() => { reload(); }, [reload]);

  const cards = summary?.cards || {};
  const ledgerRows = ledger?.rows || [];

  if (loading && !summary) {
    return <div style={{ padding: 40, color: MUTED, fontSize: 13, textAlign: 'center' }}>Loading executive dashboard…</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ═══ HEADER ═══ */}
      <div style={{
        background: `linear-gradient(135deg, ${NAVY_DEEP} 0%, ${NAVY_MEDIUM} 100%)`,
        borderRadius: 14, padding: '20px 24px', color: '#fff',
        boxShadow: 'var(--shadow-md)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 20,
      }}>
        <div>
          <div style={{ fontSize: 10.5, letterSpacing: '.15em', textTransform: 'uppercase', opacity: 0.75, marginBottom: 6 }}>
            Scottish Group Companies · Cost Intelligence
          </div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display, serif)', fontSize: 24, letterSpacing: '-0.01em' }}>
            Models &amp; Usage
          </h2>
          <div style={{ fontSize: 12, opacity: 0.8, marginTop: 4 }}>
            Executive dashboard · Real OpenRouter cost · Direct-provider usage clearly separated · Read-only
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <Tag tone="gold" size="lg">Phase J.4 · Preview</Tag>
          {!summary?.available && <Tag tone="danger" size="lg">Ledger Unavailable</Tag>}
        </div>
      </div>

      {/* ═══ TOP EXECUTIVE SUMMARY CARDS ═══ */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
        <Kard label="OpenRouter Cost · Today"    value={fmtCost(cards.openrouter_cost_today?.value)}    tag={<Tag>Actual</Tag>} accent="green" big />
        <Kard label="OpenRouter Cost · This Month" value={fmtCost(cards.openrouter_cost_month?.value)}  tag={<Tag>Actual</Tag>} accent="green" big />
        <Kard label="Requests · Today"            value={fmtInt(cards.openrouter_requests_today?.value)} tag={<Tag tone="muted">Actual</Tag>} />
        <Kard label="Total Tokens · Today"        value={fmtTokens(cards.total_tokens_today?.value)}     tag={<Tag tone="muted">Actual</Tag>} />
        <Kard label="Average Latency"              value={fmtMs(cards.average_latency_ms?.value)}         tag={<Tag tone="derived">Derived</Tag>} accent="amber" />
        <Kard label="Failed Calls"                 value={fmtInt(cards.failed_calls?.value)}              tag={<Tag tone="muted">Actual</Tag>} accent={cards.failed_calls?.value > 0 ? 'amber' : 'muted'} />
        <Kard label="Fallback Events"              value={fmtInt(cards.fallback_events?.value)}           tag={<Tag tone="muted">Actual</Tag>} accent={cards.fallback_events?.value > 0 ? 'gold' : 'muted'} />
        <Kard label="Unattributed Usage"           value={fmtInt(cards.unattributed_usage?.value)}        tag={<Tag tone="muted">Actual</Tag>} accent={cards.unattributed_usage?.value > 0 ? 'amber' : 'muted'} />
        <Kard
          label="Direct Provider Cost"
          value={<span style={{ fontSize: 15, fontStyle: 'italic', color: MUTED }}>Unavailable</span>}
          tag={<Tag tone="unavailable">Unavailable</Tag>}
          sub="Billing not connected"
          accent="muted"
        />
      </div>

      {/* ═══ FILTERS ═══ */}
      <FilterBar filters={filters} onChange={setFilters} options={options} />

      {/* ═══ SECTION A — OPENROUTER INTELLIGENCE ═══ */}
      <div>
        <SectionHeader
          letter="A"
          title="OpenRouter Intelligence"
          subtitle="Actual OpenRouter charges from response usage · never estimated"
          right={<Tag tone="actual">Actual</Tag>}
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
          <Panel title="Actual Cost by Day" tag={<Tag tone="actual" size="sm">USD</Tag>}>
            <ColumnChart data={orByDay?.by_day} valueKey="actual_cost_usd" formatFn={fmtCost} color={GREEN_ACTUAL} />
          </Panel>
          <Panel title="Requests by Day">
            <ColumnChart data={orByDay?.by_day} valueKey="requests" formatFn={fmtInt} color={NAVY_MEDIUM} />
          </Panel>
          <Panel title="Cost by Model" tag={<Tag tone="actual" size="sm">USD</Tag>}>
            <HBarChart data={orByModel?.by_model} labelKey="model" valueKey="actual_cost_usd" formatFn={fmtCost} color={GREEN_ACTUAL} />
          </Panel>
          <Panel title="Tokens by Model">
            <HBarChart data={orByModel?.by_model} labelKey="model" valueKey="total_tokens" formatFn={fmtTokens} color={NAVY_MEDIUM} />
          </Panel>
          <Panel title="Latency by Model" tag={<Tag tone="derived" size="sm">Derived</Tag>}>
            <HBarChart data={orByModel?.by_model} labelKey="model" valueKey="average_latency_ms" formatFn={fmtMs} color={AMBER} />
          </Panel>
          <Panel title="Usage by Agent" tag={<Tag tone="actual" size="sm">USD</Tag>}>
            <HBarChart data={orByAgent?.by_agent} labelKey="agent_id" valueKey="actual_cost_usd" formatFn={fmtCost} color={NAVY_DEEP} />
          </Panel>
          <Panel title="Usage by Policy" tag={<Tag tone="actual" size="sm">USD</Tag>}>
            <HBarChart data={orByPolicy?.by_policy} labelKey="policy_id" valueKey="actual_cost_usd" formatFn={fmtCost} color={NAVY_LIGHT} />
          </Panel>
          <Panel title="Fallback Events over Time" tag={<Tag tone="gold" size="sm">Events</Tag>}>
            <ColumnChart data={fallbackByDay?.by_day} valueKey="events" formatFn={fmtInt} color={GOLD_ACCENT} />
          </Panel>
          <Panel title="Failure Reasons Breakdown" tag={<Tag tone="danger" size="sm">Errors</Tag>}>
            <HBarChart data={failReasons?.reasons} labelKey="reason" valueKey="count" formatFn={fmtInt} color="#dc2626" />
          </Panel>
        </div>
      </div>

      {/* ═══ SECTION B — LEGACY / DIRECT PROVIDER USAGE ═══ */}
      <div>
        <SectionHeader
          letter="B"
          title="Legacy / Direct Provider Usage"
          subtitle="Non-OpenRouter transports · usage tracked · billing not connected"
          right={<Tag tone="unavailable">Cost Unavailable</Tag>}
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 }}>
          <Kard label="Legacy Requests" value={fmtInt(legacy?.summary?.requests?.value)} tag={<Tag tone="muted">Actual</Tag>} accent="gold" />
          <Kard label="Successful" value={fmtInt(legacy?.summary?.successful?.value)} tag={<Tag tone="muted">Actual</Tag>} />
          <Kard label="Failed" value={fmtInt(legacy?.summary?.failed?.value)} tag={<Tag tone="muted">Actual</Tag>} />
          <Kard label="Total Tokens" value={fmtTokens(legacy?.summary?.total_tokens?.value)} tag={<Tag tone="muted">Actual</Tag>} />
          <Kard label="Average Latency" value={fmtMs(legacy?.summary?.average_latency_ms?.value)} tag={<Tag tone="derived">Derived</Tag>} accent="amber" />
          <Kard
            label="Direct Cost"
            value={<span style={{ fontSize: 15, fontStyle: 'italic', color: MUTED }}>Unavailable</span>}
            tag={<Tag tone="unavailable">Unavailable</Tag>}
            sub="Billing not connected"
            accent="muted"
          />
        </div>
        <Panel title="Direct-Provider Models" tag={<Tag tone="gold" size="sm">Legacy</Tag>}>
          {(legacy?.by_model || []).length === 0 ? (
            <EmptyChart message="No direct-provider calls recorded in the current filter." />
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: `2px solid ${BORDER}` }}>
                    {['Provider', 'Model', 'Requests', 'Total Tokens', 'Avg Latency', 'Actual Cost'].map(h => (
                      <th key={h} style={{ textAlign: 'left', padding: '9px 10px', fontSize: 10, color: MUTED, textTransform: 'uppercase', letterSpacing: '.04em', fontWeight: 600 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {legacy.by_model.map((m, i) => (
                    <tr key={i} style={{ borderTop: `1px solid ${BORDER}` }}>
                      <td style={{ padding: '8px 10px', color: NAVY_DEEP }}>{m.provider}</td>
                      <td style={{ padding: '8px 10px', fontFamily: 'var(--font-mono, monospace)', color: NAVY_DEEP }}>{m.model}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(m.requests)}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtInt(m.total_tokens)}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: MUTED }}>{fmtMs(m.average_latency_ms)}</td>
                      <td style={{ padding: '8px 10px' }}>
                        <Tag tone="unavailable">{m.cost_label || 'Unavailable — billing not connected'}</Tag>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      {/* ═══ SECTION C — COMBINED HQ USAGE ═══ */}
      <div>
        <SectionHeader
          letter="C"
          title="Combined HQ Usage"
          subtitle="Roll-up across OpenRouter + legacy · cost sources never mixed"
          right={<Tag tone="navy">Roll-up</Tag>}
        />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
          <Kard label="Total Requests" value={fmtInt(combined?.combined?.total_requests?.value)} tag={<Tag>Actual</Tag>} accent="navy" big />
          <Kard label="Total Tokens" value={fmtTokens(combined?.combined?.total_tokens?.value)} tag={<Tag>Actual</Tag>} accent="navy" big />
          <Kard label="OpenRouter Actual Cost" value={fmtCost(combined?.combined?.openrouter_actual_cost?.value)} tag={<Tag>Actual</Tag>} accent="green" big />
          <Kard
            label="Direct Provider Cost"
            value={<span style={{ fontSize: 15, fontStyle: 'italic', color: MUTED }}>Unavailable</span>}
            tag={<Tag tone="unavailable">Unavailable</Tag>}
            sub="Billing not connected"
            accent="muted"
          />
          <Kard label="OpenRouter Requests" value={fmtInt(combined?.combined?.openrouter_requests?.value)} tag={<Tag tone="muted">Actual</Tag>} accent="green" />
          <Kard label="Legacy Requests" value={fmtInt(combined?.combined?.legacy_requests?.value)} tag={<Tag tone="muted">Actual</Tag>} accent="gold" />
          <Kard label="Fallback Events" value={fmtInt(combined?.combined?.fallback_events?.value)} tag={<Tag tone="muted">Actual</Tag>} accent={combined?.combined?.fallback_events?.value > 0 ? 'gold' : 'muted'} />
          <Kard label="Failed Calls" value={fmtInt(combined?.combined?.failed_calls?.value)} tag={<Tag tone="muted">Actual</Tag>} accent={combined?.combined?.failed_calls?.value > 0 ? 'amber' : 'muted'} />
        </div>
      </div>

      {/* ═══ LEDGER TABLE ═══ */}
      <div>
        <SectionHeader
          letter="◈"
          title="Usage Ledger"
          subtitle={`${ledgerRows.length} rows · latest first · row shading: gold = direct NVIDIA legacy, red = error`}
          right={<Tag tone="muted">Read-only</Tag>}
        />
        <LedgerTable rows={ledgerRows} />
      </div>
    </div>
  );
}
