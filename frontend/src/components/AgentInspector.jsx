import { useState } from 'react';
import AgentAvatar from './AgentAvatar.jsx';
import StatusBadge from './StatusBadge.jsx';
import CostDisplay from './CostDisplay.jsx';
import ModelBadge from './ModelBadge.jsx';
import { relTime } from '../lib/format.js';
import { performAgentAction } from '../lib/api.js';
import AssignTaskDialog from '../visual/AssignTaskDialog.jsx';
import ConfirmationDialog from './ConfirmationDialog.jsx';

/**
 * Right-side agent inspector drawer.
 * Wires to real FastAPI POST endpoints. Buttons show honest failure
 * messages from the backend (e.g. no active task for pause/retry).
 */
export default function AgentInspector({ agent, onClose, recentTasks = [], cronJobs = [], approvals = [], agents = [] }) {
  const [assignOpen, setAssignOpen] = useState(false);
  const [actionResult, setActionResult] = useState(null);   // {ok, action, reason?}
  const [confirm, setConfirm] = useState(null);              // {action, label, danger}

  if (!agent) return null;

  async function runAction(action, { danger = false, label } = {}) {
    if (danger) {
      setConfirm({ action, label, danger });
      return;
    }
    const r = await performAgentAction(agent.profile_id, action);
    setActionResult(r);
  }

  async function confirmed() {
    if (!confirm) return;
    const r = await performAgentAction(agent.profile_id, confirm.action);
    setActionResult(r);
    setConfirm(null);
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

        <Section title="Current">
          <Row label="Status" value={<StatusBadge status={agent.current_status} size="sm" />} />
          <Row label="Task" value={agent.current_task_title || '—'} />
          <Row label="Last activity" value={relTime(agent.last_activity)} />
          {agent.error_state && <Row label="Error state" value={<span style={{ color: 'var(--danger)' }}>{agent.error_state}</span>} />}
        </Section>

        <Section title="Performance">
          <Row label="Completed tasks" value={agent.completed_tasks ?? 0} />
        </Section>

        <Section title="Models">
          <Row label="Active model" value={
            agent.model ? <ModelBadge provider={agent.model_provider} model={agent.model} />
                         : <span style={{ color: 'var(--text-faint)' }}>Not detected in current logs</span>
          } />
        </Section>

        <Section title="Cost">
          <Row label="Current run cost" value="Unavailable" />
          <Row label="Ledger requests" value={agent.usage?.requests ?? 'Unavailable'} />
          <Row label="Attributed cost" value={agent.usage?.cost == null ? 'Unavailable' : `$${agent.usage.cost.toFixed(4)}`} />
          <Row label="Attributed tokens" value={agent.usage?.tokens == null ? 'Unavailable' : agent.usage.tokens.toLocaleString()} />
          <CostDisplay unavailable note="Provider cost is only shown when attributable in the ledger" />
        </Section>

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

      {/* Footer — real actions */}
      <div style={{
        borderTop: '1px solid var(--border)',
        padding: 'var(--sp-4) var(--sp-5)',
        background: 'var(--bg-subtle)',
      }}>
        {actionResult && !actionResult.ok && (
          <div style={{
            marginBottom: 8, padding: '8px 10px',
            background: 'var(--danger-soft)', color: 'var(--danger)',
            border: '1px solid rgba(239,68,68,.3)', borderRadius: 8,
            fontSize: 'var(--fs-xs)',
          }}>
            {actionResult.action ? `${actionResult.action} failed: ` : ''}{actionResult.reason}
          </div>
        )}
        {actionResult && actionResult.ok && (
          <div style={{
            marginBottom: 8, padding: '8px 10px',
            background: 'var(--ok-soft)', color: 'var(--ok)',
            border: '1px solid rgba(16,185,129,.3)', borderRadius: 8,
            fontSize: 'var(--fs-xs)',
          }}>
            ✓ {actionResult.action} queued — {actionResult.detail || 'recorded in kanban.db'}
          </div>
        )}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setAssignOpen(true)}
            style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)', fontWeight: 700 }}>
            + Assign Task
          </button>
          <button type="button" onClick={() => runAction('pause')}>Pause</button>
          <button type="button" onClick={() => runAction('resume')}>Resume</button>
          <button type="button" onClick={() => runAction('retry')}>Retry</button>
          <button type="button" onClick={() => runAction('send_to_approval', { label: 'Send to approval' })}>
            Send to approval
          </button>
          <button type="button" onClick={() => runAction('cancel', { danger: true, label: 'Cancel task' })}
            style={{ color: 'var(--danger)' }}>
            Cancel
          </button>
        </div>
      </div>

      {assignOpen && (
        <AssignTaskDialog
          initialAgent={agent.profile_id}
          agents={agents}
          onClose={() => setAssignOpen(false)}
          onCreated={(task) => {
            setAssignOpen(false);
            setActionResult({ ok: true, action: 'create_task', detail: `task ${task.task_id} created` });
          }}
        />
      )}

      <ConfirmationDialog
        open={!!confirm}
        title={confirm ? `${confirm.label}?` : ''}
        body={`This will issue a ${confirm?.action} command to the dispatcher for ${agent.display_name}.`}
        confirmLabel={confirm?.label || 'Confirm'}
        danger={!!confirm?.danger}
        onConfirm={confirmed}
        onCancel={() => setConfirm(null)}
      />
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