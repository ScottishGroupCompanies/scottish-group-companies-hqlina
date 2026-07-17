import StatusBadge from '../components/StatusBadge.jsx';
import { relTime } from '../lib/format.js';
import { statusInfo } from '../lib/status.js';

/**
 * AgentQuickInspect — lightweight popover shown when an agent is clicked
 * inside the Visual HQ. Different from the full AgentInspector (which
 * opens from the Agents page list). Quick inspect is for "at-a-glance"
 * info while staying in the workspace context.
 */
export default function AgentQuickInspect({ agent, position, onOpenFull, onAssign, onClose }) {
  if (!agent) return null;
  const info = statusInfo(agent.current_status);

  const style = {
    left: position?.x ?? 12,
    top: position?.y ?? 12,
  };

  return (
    <div className="fw-popover" style={style} role="dialog" aria-label={`Quick inspect ${agent.display_name}`}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <div style={{ minWidth: 0 }}>
          <h4>{agent.display_name}</h4>
          <div className="pid">{agent.profile_id}</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close quick inspect"
          style={{ background: 'transparent', border: 'none', fontSize: 16, color: 'var(--text-muted)', padding: 0 }}
        >✕</button>
      </div>
      <div style={{ marginTop: 10, display: 'flex', gap: 6, alignItems: 'center' }}>
        <StatusBadge status={agent.current_status} size="sm" />
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
          {agent.completed_tasks ?? 0} completed
        </span>
      </div>
      <div className="meta">
        <div><strong style={{ color: 'var(--text)' }}>{agent.role}</strong> · {agent.brand}</div>
        {agent.current_task_title && (
          <div style={{ marginTop: 6 }}>
            <span style={{ color: 'var(--text-faint)' }}>Now: </span>{agent.current_task_title}
          </div>
        )}
        {agent.last_activity && (
          <div style={{ marginTop: 4 }}>
            <span style={{ color: 'var(--text-faint)' }}>Last activity: </span>{relTime(agent.last_activity)}
          </div>
        )}
        {agent.error_state && (
          <div style={{ marginTop: 4, color: 'var(--danger)' }}>
            Error: {agent.error_state}
          </div>
        )}
      </div>
      <div className="actions">
        {onAssign && (
          <button
            type="button"
            onClick={() => onAssign(agent)}
            style={{ background: 'var(--accent)', color: '#fff', borderColor: 'var(--accent)' }}
          >
            + Assign task
          </button>
        )}
        <button
          type="button"
          onClick={() => onOpenFull?.(agent)}
          style={{ background: 'var(--bg-subtle)' }}
        >
          Open full inspector
        </button>
        <button type="button" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}