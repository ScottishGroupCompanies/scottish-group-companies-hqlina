import AgentAvatar from './AgentAvatar.jsx';
import StatusBadge from './StatusBadge.jsx';
import { relTime } from '../lib/format.js';

export default function AgentCard({ agent, onSelect, compact = false }) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(agent)}
      className="agent-card"
      style={{
        display: 'flex', alignItems: 'center', gap: 12,
        width: '100%',
        textAlign: 'left',
        background: 'var(--bg-elevated)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--radius)',
        padding: compact ? '10px 12px' : '14px 16px',
        cursor: 'pointer',
        transition: 'border-color .15s, box-shadow .15s, transform .05s',
      }}
    >
      <AgentAvatar agent={agent} size={compact ? 36 : 44} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
          fontSize: 'var(--fs-md)', fontWeight: 600,
          color: 'var(--text)',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.display_name}</span>
        </div>
        <div style={{
          fontSize: 'var(--fs-xs)', color: 'var(--text-muted)',
          marginTop: 2,
          display: 'flex', gap: 8, alignItems: 'center',
          whiteSpace: 'nowrap', overflow: 'hidden',
        }}>
          <span style={{ fontFamily: 'var(--font-mono)' }}>{agent.profile_id}</span>
          <span style={{ color: 'var(--text-faint)' }}>·</span>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{agent.role}</span>
        </div>
        {!compact && (
          <div style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <StatusBadge status={agent.current_status} size="sm" />
            {agent.last_activity && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-faint)' }}>
                {relTime(agent.last_activity)}
              </span>
            )}
            {typeof agent.completed_tasks === 'number' && agent.completed_tasks > 0 && (
              <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>
                · {agent.completed_tasks} completed
              </span>
            )}
          </div>
        )}
      </div>
    </button>
  );
}