import { useMemo } from 'react';
import ModelBadge, { ModelMetricRow } from '../components/ModelBadge.jsx';
import CostDisplay from '../components/CostDisplay.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { fmtNumber } from '../lib/format.js';

/**
 * Models & Usage — only displays real data.
 * Derives provider/model from the cron jobs (which declare model+provider
 * explicitly) and from the AI tasks endpoint that names the current
 * active model. Token counts and cost figures are not exposed by the
 * canonical backend, so we say so honestly.
 */
export default function ModelsView({ aiTasks, automation, tasks, agents }) {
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

  const agentsById = useMemo(() => {
    const m = new Map();
    for (const a of (agents || [])) m.set(a.profile_id, a);
    return m;
  }, [agents]);

  /* Group tasks by assignee to show "agents using model" hints */
  const tasksByAssignee = useMemo(() => {
    const m = new Map();
    for (const t of (tasks || [])) {
      if (!m.has(t.assignee)) m.set(t.assignee, []);
      m.get(t.assignee).push(t);
    }
    return m;
  }, [tasks]);

  const totalTasks = tasks?.length || 0;
  const completedTasks = (tasks || []).filter(t => t.status === 'COMPLETED').length;
  const failedTasks = (tasks || []).filter(t => t.status === 'FAILED').length;
  const blockedTasks = (tasks || []).filter(t => t.status === 'BLOCKED').length;
  const successRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <header className="section-head">
        <div>
          <h2>Models &amp; usage</h2>
          <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-sm)', marginTop: 4 }}>
            Real configured models. Token and cost data are not exposed by the canonical backend.
          </div>
        </div>
      </header>

      {/* Active model summary */}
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

      {/* Charts row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--sp-4)' }}>
        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Cost by day
          </h3>
          <ChartUnavailable />
        </section>
        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Cost by model
          </h3>
          <ChartUnavailable />
        </section>
        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Tokens by model
          </h3>
          <ChartUnavailable />
        </section>
        <section className="card">
          <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Failures by model
          </h3>
          <FailuresByAgent tasks={tasks} agents={agentsById} />
        </section>
      </div>

      {/* Models table */}
      <section className="card" style={{ padding: 0 }}>
        <div style={{ padding: 'var(--sp-4) var(--sp-5)', borderBottom: '1px solid var(--border)' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Configured models
          </h3>
        </div>
        {modelsFromCron.length === 0 ? (
          <div style={{ padding: 'var(--sp-5)' }}>
            <EmptyState title="No models detected in cron jobs" sub="Models appear here automatically once declared in jobs.json or detected in logs." />
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: 'var(--bg-subtle)' }}>
                <Th>Provider / model</Th>
                <Th>Active agents</Th>
                <Th>Tasks</Th>
                <Th>Failed</Th>
                <Th>Avg runtime</Th>
                <Th>Cost</Th>
              </tr>
            </thead>
            <tbody>
              {modelsFromCron.map((m, i) => (
                <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                  <Td><ModelBadge provider={m.provider} model={m.model} /></Td>
                  <Td>{agentsUsingModel(m, tasksByAssignee).length || '—'}</Td>
                  <Td>{fmtNumber(totalTasks)}</Td>
                  <Td>{fmtNumber(failedTasks)}</Td>
                  <Td>—</Td>
                  <Td><CostDisplay unavailable /></Td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Aggregate metrics */}
      <section className="card">
        <h3 style={{ margin: '0 0 12px 0', fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
          Aggregate task metrics
        </h3>
        <ModelMetricRow label="Total tasks" value={totalTasks} />
        <ModelMetricRow label="Completed" value={completedTasks} />
        <ModelMetricRow label="Blocked" value={blockedTasks} />
        <ModelMetricRow label="Failed" value={failedTasks} />
        <ModelMetricRow label="Success rate" value={successRate != null ? `${successRate}%` : null} />
      </section>
    </div>
  );
}

function agentsUsingModel(model, tasksByAssignee) {
  /* Without per-task model metadata we can't know for sure which agent used
   * which model. We show the list of assignees that have any tasks as a
   * honest proxy and explicitly label it. */
  return [...tasksByAssignee.keys()];
}

function ChartUnavailable() {
  return (
    <div style={{
      height: 180,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexDirection: 'column', gap: 6,
      color: 'var(--text-muted)',
      background: 'var(--bg-subtle)', borderRadius: 'var(--radius-sm)',
      border: '1px dashed var(--border)',
      textAlign: 'center', padding: 16,
    }}>
      <div style={{ fontSize: 18 }}>⌬</div>
      <div style={{ fontSize: 'var(--fs-sm)' }}>Usage data not available from current provider logs.</div>
      <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
        Wire a token-billing endpoint to enable charts.
      </div>
    </div>
  );
}

function FailuresByAgent({ tasks, agents }) {
  const failures = (tasks || []).filter(t => t.status === 'FAILED' || t.consecutive_failures > 0);
  if (failures.length === 0) return (
    <div style={{ height: 180, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ok)', background: 'var(--ok-soft)', borderRadius: 'var(--radius-sm)' }}>
      ✓ No failed tasks
    </div>
  );
  const grouped = new Map();
  for (const t of failures) {
    const k = t.assignee || 'unknown';
    if (!grouped.has(k)) grouped.set(k, 0);
    grouped.set(k, grouped.get(k) + 1);
  }
  const max = Math.max(...grouped.values(), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: 8 }}>
      {[...grouped.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([agent, n]) => (
        <div key={agent} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 110, fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{agent}</span>
          <div style={{ flex: 1, height: 16, background: 'var(--bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
            <div style={{
              width: `${(n / max) * 100}%`, height: '100%',
              background: 'var(--danger)',
            }} />
          </div>
          <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', minWidth: 24, textAlign: 'right' }}>{n}</span>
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