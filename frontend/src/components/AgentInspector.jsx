import { useState } from 'react';
import AgentAvatar from './AgentAvatar.jsx';
import StatusBadge from './StatusBadge.jsx';
import CostDisplay from './CostDisplay.jsx';
import ModelBadge from './ModelBadge.jsx';
import { relTime, shortDate } from '../lib/format.js';
import { createTask, performAgentAction } from '../lib/api.js';

/**
 * Right-side agent inspector drawer.
 * Shows everything the brief asks for. All operational buttons are rendered
 * but disabled with a "Backend connection required" hint, because the
 * canonical FastAPI backend currently exposes only GET endpoints.
 */
export default function AgentInspector({ agent, onClose, recentTasks = [], cronJobs = [], approvals = [] }) {
  const [assignOpen, setAssignOpen] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  if (!agent) return null;

  const enabled = false; // No POST endpoints exist yet — honest default.

  async function handleAction(action) {
    const r = await performAgentAction(agent.profile_id, action);
    if (!r.ok) setSubmitError(r.reason || 'Action not available');
  }

  async function handleAssign(payload) {
    setSubmitError(null);
    const r = await createTask(payload);
    if (!r.ok) setSubmitError(r.reason);
    else setAssignOpen(false);
  }

  return (
    <aside className="inspector" style={{
      position: 'fixed', top: 'var(--topbar-h)', right: 0, bottom: 0,
      width: 'var(--inspector-w)',
      maxWidth: '95vw',
      background: 'var(--bg-elevated)',
      borderLeft: '1px solid var(--border)',
      boxShadow: 'var(--shadow-lg)',
      display: 'flex', flexDirection: 'column',
      zIndex: 50,
    }}>
      {/* Header */}
      <div style={{
        padding: 'var(--sp-4) var(--sp-5)',
        borderBottom: '1px solid var(--border)',
        display: 'flex', gap: 12, alignItems: 'flex-start',
      }}>
        <AgentAvatar agent={agent} size={56} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: 'var(--fs-lg)' }}>
            {agent.display_name}
          </div>
          <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>
            {agent.profile_id}
          </div>
          <div style={{ marginTop: 8 }}>
            <StatusBadge status={agent.current_status} />
          </div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close inspector"
          style={{ background: 'transparent', border: 'none', padding: 4, fontSize: 18, color: 'var(--text-muted)' }}>
          ✕
        </button>
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--sp-4) var(--sp-5)' }}>
        {/* Identity */}
        <Section title="Identity">
          <Row label="Role" value={agent.role} />
          <Row label="Company" value={agent.brand || '—'} />
          {agent.division && <Row label="Division" value={agent.division} />}
          <Row label="Brand color" value={
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: agent.color, border: '1px solid var(--border)' }} />
              <code style={{ fontFamily: 'var(--font-mono)' }}>{agent.color}</code>
            </span>
          } />
        </Section>

        {/* Current */}
        <Section title="Current">
          <Row label="Status" value={<StatusBadge status={agent.current_status} size="sm" />} />
          <Row label="Task" value={agent.current_task_title || '—'} />
          <Row label="Last activity" value={relTime(agent.last_activity)} />
          {agent.error_state && <Row label="Error state" value={<span style={{ color: 'var(--danger)' }}>{agent.error_state}</span>} />}
        </Section>

        {/* Performance */}
        <Section title="Performance">
          <Row label="Completed tasks" value={agent.completed_tasks ?? 0} />
        </Section>

        {/* Models */}
        <Section title="Models">
          <Row label="Active model" value={
            agent.model ? <ModelBadge provider={agent.model_provider} model={agent.model} />
                         : <span style={{ color: 'var(--text-faint)' }}>Not detected in current logs</span>
          } />
        </Section>

        {/* Cost */}
        <Section title="Cost">
          <CostDisplay unavailable note="No usage data from current provider logs" />
        </Section>

        {/* Related cron jobs */}
        {cronJobs.length > 0 && (
          <Section title={`Related automations · ${cronJobs.length}`}>
            {cronJobs.map(j => (
              <div key={j.id} style={{
                padding: '8px 10px', marginBottom: 6,
                background: 'var(--bg-subtle)', borderRadius: 8,
                border: '1px solid var(--border)',
              }}>
                <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 600 }}>{j.name}</div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  {j.schedule} · {j.id}
                </div>
              </div>
            ))}
          </Section>
        )}

        {/* Recent tasks */}
        {recentTasks.length > 0 && (
          <Section title={`Recent tasks · ${recentTasks.length}`}>
            {recentTasks.slice(0, 5).map(t => (
              <div key={t.task_id} style={{ padding: '6px 0', borderBottom: '1px dashed var(--border)' }}>
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text)', lineHeight: 1.3 }}>{t.title}</div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', marginTop: 2, display: 'flex', gap: 6 }}>
                  <span>{t.status}</span>
                  <span>·</span>
                  <span>{relTime(t.created_at)}</span>
                </div>
              </div>
            ))}
          </Section>
        )}

        {/* Approvals */}
        {approvals.length > 0 && (
          <Section title={`Awaiting approval · ${approvals.length}`}>
            {approvals.slice(0, 5).map(a => (
              <div key={a.task_id || a.id} style={{ padding: '6px 0' }}>
                <div style={{ fontSize: 'var(--fs-sm)' }}>{a.title || a.task_id}</div>
                <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{relTime(a.submitted_at || a.created_at)}</div>
              </div>
            ))}
          </Section>
        )}
      </div>

      {/* Footer — command area */}
      <div style={{
        borderTop: '1px solid var(--border)',
        padding: 'var(--sp-4) var(--sp-5)',
        background: 'var(--bg-subtle)',
      }}>
        {submitError && (
          <div style={{
            marginBottom: 8, padding: '8px 10px',
            background: 'var(--danger-soft)', color: 'var(--danger)',
            border: '1px solid rgba(239,68,68,.3)', borderRadius: 8,
            fontSize: 'var(--fs-xs)',
          }}>
            {submitError} — the backend has no POST endpoint for this action yet.
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" disabled={!enabled} onClick={() => setAssignOpen(true)} title={enabled ? '' : 'Backend connection required'}>
            Assign new task
          </button>
          <button type="button" disabled={!enabled} onClick={() => handleAction('pause')} title={enabled ? '' : 'Backend connection required'}>
            Pause
          </button>
          <button type="button" disabled={!enabled} onClick={() => handleAction('resume')} title={enabled ? '' : 'Backend connection required'}>
            Resume
          </button>
          <button type="button" disabled={!enabled} onClick={() => handleAction('request_status')} title={enabled ? '' : 'Backend connection required'}>
            Request status
          </button>
        </div>
        {!enabled && (
          <div style={{ marginTop: 8, fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
            Operational actions are disabled — backend connection required.
          </div>
        )}
      </div>

      {assignOpen && (
        <AssignTaskModal agent={agent} onClose={() => setAssignOpen(false)} onSubmit={handleAssign} />
      )}
    </aside>
  );
}

function Section({ title, children }) {
  return (
    <section style={{ marginBottom: 'var(--sp-5)' }}>
      <h3 className="label-eyebrow" style={{ margin: '0 0 8px 0' }}>{title}</h3>
      <div style={{
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: '10px 12px',
      }}>
        {children}
      </div>
    </section>
  );
}

function Row({ label, value }) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '6px 0', borderBottom: '1px dashed var(--border)',
      fontSize: 'var(--fs-sm)',
    }}>
      <span style={{ color: 'var(--text-muted)' }}>{label}</span>
      <span style={{ color: 'var(--text)', textAlign: 'right', maxWidth: '60%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {value ?? '—'}
      </span>
    </div>
  );
}

function AssignTaskModal({ agent, onClose, onSubmit }) {
  const [form, setForm] = useState({
    title: '', instructions: '', company: agent.brand || '',
    priority: 0, due_date: '', model: '', approval_level: 'none', files: '', output_destination: '',
  });
  const update = (k, v) => setForm(f => ({ ...f, [k]: v }));
  return (
    <div role="dialog" aria-modal="true" style={{
      position: 'fixed', inset: 0,
      background: 'rgba(15,23,42,.45)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      zIndex: 100,
    }}>
      <form onSubmit={(e) => { e.preventDefault(); onSubmit(form); }} style={{
        background: 'var(--bg-elevated)',
        borderRadius: 'var(--radius-lg)',
        width: 480, maxWidth: '95vw',
        boxShadow: 'var(--shadow-xl)',
        padding: 'var(--sp-5)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 'var(--fs-lg)' }}>
            Assign new task
          </h2>
          <button type="button" onClick={onClose} style={{ background: 'transparent', border: 'none', fontSize: 18 }}>✕</button>
        </div>
        <div style={{
          marginBottom: 12, padding: '8px 12px',
          background: 'var(--warn-soft)',
          border: '1px solid rgba(245,158,11,.3)',
          borderRadius: 8, fontSize: 'var(--fs-xs)', color: 'var(--warn)',
        }}>
          ⚠ Backend connection required — submission is disabled until a POST /api/tasks endpoint is added.
        </div>
        <div style={{ display: 'grid', gap: 10 }}>
          <Field label="Title"><input style={{ width: '100%' }} value={form.title} onChange={e => update('title', e.target.value)} required /></Field>
          <Field label="Instructions"><textarea style={{ width: '100%', minHeight: 80 }} value={form.instructions} onChange={e => update('instructions', e.target.value)} /></Field>
          <Field label="Company"><input style={{ width: '100%' }} value={form.company} onChange={e => update('company', e.target.value)} /></Field>
          <div style={{ display: 'flex', gap: 8 }}>
            <Field label="Priority" style={{ flex: 1 }}>
              <select style={{ width: '100%' }} value={form.priority} onChange={e => update('priority', Number(e.target.value))}>
                <option value={0}>P0 (low)</option>
                <option value={5}>P5</option>
                <option value={10}>P10 (high)</option>
              </select>
            </Field>
            <Field label="Due date" style={{ flex: 1 }}>
              <input type="date" style={{ width: '100%' }} value={form.due_date} onChange={e => update('due_date', e.target.value)} />
            </Field>
          </div>
          <Field label="Preferred model"><input style={{ width: '100%' }} value={form.model} onChange={e => update('model', e.target.value)} placeholder="e.g. nvidia/nemotron-3-super-120b" /></Field>
          <Field label="Approval level">
            <select style={{ width: '100%' }} value={form.approval_level} onChange={e => update('approval_level', e.target.value)}>
              <option value="none">None</option>
              <option value="brand_lead">Brand lead</option>
              <option value="director">Director</option>
              <option value="owner">Owner</option>
            </select>
          </Field>
          <Field label="Files / context"><input style={{ width: '100%' }} value={form.files} onChange={e => update('files', e.target.value)} /></Field>
          <Field label="Output destination"><input style={{ width: '100%' }} value={form.output_destination} onChange={e => update('output_destination', e.target.value)} /></Field>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" onClick={onClose}>Cancel</button>
          <button type="submit" disabled>Submit (backend required)</button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children, style }) {
  return (
    <label style={{ display: 'block', fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', ...style }}>
      <div style={{ marginBottom: 4, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      {children}
    </label>
  );
}