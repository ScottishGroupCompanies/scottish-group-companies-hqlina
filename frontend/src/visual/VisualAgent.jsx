import AgentAvatar from '../components/AgentAvatar.jsx';
import AgentStatusHalo from './AgentStatusHalo.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

/**
 * VisualAgent — single agent card for the Grid + List views.
 */
export function VisualAgentGrid({ agent, onSelect, selected }) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(agent)}
      className="fw-grid-item"
      style={selected ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 2px var(--accent-soft)' } : undefined}
      aria-pressed={selected}
    >
      <AgentStatusHalo status={agent.current_status}>
        <AgentAvatar agent={agent} size={48} />
      </AgentStatusHalo>
      <div className="name">{agent.display_name}</div>
      <div className="role">{agent.profile_id}</div>
      <div style={{ marginTop: 6 }}>
        <StatusBadge status={agent.current_status} size="sm" />
      </div>
    </button>
  );
}

export function VisualAgentList({ agent, onSelect, selected }) {
  return (
    <button
      type="button"
      onClick={() => onSelect?.(agent)}
      className="fw-list-row"
      style={selected ? { borderColor: 'var(--accent)', background: 'var(--accent-soft)' } : undefined}
    >
      <AgentStatusHalo status={agent.current_status}>
        <AgentAvatar agent={agent} size={28} />
      </AgentStatusHalo>
      <div className="grow">
        <div className="name">{agent.display_name}</div>
        <div className="role">{agent.profile_id} · {agent.role}</div>
      </div>
      <StatusBadge status={agent.current_status} size="sm" />
      <span className="when">{agent.completed_tasks ?? 0} done</span>
    </button>
  );
}