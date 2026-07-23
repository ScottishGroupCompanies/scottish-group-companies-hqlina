import { useMemo, useState } from 'react';
import ModelBadge from '../components/ModelBadge.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ModelsExecutiveView from '../components/ModelsExecutiveView.jsx';
import { fmtNumber } from '../lib/format.js';

/**
 * Models & Usage — Phase J.4 executive upgrade.
 *
 * The primary content is now the executive dashboard
 * (<ModelsExecutiveView />), which provides:
 *   • Top summary cards (9 KPIs incl. "Direct Provider — Unavailable")
 *   • Filters (Company / Team / Agent / Policy / Date range)
 *   • Section A: OpenRouter Intelligence  (actual cost)
 *   • Section B: Legacy / Direct Provider (cost Unavailable)
 *   • Section C: Combined HQ Usage         (roll-up, never conflates cost)
 *   • Modern responsive charts + full ledger table with tier/fallback columns
 *
 * The previous Hermes agent-log telemetry (from `usage`) is preserved as a
 * collapsible secondary section for continuity — no data is lost.
 */
export default function ModelsView({ aiTasks, automation, tasks, agents, usage }) {
  const [showHermesLegacy, setShowHermesLegacy] = useState(false);

  const modelsFromCron = useMemo(() => {
    const crons = automation?.crons || [];
    const seen = new Map();
    for (const j of crons) {
      if (j.model && j.provider) {
        const key = `${j.provider}/${j.model}`;
        if (!seen.has(key)) {
          seen.set(key, { provider: j.provider, model: j.model, cron_count: 0, jobs: [] });
        }
        const e = seen.get(key);
        e.cron_count += 1;
        e.jobs.push(j.id);
      }
    }
    return [...seen.values()];
  }, [automation]);

  const totalTasks = tasks?.length || 0;
  const completedTasks = (tasks || []).filter(t => t.status === 'COMPLETED').length;
  const failedTasks = (tasks || []).filter(t => t.status === 'FAILED').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      {/* ═══ PRIMARY: J.4 Executive Dashboard ═══ */}
      <ModelsExecutiveView />

      {/* ═══ Secondary: Hermes agent-log telemetry (preserved from J.2) ═══ */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px', background: 'var(--bg-subtle)',
        border: '1px solid var(--border)', borderRadius: 10,
      }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>
            Hermes Model Telemetry <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: 11 }}>· from agent.log</span>
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
            Legacy in-agent call log · complements OpenRouter ledger above · pre-J.2 provider view
          </div>
        </div>
        <button type="button" onClick={() => setShowHermesLegacy(v => !v)} style={{
          padding: '6px 12px', fontSize: 12, borderRadius: 8,
          border: '1px solid var(--border)', background: 'var(--bg-elevated)',
          cursor: 'pointer', color: 'var(--text)',
        }}>
          {showHermesLegacy ? 'Hide' : 'Show'}
        </button>
      </div>

      {showHermesLegacy && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
          {aiTasks?.model && (
            <section className="card" style={{ background: 'var(--accent-soft)', borderColor: 'rgba(79,70,229,.2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 13, color: 'var(--accent)', fontWeight: 600 }}>Currently active model</span>
                <ModelBadge provider={aiTasks.model.provider} model={aiTasks.model.model} size="lg" />
                <span style={{ marginLeft: 'auto', color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>
                  Detected at {new Date(aiTasks.generated_at).toLocaleString()}
                </span>
              </div>
            </section>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)' }}>
            <section className="card">
              <h4 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 14 }}>
                API calls by day (agent.log)
              </h4>
              {usage?.by_day?.length > 0 ? (
                <CallsByDay data={usage.by_day} />
              ) : <ChartUnavailable />}
            </section>
            <section className="card">
              <h4 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 14 }}>
                Tokens by model (agent.log)
              </h4>
              {usage?.by_model?.length > 0 ? (
                <TokensByModel data={usage.by_model} />
              ) : <ChartUnavailable />}
            </section>
          </div>

          <section className="card" style={{ padding: 0 }}>
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)' }}>
              <h4 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 14 }}>
                Configured models (from cron jobs)
              </h4>
            </div>
            {modelsFromCron.length === 0 ? (
              <div style={{ padding: 'var(--sp-5)' }}>
                <EmptyState title="No models detected in cron jobs" sub="Models appear here once declared in jobs.json or detected in logs." />
              </div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'var(--bg-subtle)' }}>
                    <Th>Provider / model</Th><Th>Cron jobs</Th><Th>Tasks total</Th><Th>Tasks failed</Th>
                  </tr>
                </thead>
                <tbody>
                  {modelsFromCron.map((m, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                      <Td><ModelBadge provider={m.provider} model={m.model} /></Td>
                      <Td>{m.cron_count}</Td>
                      <Td>{fmtNumber(totalTasks)}</Td>
                      <Td>{fmtNumber(failedTasks)}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function ChartUnavailable() {
  return (
    <div style={{
      height: 140, display: 'flex', alignItems: 'center', justifyContent: 'center',
      color: 'var(--text-muted)', fontSize: 12, fontStyle: 'italic',
      background: 'var(--bg-subtle)', borderRadius: 8, border: '1px dashed var(--border)',
    }}>
      Data unavailable — agent.log not populated or unreadable
    </div>
  );
}

function fmtTokens(n) {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(2) + 'M';
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'k';
  return String(n);
}

function CallsByDay({ data }) {
  const max = Math.max(...data.map(d => d.calls), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {data.slice(0, 10).map(d => (
        <div key={d.date} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11 }}>
          <span style={{ width: 78, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{d.date}</span>
          <div style={{ flex: 1, height: 14, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(d.calls / max) * 100}%`, background: 'linear-gradient(90deg, var(--accent) 0%, #818cf8 100%)' }} />
          </div>
          <span style={{ minWidth: 60, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{d.calls}</span>
        </div>
      ))}
    </div>
  );
}

function TokensByModel({ data }) {
  const totalIn = data.reduce((s, m) => s + (m.in || 0), 0) || 1;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {data.map(m => (
        <div key={m.key} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11 }}>
          <span style={{ width: 200, fontFamily: 'var(--font-mono)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={m.key}>{m.key}</span>
          <div style={{ flex: 1, height: 14, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${((m.in || 0) / totalIn) * 100}%`, background: 'linear-gradient(90deg, #10b981 0%, #34d399 100%)' }} />
          </div>
          <span style={{ minWidth: 70, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{fmtTokens(m.in || 0)}</span>
        </div>
      ))}
    </div>
  );
}

function Th({ children }) {
  return <th style={{ textAlign: 'left', padding: '10px 14px', fontSize: 'var(--fs-xs)', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '.04em' }}>{children}</th>;
}
function Td({ children }) {
  return <td style={{ padding: '10px 14px', fontSize: 'var(--fs-sm)', color: 'var(--text)' }}>{children}</td>;
}
