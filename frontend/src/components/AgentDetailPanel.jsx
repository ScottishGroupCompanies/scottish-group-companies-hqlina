/** V2 Agent Detail Panel */
import { AgentAvatar } from './AgentAvatar.jsx';

const STATUS_COLOR = {
  IDLE:'#3d4a5c',INBOX:'#94a3b8',WORKING:'#22c55e',PLANNING:'#818cf8',
  COLLABORATING:'#2dd4bf',QA_REVIEW:'#f59e0b',KAREL_APPROVAL:'#fb923c',
  READY:'#4ade80',COMPLETED:'#16a34a',ARCHIVED:'#374151',BLOCKED:'#f87171',FAILED:'#ef4444',
};

function rel(iso){
  if(!iso) return null;
  const d = Date.now()-new Date(iso).getTime();
  const m = Math.floor(d/60000);
  if(m<1) return 'just now';
  if(m<60) return `${m}m ago`;
  const h = Math.floor(m/60);
  if(h<24) return `${h}h ago`;
  return `${Math.floor(h/24)}d ago`;
}

function Row({label,value}){
  if(!value && value!==0) return null;
  return (<><div className="ap-lbl">{label}</div><div className="ap-val">{String(value)}</div></>);
}

export function AgentDetailPanel({ agent, onClose }){
  if(!agent) return (
    <div className="empty">
      <div className="empty-icon">👆</div>
      <div className="empty-title">Select an agent</div>
      <div className="empty-sub">Click any agent in the office to inspect their status.</div>
    </div>
  );
  const sc = STATUS_COLOR[agent.current_status] || '#4a5870';
  return (
    <div>
      <div className="ap-head" style={{borderLeft:`3px solid ${agent.color}`}}>
        <AgentAvatar profileId={agent.profile_id} color={agent.color} size={40}/>
        <div style={{flex:1}}>
          <div className="ap-name">{agent.display_name}</div>
          <div className="ap-role">{agent.role}</div>
          <div style={{marginTop:4}}>
            <span className={`badge bs-${agent.current_status}`}
              style={{color:sc,background:sc+'1a',border:`1px solid ${sc}44`}}>
              {agent.current_status}
            </span>
          </div>
        </div>
        <button onClick={onClose}
          style={{background:'none',border:'none',color:'var(--txt-muted)',cursor:'pointer',fontSize:'1rem'}}>✕</button>
      </div>
      <div className="ap-grid">
        <Row label="Profile" value={agent.profile_id}/>
        <Row label="Brand"   value={agent.brand}/>
        {agent.division && <Row label="Division" value={agent.division}/>}
        <Row label="Last active"     value={rel(agent.last_activity)}/>
        <Row label="Completed today" value={agent.completed_tasks ?? 0}/>
        {agent.waiting_for_approval && <Row label="Approval" value="⏳ Waiting for Karel"/>}
      </div>
      {agent.current_task_id && (
        <>
          <div className="section-lbl" style={{padding:'6px 12px 3px',margin:0}}>Active Task</div>
          <div style={{padding:'0 10px'}}>
            <div className="task-card">
              <div className="tc-title">
                {agent.current_task_title || agent.current_task_id}
              </div>
              <div className="tc-meta">
                <span className="badge" style={{background:'#1e293b',color:'#94a3b8',fontSize:'.58rem'}}>
                  #{agent.current_task_id.slice(-6)}
                </span>
                <span className={`badge bs-${agent.current_status}`}
                  style={{color:sc,background:sc+'1a',border:`1px solid ${sc}44`}}>
                  {agent.current_status}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
      {agent.error_state && (
        <div style={{margin:'4px 10px',background:'#2a0a0a',border:'1px solid #7c1a1a',borderRadius:5,padding:'7px 9px'}}>
          <div style={{fontSize:'.68rem',color:'#f87171',fontWeight:600}}>❌ Error</div>
          <div style={{fontSize:'.67rem',color:'#fca5a5',marginTop:2,lineHeight:1.4}}>{agent.error_state}</div>
        </div>
      )}
    </div>
  );
}

export function StatusBadge({ status }){
  const c = STATUS_COLOR[status] || '#4a5870';
  return (
    <span className="badge" style={{color:c,background:c+'1a',border:`1px solid ${c}44`}}>
      {status}
    </span>
  );
}
