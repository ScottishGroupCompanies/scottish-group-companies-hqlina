import { useEffect, useMemo, useState } from 'react';
import { Api } from '../lib/api.js';
import { aggregateUsage, normalizeUsageRow, teamLabel, truthLabel } from '../lib/operations.js';

const cost = value => typeof value === 'number' ? `$${value.toFixed(4)}` : 'Unavailable';
const companyLabel = value => value === 'ssg-classes' ? 'Scottish Stained Glass' : value === 'pfw' ? 'PFW (compatibility)' : value || 'Unattributed';

function Pill({ children, tone = 'unavailable' }) {
  return <span className={`mx-pill mx-pill--${tone}`}>{children}</span>;
}

function ChartEmpty({ title = 'Waiting for data', detail = 'This visualization will populate from verified ledger records.' }) {
  return <div className="mx-chart-empty"><div className="mx-chart-scaffold"><i /><i /><i /><i /></div><strong>{title}</strong><span>{detail}</span></div>;
}

function BreakdownBars({ rows, value = 'cost', money = false }) {
  if (!rows.length) return <ChartEmpty />;
  const max = Math.max(...rows.map(row => Number(row[value] || 0)), 1);
  return <div className="mx-bars">{rows.slice(0, 10).map(row => <div className="mx-bar" key={row.key}>
    <div className="mx-bar-copy"><span>{row.label}</span><strong>{money ? cost(row[value]) : Number(row[value] || 0).toLocaleString()}</strong></div>
    <div className="mx-bar-track"><i style={{ width: `${Math.max(Number(row[value] || 0) / max * 100, 2)}%` }} /></div>
  </div>)}</div>;
}

function SpendArea({ rows }) {
  if (!rows.length) return <ChartEmpty title="Spend timeline unavailable" detail="Dated cost records are required before a trend can be drawn." />;
  const values = rows.map(row => Number(row.cost || 0));
  const max = Math.max(...values, 1);
  const points = values.map((value, index) => `${(index / Math.max(values.length - 1, 1)) * 100},${92 - (value / max) * 72}`).join(' ');
  const area = `0,96 ${points} 100,96`;
  return <div className="mx-area-wrap">
    <div className="mx-axis-labels"><span>{cost(max)}</span><span>$0</span></div>
    <svg className="mx-area" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Attributed spend over time">
      <defs><linearGradient id="mx-spend-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--mauve)" stopOpacity=".3"/><stop offset="1" stopColor="var(--mauve)" stopOpacity=".02"/></linearGradient></defs>
      <path d="M0 20H100 M0 44H100 M0 68H100 M0 92H100" className="mx-grid-lines" />
      <polygon points={area} fill="url(#mx-spend-fill)" />
      <polyline points={points} className="mx-area-line" />
    </svg>
    <div className="mx-date-labels"><span>{rows[0]?.label}</span><span>{rows.at(-1)?.label}</span></div>
  </div>;
}

function ProviderMix({ rows }) {
  if (!rows.length) return <ChartEmpty title="Provider mix unavailable" detail="Provider-attributed requests will create this distribution." />;
  const total = rows.reduce((sum, row) => sum + row.requests, 0);
  let cursor = 0;
  const colors = ['var(--mauve)', 'var(--rose)', 'var(--plum)', 'var(--navy)', '#b8a9bd'];
  const stops = rows.slice(0, 5).map((row, index) => {
    const start = cursor;
    cursor += total ? (row.requests / total) * 100 : 0;
    return `${colors[index]} ${start}% ${cursor}%`;
  }).join(', ');
  return <div className="mx-mix"><div className="mx-donut" style={{ background: `conic-gradient(${stops})` }}><div><strong>{total.toLocaleString()}</strong><span>requests</span></div></div><div className="mx-legend">{rows.slice(0, 5).map((row, index) => <div key={row.key}><i style={{ background: colors[index] }} /><span>{row.label}</span><strong>{row.requests}</strong></div>)}</div></div>;
}

function aggregate(rows, key) {
  return aggregateUsage(rows, key).map(row => ({ ...row, label: key === 'normalized_team_id' ? teamLabel(row.key) : key === 'normalized_company_id' ? companyLabel(row.key) : row.key }));
}

function ChartPanel({ eyebrow, title, children, wide = false }) {
  return <section className={`mx-panel${wide ? ' mx-panel--wide' : ''}`}><header><span>{eyebrow}</span><h3>{title}</h3></header>{children}</section>;
}

export default function ModelsExecutiveView() {
  const [rows, setRows] = useState([]);
  const [status, setStatus] = useState('loading');
  const [lastUpdated, setLastUpdated] = useState(null);
  const [filters, setFilters] = useState({ company: '', team: '', agent: '', model: '', provider: '', range: 'all', from: '', to: '' });
  const load = () => Api.openrouterLedger(500).then(data => { const source = data?.rows || data?.records || data?.ledger || []; setRows(source.map(normalizeUsageRow)); setStatus(data?.available === false ? 'unavailable' : source.length ? 'actual' : 'partial'); setLastUpdated(new Date()); }).catch(() => setStatus('unavailable'));
  useEffect(() => { load(); const timer = setInterval(load, 45000); return () => clearInterval(timer); }, []);
  const values = key => [...new Set(rows.map(row => row[key]).filter(Boolean))];
  const filtered = useMemo(() => rows.filter(row => { const time = row.timestamp ? new Date(row.timestamp).getTime() : NaN; const now = Date.now(); const day = 86400000; const inPreset = filters.range === 'all' || (Number.isFinite(time) && (filters.range === 'today' ? now - time <= day : filters.range === '7days' ? now - time <= 7 * day : filters.range === '30days' ? now - time <= 30 * day : filters.range === 'mtd' ? new Date(time).getMonth() === new Date(now).getMonth() && new Date(time).getFullYear() === new Date(now).getFullYear() : true)); const inCustom = filters.range !== 'custom' || ((!filters.from || row.timestamp?.slice(0, 10) >= filters.from) && (!filters.to || row.timestamp?.slice(0, 10) <= filters.to)); return (inPreset && inCustom) && (!filters.company || row.normalized_company_id === filters.company) && (!filters.team || row.normalized_team_id === filters.team) && (!filters.agent || row.agent_id === filters.agent) && (!filters.model || row.actual_model === filters.model || row.requested_model === filters.model) && (!filters.provider || row.provider === filters.provider); }), [rows, filters]);
  const companyRows = aggregate(filtered, 'normalized_company_id');
  const teamRows = aggregate(filtered, 'normalized_team_id');
  const modelRows = aggregate(filtered, 'actual_model');
  const providerRows = aggregate(filtered.map(row => ({ ...row, provider_key: row.provider || 'Unavailable' })), 'provider_key');
  const dateRows = aggregate(filtered.map(row => ({ ...row, date_key: row.timestamp?.slice(0, 10) || 'Unavailable' })), 'date_key');
  const workflowRows = aggregate(filtered.map(row => ({ ...row, workflow_key: row.task_type || row.policy_id || 'Unattributed' })), 'workflow_key');
  const openRouterRows = filtered.filter(row => !['nvidia-direct', 'direct_nvidia_legacy'].includes(String(row.provider || '').toLowerCase()));
  const actualRows = openRouterRows.filter(row => typeof row.actual_cost_usd === 'number');
  const unavailableCostRows = openRouterRows.length - actualRows.length;
  const actualTotal = actualRows.reduce((sum, row) => sum + row.actual_cost_usd, 0);
  const sourceTone = status === 'actual' ? 'actual' : status === 'partial' ? 'partial' : 'unavailable';

  return <div className="mx-page">
    <header className="mx-hero"><div><span className="mx-kicker">AI cost control · attribution intelligence</span><h2>Spend, with a clear line<br />back to <em>the work.</em></h2><p>OpenRouter and direct-provider usage remain separate. Unsupported attribution is labeled, never guessed.</p></div><div className="mx-source"><Pill tone={sourceTone}>{status.toUpperCase()}</Pill><span>Last updated<br /><strong>{lastUpdated ? lastUpdated.toLocaleTimeString() : 'Unavailable'}</strong></span><button type="button" onClick={load}>Refresh ledger</button></div></header>

    <section className="mx-filter-strip"><div><span>Refine the ledger</span><strong>Operational filters</strong></div>{[['company','Company',values('normalized_company_id')],['team','Team',values('normalized_team_id')],['agent','Agent',values('agent_id')],['model','Model',[...new Set(rows.flatMap(r => [r.actual_model, r.requested_model]).filter(Boolean))]],['provider','Provider',values('provider')]].map(([key,label,options]) => <select key={key} value={filters[key]} onChange={event => setFilters({ ...filters, [key]: event.target.value })}><option value="">{label}: All</option>{options.map(option => <option key={option} value={option}>{key === 'team' ? teamLabel(option) : key === 'company' ? companyLabel(option) : option}</option>)}</select>)}<select value={filters.range} onChange={event => setFilters({ ...filters, range: event.target.value })}><option value="all">All available</option><option value="today">Today</option><option value="7days">7 days</option><option value="30days">30 days</option><option value="mtd">Month to date</option><option value="custom">Custom</option></select>{filters.range === 'custom' && <><input aria-label="Date from" type="date" value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} /><input aria-label="Date to" type="date" value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} /></>}</section>

    <div className="mx-kpis"><article className="mx-kpi mx-kpi--featured"><span>OpenRouter actual cost</span><strong>{cost(actualRows.length ? actualTotal : null)}</strong><Pill tone={sourceTone}>{status.toUpperCase()}</Pill></article><article className="mx-kpi"><span>Requests</span><strong>{openRouterRows.length.toLocaleString()}</strong><small>{openRouterRows.length ? 'Verified ledger rows' : 'No records available'}</small></article><article className="mx-kpi"><span>Input / output tokens</span><strong>{openRouterRows.length ? openRouterRows.reduce((sum, row) => sum + (row.total_tokens || 0), 0).toLocaleString() : 'Unavailable'}</strong><small>{openRouterRows.length ? 'Observed usage' : 'Awaiting telemetry'}</small></article><article className="mx-kpi"><span>Provider cost gaps</span><strong>{openRouterRows.length ? unavailableCostRows ? `${unavailableCostRows} rows` : 'None observed' : 'Unavailable'}</strong><small>{unavailableCostRows ? 'Partial attribution' : openRouterRows.length ? 'Cost coverage complete' : 'Awaiting telemetry'}</small></article><article className="mx-kpi"><span>Higgsfield credits</span><strong>Unavailable</strong><small>No verified credit source</small></article></div>

    <div className="mx-chart-grid"><ChartPanel wide eyebrow="Spend rhythm" title="Attributed spend over time"><SpendArea rows={dateRows.filter(row => row.key !== 'Unavailable')} /></ChartPanel><ChartPanel eyebrow="Request distribution" title="Provider mix"><ProviderMix rows={providerRows} /></ChartPanel><ChartPanel eyebrow="Portfolio attribution" title="Cost by company"><BreakdownBars rows={companyRows} money /></ChartPanel><ChartPanel eyebrow="Operating structure" title="Cost by team"><BreakdownBars rows={teamRows} money /></ChartPanel><ChartPanel eyebrow="Model intelligence" title="Cost by model"><BreakdownBars rows={modelRows} money /></ChartPanel><ChartPanel eyebrow="Automation intelligence" title="Cost by workflow"><BreakdownBars rows={workflowRows} money /></ChartPanel></div>

    <section className="mx-ledger"><header><div><span>Source detail</span><h3>Attribution ledger</h3></div><Pill tone={sourceTone}>{status.toUpperCase()}</Pill></header><div className="mx-table-wrap"><table><thead><tr>{['Company','Team','Agent','Provider','Model','Tokens','Cost','Timestamp'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{filtered.slice(0, 100).map((row, index) => <tr key={index}>{[companyLabel(row.normalized_company_id || row.business_unit), teamLabel(row.normalized_team_id), row.agent_id || 'Unattributed', row.provider || 'Unavailable', row.actual_model || row.requested_model || 'Unavailable', row.total_tokens, row.actual_cost_usd, row.timestamp].map((value, cellIndex) => <td key={cellIndex}>{truthLabel(value)}</td>)}</tr>)}</tbody></table>{!filtered.length && <ChartEmpty title="No ledger records in this view" detail="Adjust the filters or wait for verified usage telemetry. No values are inferred." />}</div></section>
  </div>;
}

export { aggregateUsage, normalizeUsageRow };
