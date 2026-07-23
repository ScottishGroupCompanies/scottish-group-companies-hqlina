/**
 * OpenRouterCostSection.jsx — Phase J.2
 * Local, read-only preview of "OpenRouter — Actual Cost" inside Models & Usage.
 *
 * Data-truth rules (per Phase J.0-J.2 instructions):
 *  - Every cost figure is labeled "Actual OpenRouter Cost" — never invented,
 *    never estimated. Comes straight from the ledger's actual_cost_usd column,
 *    which itself is a pass-through of OpenRouter's own response `usage.cost`.
 *  - Derived ratios (e.g. average latency) are labeled "Derived".
 *  - Anything not connected (Higgsfield, video provider, direct billing) is
 *    labeled "Not Connected" — never shown as $0.
 *  - Never mixes other providers' costs into this section's totals.
 */
import { useEffect, useMemo, useState } from 'react';
import { Api } from '../lib/api.js';

function fmtCostPrecise(n) {
  if (n === null || n === undefined) return '—';
  if (typeof n !== 'number') return String(n);
  if (n === 0) return '$0.000000';
  if (Math.abs(n) >= 1) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(6)}`;
}

function fmtTokens(n) {
  if (n === null || n === undefined) return '—';
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function Tag({ children, tone = 'ok' }) {
  const palette = {
    ok:   { bg: 'var(--ok-soft, #ecfdf5)',   color: 'var(--ok, #059669)',   border: 'rgba(16,185,129,.35)' },
    warn: { bg: 'var(--warn-soft, #fffbeb)', color: 'var(--warn, #b45309)', border: 'rgba(245,158,11,.35)' },
    muted:{ bg: 'var(--bg-subtle, #f3f4f6)', color: 'var(--text-muted, #6b7280)', border: 'var(--border, #e5e7eb)' },
    gold: { bg: '#fdf6e3',                    color: '#92702a',              border: 'rgba(180,140,40,.35)' },
  }[tone];
  return (
    <span style={{
      fontSize: 9, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase',
      padding: '2px 7px', borderRadius: 999,
      background: palette.bg, color: palette.color, border: `1px solid ${palette.border}`,
      whiteSpace: 'nowrap',
    }}>{children}</span>
  );
}

function Card({ label, value, tag, sub }) {
  return (
    <div style={{
      background: 'var(--bg-elevated, #fff)', border: '1px solid var(--border, #e5e7eb)',
      borderRadius: 12, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6,
      minWidth: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted, #6b7280)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</span>
        {tag}
      </div>
      <div style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 20, fontWeight: 700, color: 'var(--text, #0f172a)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 11, color: 'var(--text-faint, #9ca3af)' }}>{sub}</div>}
    </div>
  );
}

function NotConnectedCard({ label }) {
  return (
    <div style={{
      background: 'var(--bg-subtle, #f9fafb)', border: '1px dashed var(--border, #e5e7eb)',
      borderRadius: 12, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <span style={{ fontSize: 11, color: 'var(--text-muted, #6b7280)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{label}</span>
      <div style={{ fontSize: 15, color: 'var(--text-faint, #9ca3af)', fontStyle: 'italic' }}>Not Connected</div>
    </div>
  );
}

function Bar({ pct, color }) {
  return (
    <div style={{ flex: 1, height: 16, background: 'var(--bg-subtle, #f3f4f6)', borderRadius: 4, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${Math.max(pct, 1)}%`, background: color, transition: 'width .3s' }} />
    </div>
  );
}

function CostByModelChart({ data }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => d.actual_cost_usd), 0.000001);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
      {data.map(d => (
        <div key={d.model} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ width: 210, fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.model}>{d.model}</span>
          <Bar pct={(d.actual_cost_usd / max) * 100} color="linear-gradient(90deg,#065f46,#10b981)" />
          <span style={{ minWidth: 90, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtCostPrecise(d.actual_cost_usd)}</span>
        </div>
      ))}
    </div>
  );
}

function TokensByModelChart({ data }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => d.total_tokens), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
      {data.map(d => (
        <div key={d.model} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ width: 210, fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.model}>{d.model}</span>
          <Bar pct={(d.total_tokens / max) * 100} color="linear-gradient(90deg,#1e3a5f,#3b82f6)" />
          <span style={{ minWidth: 70, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtTokens(d.total_tokens)}</span>
        </div>
      ))}
    </div>
  );
}

function RequestsByDayChart({ data }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => d.requests), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: 8 }}>
      {data.slice(0, 14).map(d => (
        <div key={d.date} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ width: 84, color: 'var(--text-muted, #6b7280)', fontFamily: 'var(--font-mono, monospace)' }}>{d.date}</span>
          <Bar pct={(d.requests / max) * 100} color="linear-gradient(90deg,#4f46e5,#818cf8)" />
          <span style={{ minWidth: 60, textAlign: 'right' }}>{d.requests} req</span>
        </div>
      ))}
    </div>
  );
}

function LatencyByModelChart({ data }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => d.average_latency_ms), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
      {data.map(d => (
        <div key={d.model} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ width: 210, fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.model}>{d.model}</span>
          <Bar pct={(d.average_latency_ms / max) * 100} color="linear-gradient(90deg,#92702a,#d4af37)" />
          <span style={{ minWidth: 70, textAlign: 'right' }}>{Math.round(d.average_latency_ms)}ms</span>
        </div>
      ))}
    </div>
  );
}

function UsageByGroupChart({ data, keyName }) {
  if (!data || data.length === 0) return <EmptyChart />;
  const max = Math.max(...data.map(d => d.actual_cost_usd), 0.000001);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8 }}>
      {data.map(d => (
        <div key={d[keyName]} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ width: 210, fontFamily: 'var(--font-mono, monospace)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d[keyName]}>{d[keyName]}</span>
          <Bar pct={(d.actual_cost_usd / max) * 100} color="linear-gradient(90deg,#0f2942,#1e40af)" />
          <span style={{ minWidth: 90, textAlign: 'right' }}>{fmtCostPrecise(d.actual_cost_usd)}</span>
        </div>
      ))}
    </div>
  );
}

function EmptyChart() {
  return (
    <div style={{
      height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: 6, color: 'var(--text-muted, #6b7280)',
      background: 'var(--bg-subtle, #f9fafb)', borderRadius: 8, border: '1px dashed var(--border, #e5e7eb)',
    }}>
      <div style={{ fontSize: 16 }}>⌬</div>
      <div style={{ fontSize: 12 }}>No ledger data yet.</div>
    </div>
  );
}

const CHIP_STYLE = {
  padding: '6px 10px', fontSize: 12, borderRadius: 8,
  border: '1px solid var(--border, #e5e7eb)', background: 'var(--bg-elevated, #fff)',
};

export default function OpenRouterCostSection() {
  const [summary, setSummary]     = useState(null);
  const [byModel, setByModel]     = useState(null);
  const [byDay, setByDay]         = useState(null);
  const [byAgent, setByAgent]     = useState(null);
  const [byPolicy, setByPolicy]   = useState(null);
  const [fallbacks, setFallbacks] = useState(null);
  const [ledger, setLedger]       = useState(null);
  const [loading, setLoading]     = useState(true);

  const [filterEnv, setFilterEnv]       = useState('');
  const [filterBU, setFilterBU]         = useState('');
  const [filterAgent, setFilterAgent]   = useState('');
  const [filterPolicy, setFilterPolicy] = useState('');
  const [filterModel, setFilterModel]   = useState('');
  const [filterFrom, setFilterFrom]     = useState('');
  const [filterTo, setFilterTo]         = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      const [s, bm, bd, ba, bp, fb, lg] = await Promise.all([
        Api.openrouterSummary(),
        Api.openrouterByModel(),
        Api.openrouterByDay(),
        Api.openrouterByAgent(),
        Api.openrouterByPolicy(),
        Api.openrouterFallbacks(),
        Api.openrouterLedger(200),
      ]);
      if (!alive) return;
      setSummary(s); setByModel(bm); setByDay(bd); setByAgent(ba);
      setByPolicy(bp); setFallbacks(fb); setLedger(lg);
      setLoading(false);
    })();
    return () => { alive = false; };
  }, []);

  const ledgerRows = ledger?.rows || [];

  // Distinct filter option sets — supports future values, not hardcoded to J.1 test data
  const options = useMemo(() => {
    const envs = new Set(), bus = new Set(), agents = new Set(), policies = new Set(), models = new Set();
    for (const r of ledgerRows) {
      if (r.environment) envs.add(r.environment);
      if (r.business_unit) bus.add(r.business_unit);
      if (r.agent_id) agents.add(r.agent_id);
      if (r.policy_id) policies.add(r.policy_id);
      if (r.actual_model) models.add(r.actual_model);
    }
    return {
      envs: [...envs].sort(), bus: [...bus].sort(), agents: [...agents].sort(),
      policies: [...policies].sort(), models: [...models].sort(),
    };
  }, [ledgerRows]);

  const filteredRows = useMemo(() => {
    return ledgerRows.filter(r => {
      if (filterEnv && r.environment !== filterEnv) return false;
      if (filterBU && r.business_unit !== filterBU) return false;
      if (filterAgent && r.agent_id !== filterAgent) return false;
      if (filterPolicy && r.policy_id !== filterPolicy) return false;
      if (filterModel && r.actual_model !== filterModel) return false;
      if (filterFrom && r.timestamp < filterFrom) return false;
      if (filterTo && r.timestamp > filterTo + 'T23:59:59Z') return false;
      return true;
    });
  }, [ledgerRows, filterEnv, filterBU, filterAgent, filterPolicy, filterModel, filterFrom, filterTo]);

  if (loading) {
    return <div style={{ padding: 20, color: 'var(--text-muted, #6b7280)' }}>Loading OpenRouter cost intelligence…</div>;
  }

  const notAvailable = !summary?.available;
  const m = summary?.metrics || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* ── Section header ── */}
      <div>
        <h3 style={{
          margin: '0 0 4px 0', fontFamily: 'var(--font-display, serif)', fontSize: 18,
          color: '#0b2540', display: 'flex', alignItems: 'center', gap: 10,
        }}>
          OpenRouter — Actual Cost
          <Tag tone="gold">Development Ledger</Tag>
        </h3>
        <div style={{ fontSize: 12, color: 'var(--text-muted, #6b7280)' }}>
          Read-only preview from the append-only OpenRouter usage ledger. Figures are real
          amounts recorded from OpenRouter's own API responses — never estimated.
        </div>
      </div>

      {notAvailable && (
        <div style={{
          padding: 16, borderRadius: 10, background: '#fef2f2', border: '1px solid rgba(220,38,38,.25)',
          color: '#991b1b', fontSize: 13,
        }}>
          OpenRouter ledger unavailable. The adapter failed safe — no cost data can be shown.
        </div>
      )}

      {/* ── Top cards ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12,
      }}>
        <Card label="OpenRouter Cost Today"     value={fmtCostPrecise(m.actual_openrouter_cost_today?.value)} tag={<Tag>Actual OpenRouter Cost</Tag>} />
        <Card label="OpenRouter Cost This Month" value={fmtCostPrecise(m.actual_openrouter_cost_month?.value)} tag={<Tag>Actual OpenRouter Cost</Tag>} />
        <Card label="Requests"                  value={m.request_count?.value ?? '—'} tag={<Tag tone="muted">Actual</Tag>} />
        <Card label="Total Tokens"              value={fmtTokens(m.total_tokens?.value)} tag={<Tag tone="muted">Actual</Tag>} />
        <Card label="Average Latency"           value={m.average_latency_ms?.value != null ? `${Math.round(m.average_latency_ms.value)}ms` : '—'} tag={<Tag tone="warn">Derived</Tag>} />
        <Card label="Failed Calls"              value={m.failed_calls?.value ?? '—'} tag={<Tag tone="muted">Actual</Tag>} />
        <Card label="Fallback Events"           value={m.fallback_events?.value ?? '—'} tag={<Tag tone="muted">Actual</Tag>} />
        <Card label="Unattributed Usage"        value={m.unattributed_calls?.value ?? '—'} tag={<Tag tone="muted">Actual</Tag>} />
      </div>

      {/* ── Provider separation ── */}
      <div style={{
        display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12,
      }}>
        <NotConnectedCard label="Higgsfield Cost" />
        <NotConnectedCard label="Video Provider Cost" />
        <NotConnectedCard label="Direct Provider Billing" />
      </div>

      {/* ── Filters ── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted, #6b7280)', textTransform: 'uppercase', letterSpacing: '.04em' }}>Filters</span>
        <select style={CHIP_STYLE} value={filterEnv} onChange={e => setFilterEnv(e.target.value)}>
          <option value="">Environment: All</option>
          {options.envs.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select style={CHIP_STYLE} value={filterBU} onChange={e => setFilterBU(e.target.value)}>
          <option value="">Business Unit: All</option>
          {options.bus.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select style={CHIP_STYLE} value={filterAgent} onChange={e => setFilterAgent(e.target.value)}>
          <option value="">Agent: All</option>
          {options.agents.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select style={CHIP_STYLE} value={filterPolicy} onChange={e => setFilterPolicy(e.target.value)}>
          <option value="">Policy: All</option>
          {options.policies.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <select style={CHIP_STYLE} value={filterModel} onChange={e => setFilterModel(e.target.value)}>
          <option value="">Model: All</option>
          {options.models.map(v => <option key={v} value={v}>{v}</option>)}
        </select>
        <input type="date" style={CHIP_STYLE} value={filterFrom} onChange={e => setFilterFrom(e.target.value)} />
        <span style={{ color: 'var(--text-faint, #9ca3af)' }}>→</span>
        <input type="date" style={CHIP_STYLE} value={filterTo} onChange={e => setFilterTo(e.target.value)} />
        {(filterEnv || filterBU || filterAgent || filterPolicy || filterModel || filterFrom || filterTo) && (
          <button
            type="button"
            style={{ ...CHIP_STYLE, cursor: 'pointer' }}
            onClick={() => { setFilterEnv(''); setFilterBU(''); setFilterAgent(''); setFilterPolicy(''); setFilterModel(''); setFilterFrom(''); setFilterTo(''); }}
          >
            Clear filters
          </button>
        )}
      </div>

      {/* ── Charts ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Actual Cost by Model</h4>
          <CostByModelChart data={byModel?.by_model} />
        </section>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Tokens by Model</h4>
          <TokensByModelChart data={byModel?.by_model} />
        </section>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Requests by Day</h4>
          <RequestsByDayChart data={byDay?.by_day} />
        </section>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Latency by Model</h4>
          <LatencyByModelChart data={byModel?.by_model} />
        </section>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Usage by Agent</h4>
          <UsageByGroupChart data={byAgent?.by_agent} keyName="agent_id" />
        </section>
        <section className="card">
          <h4 style={{ margin: '0 0 10px 0', fontSize: 14 }}>Usage by Policy</h4>
          <UsageByGroupChart data={byPolicy?.by_policy} keyName="policy_id" />
        </section>
      </div>

      {/* ── Ledger table ── */}
      <section className="card" style={{ padding: 0 }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border, #e5e7eb)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h4 style={{ margin: 0, fontSize: 14 }}>OpenRouter Usage Ledger</h4>
          <span style={{ fontSize: 11, color: 'var(--text-muted, #6b7280)' }}>{filteredRows.length} of {ledgerRows.length} rows</span>
        </div>
        <div style={{ overflowX: 'auto', maxHeight: 420, overflowY: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-subtle, #f9fafb)', zIndex: 1 }}>
              <tr>
                {['Timestamp','Environment','Business Unit','Agent','Task Type','Policy','Requested Model','Actual Model','Provider','Input','Output','Reasoning','Total','Actual Cost','Latency','Status'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '8px 10px', whiteSpace: 'nowrap', color: 'var(--text-muted, #6b7280)', fontWeight: 600, fontSize: 10, textTransform: 'uppercase', letterSpacing: '.03em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredRows.length === 0 && (
                <tr><td colSpan={16} style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted, #6b7280)' }}>No ledger rows match the current filters.</td></tr>
              )}
              {filteredRows.map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid var(--border, #e5e7eb)' }}>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono, monospace)' }}>{r.timestamp}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.environment}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.business_unit}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.agent_id}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.task_type}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.policy_id}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono, monospace)' }}>{r.requested_model}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap', fontFamily: 'var(--font-mono, monospace)' }}>{r.actual_model}</td>
                  <td style={{ padding: '6px 10px', whiteSpace: 'nowrap' }}>{r.provider}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>{r.input_tokens}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>{r.output_tokens}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>{r.reasoning_tokens}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>{r.total_tokens}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right', fontFamily: 'var(--font-mono, monospace)', color: '#059669', fontWeight: 600 }}>{fmtCostPrecise(r.actual_cost_usd)}</td>
                  <td style={{ padding: '6px 10px', textAlign: 'right' }}>{r.latency_ms}ms</td>
                  <td style={{ padding: '6px 10px' }}>
                    <Tag tone={r.status === 'success' ? 'ok' : r.status === 'error' ? 'warn' : 'muted'}>{r.status}</Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
