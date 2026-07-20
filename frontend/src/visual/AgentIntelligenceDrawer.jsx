/**
 * AgentIntelligenceDrawer — right-side panel.
 * Opens when an operator or workflow stage is selected.
 * Reads real data from the backend snapshot. All actions wait for confirmation.
 */
import { useState } from 'react';

const API = 'http://127.0.0.1:8765';
const TOKEN = 'hq-local-1a6c3af0bb1e4b61';

function Row({ label, value, mono }) {
  if (!value && value !== 0) return null;
  return (
    <div style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'5px 0', borderBottom:'1px solid #0f1e35', fontSize:12 }}>
      <span style={{ color:'#475569', flexShrink:0 }}>{label}</span>
      <span style={{ color:'#cbd5e1', fontFamily: mono ? 'monospace' : 'inherit', fontSize: mono ? 11 : 12, textAlign:'right', wordBreak:'break-all' }}>
        {value}
      </span>
    </div>
  );
}

function ActionBtn({ label, onClick, variant='default' }) {
  const colors = {
    default:  { bg:'#1e3a5f', fg:'#93c5fd' },
    primary:  { bg:'#1d4ed8', fg:'#fff' },
    success:  { bg:'#166534', fg:'#86efac' },
    danger:   { bg:'#991b1b', fg:'#fca5a5' },
    amber:    { bg:'#92400e', fg:'#fde68a' },
  };
  const { bg, fg } = colors[variant] || colors.default;
  return (
    <button onClick={onClick} style={{
      padding:'7px 12px', borderRadius:7, fontSize:11, fontWeight:600, cursor:'pointer',
      background:bg, color:fg, border:'none', letterSpacing:'.03em',
    }}>{label}</button>
  );
}

export default function AgentIntelligenceDrawer({ target, onClose, onAssignTask }) {
  const [actionMsg, setActionMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  if (!target) return null;
  const isWorker = !!target.role_type; // pipeline worker vs primary agent

  async function callAction(url, method='POST') {
    setBusy(true); setActionMsg(null);
    try {
      const r = await fetch(url, { method, headers:{ Authorization:`Bearer ${TOKEN}` } });
      const d = await r.json().catch(()=>({}));
      setActionMsg(r.ok ? '✓ Done' : `✗ ${d.detail || r.status}`);
    } catch(e) { setActionMsg(`✗ ${e.message}`); }
    finally { setBusy(false); }
  }

  const statusColor = {
    working:'#3b82f6', waiting_approval:'#f59e0b', idle:'#475569',
    scheduled:'#6366f1', blocked:'#ef4444', failed:'#dc2626',
    WORKING:'#3b82f6', IDLE:'#475569', BLOCKED:'#ef4444', FAILED:'#dc2626', NEEDS_APPROVAL:'#f59e0b',
  }[target.status || target.current_status] || '#475569';

  return (
    <div style={{
      position:'absolute', right:0, top:0, bottom:0, width:340, zIndex:50,
      background:'rgba(5,11,24,.97)', borderLeft:'1px solid #1e3a5f',
      display:'flex', flexDirection:'column', backdropFilter:'blur(12px)',
    }}>
      {/* Header */}
      <div style={{ padding:'16px 18px', borderBottom:'1px solid #1e3a5f', display:'flex', gap:12, alignItems:'flex-start' }}>
        <div style={{
          width:44, height:44, borderRadius:'50%', flexShrink:0,
          border:`2px solid ${statusColor}`, display:'flex', alignItems:'center', justifyContent:'center',
          fontSize:16, fontWeight:700, color:statusColor, background:`${statusColor}18`,
        }}>
          {target.icon || target.display_name?.slice(0,2).toUpperCase()}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:14, fontWeight:700, color:'#f1f5f9', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
            {target.display_name || target.display_name}
          </div>
          <div style={{ fontSize:10, color:'#334155', fontFamily:'monospace', marginTop:2 }}>{target.id || target.profile_id}</div>
          <div style={{ marginTop:5, display:'inline-flex', alignItems:'center', gap:5, fontSize:10, fontWeight:700, letterSpacing:'.05em',
                        padding:'2px 8px', borderRadius:20, background:`${statusColor}22`, color:statusColor }}>
            <span style={{ width:5, height:5, borderRadius:'50%', background:statusColor }} />
            {(target.status || target.current_status || 'UNKNOWN').toUpperCase()}
          </div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#475569', fontSize:18, cursor:'pointer', padding:4 }}>✕</button>
      </div>

      {/* Body */}
      <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
        <div style={{ marginBottom:14 }}>
          <Row label="Type"         value={isWorker ? `${target.role_type} · pipeline worker` : 'primary profile'} />
          <Row label="Team"         value={target.team || target._team} />
          <Row label="Parent"       value={target.parent_agent_id} />
          <Row label="Station"      value={target.station} />
          <Row label="Model"        value={target.model || target.current_model} mono />
          <Row label="Responsibility" value={target.responsibility?.slice?.(0,120)} />
        </div>

        <div style={{ fontSize:10, letterSpacing:'.1em', textTransform:'uppercase', color:'#1e3a5f', marginBottom:8 }}>
          Activity
        </div>
        <div style={{ marginBottom:14 }}>
          <Row label="Current task"   value={target.current_stage || target.current_task_title} />
          <Row label="Current article" value={target.current_article} />
          <Row label="Workflow"       value={target.current_workflow_id} mono />
          <Row label="Last active"    value={target.last_active_at ? new Date(target.last_active_at).toLocaleString() : null} />
          <Row label="Last output"    value={target.last_output?.slice?.(0,60)} />
          <Row label="Next run"       value={target.next_scheduled_run ? new Date(target.next_scheduled_run).toLocaleString() : null} />
          <Row label="Cron status"    value={target.cron_status} />
        </div>

        {target.recent_error && (
          <div style={{ background:'#1a0a0a', border:'1px solid #7f1d1d', borderRadius:8, padding:'10px 12px', marginBottom:14, fontSize:11, color:'#fca5a5' }}>
            ⚠ {target.recent_error}
          </div>
        )}
        {target.status === 'blocked' && (
          <div style={{ background:'#1a0d00', border:'1px solid #92400e', borderRadius:8, padding:'10px 12px', marginBottom:14, fontSize:11, color:'#fde68a' }}>
            ⚠ Blocked — check dependency or connection status
          </div>
        )}

        {actionMsg && (
          <div style={{ background:'#0a1628', border:'1px solid #1e3a5f', borderRadius:8, padding:'8px 12px', marginBottom:14, fontSize:11,
                        color: actionMsg.startsWith('✓') ? '#86efac' : '#fca5a5' }}>
            {actionMsg}
          </div>
        )}
      </div>

      {/* Actions */}
      <div style={{ padding:'12px 18px', borderTop:'1px solid #1e3a5f', display:'flex', flexWrap:'wrap', gap:8 }}>
        <ActionBtn label="Assign Task" variant="primary" onClick={() => onAssignTask?.(target)} />
        {target.current_workflow_id && (
          <ActionBtn label="Open Workflow" onClick={() => window.open(`http://127.0.0.1:8765/api/ssg-blog-pipeline/workflows/${target.current_workflow_id}`,'_blank')} />
        )}
        {target.stage === 'Ready for manual publish' && (
          <ActionBtn label="Mark Published" variant="success"
            onClick={() => callAction(`${API}/api/ssg-blog-pipeline/workflows/${target.current_workflow_id}/mark-published`)} />
        )}
        {busy && <span style={{ fontSize:11, color:'#475569', alignSelf:'center' }}>…</span>}
      </div>
    </div>
  );
}
