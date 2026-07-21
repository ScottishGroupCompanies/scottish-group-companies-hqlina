/**
 * HQSimulatorView.jsx — SGC Headquarters Simulator
 *
 * Layout:
 *   Top HUD (stats + camera presets + controls)
 *   Center Canvas (full-screen isometric world)
 *   React overlays for agent name badges (HTML absolutely positioned over canvas)
 *   Right drawer: AgentInspector + AssignTask
 *
 * Phase 2: stand-in character sprites.
 * All movement driven by real backend states via useMissionData.
 */
import { useState, useCallback, useRef, useEffect, Suspense, lazy } from 'react';
import { useMissionData } from '../hooks/useMissionData.js';
import { charScreenPos } from './isoMath.js';
import { AGENT_HOME, WORKER_HOME } from './stationMap.js';
import { useSpriteLoader } from './SpriteLoader.js';

const SimCanvas = lazy(() => import('./SimCanvas.jsx'));

/* ── Camera presets ─────────────────────────────────────────────── */
// cam.x = W/2 - (gx-gy)*(TW*zoom/2)  W=1280
// cam.y = H/2 - (gx+gy)*(TH*zoom/2)  H=581
// TW=128, TH=64
const PRESETS = {
  //               gx=8,gy=4 center → shows whole grid
  full:       { x: 476,  y: 14,   zoom: 0.72, label: 'Full HQ',       key: '1' },
  //               center gx=3,gy=0.5 (research/writing top half)
  ssg:        { x: 420,  y: 220,  zoom: 1.22, label: 'SSG Classes',   key: '2' },
  //               center gx=2,gy=5 (pfw zone)
  pfw:        { x: 874,  y: 17,   zoom: 1.22, label: 'PFW Team',      key: '3' },
  //               center gx=11,gy=5 → x=640-(11-5)*99.2=44, y=290-(16)*49.6=-504
  approval:   { x: 44,   y: -504, zoom: 1.55, label: 'Approval Room', key: '4' },
  //               center gx=14,gy=1 → x=640-(13)*99.2=-649, y=290-(15)*49.6=-454
  publishing: { x: -649, y: -454, zoom: 1.55, label: 'Publishing',    key: '5' },
  //               center occupied working agents automatically
  active:     { x: 476,  y: 14,   zoom: 0.85, label: 'Active Agents', key: '6' },
  // ── Phase D.2A — vertical-slice isolation: 4 VS agents only ────────────────
  // Center: midpoint of Research(3,1)..QA(12,1) ≈ gx=7.5, gy=1
  // W=1280, H=581, TW=128, TH=64, zoom=1.35
  // x = W/2 - (gx-gy)*(TW*zoom/2) = 640 - (6.5)*86.4 ≈ 78
  // y = H/2 - (gx+gy)*(TH*zoom/2) = 290 - (8.5)*43.2 ≈ -77
  vs_slice:   { x: 78,   y: -77,  zoom: 1.35, label: 'Phase D Slice', key: '7', vsOnly: true },
};

/* ── Camera lerp hook ──────────────────────────────────────────── */
function useCameraLerp(target) {
  const [cam, setCamRaw] = useState({ x: 476, y: 14, zoom: 0.72 });
  const targetRef = useRef(cam);
  const rafRef    = useRef(null);

  const setCam = useCallback((updater) => {
    const next = typeof updater === 'function' ? updater(targetRef.current) : updater;
    targetRef.current = next;
  }, []);

  useEffect(() => {
    function tick() {
      setCamRaw(prev => {
        const t = targetRef.current;
        const EASE = 0.09;
        const nx = prev.x + (t.x - prev.x) * EASE;
        const ny = prev.y + (t.y - prev.y) * EASE;
        const nz = prev.zoom + (t.zoom - prev.zoom) * EASE;
        if (Math.abs(nx-prev.x)<0.2 && Math.abs(ny-prev.y)<0.2 && Math.abs(nz-prev.zoom)<0.001)
          return t; // snap
        return { x: nx, y: ny, zoom: nz };
      });
      rafRef.current = requestAnimationFrame(tick);
    }
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  return [cam, setCam];
}

/* ── Stat Pill ─────────────────────────────────────────────────── */
function Pill({ label, value, color }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:1, padding:'0 10px', borderRight:'1px solid #1e3a5f' }}>
      <span style={{ fontSize:18, fontWeight:800, color: value > 0 ? color : '#374151' }}>{value ?? '—'}</span>
      <span style={{ fontSize:8, letterSpacing:'.1em', textTransform:'uppercase', color:'#374151' }}>{label}</span>
    </div>
  );
}

/* ── Agent Inspector Drawer ─────────────────────────────────────── */
function AgentDrawer({ agent, onClose, onAssign }) {
  if (!agent) return null;
  const status = agent.status || agent.current_status || 'idle';
  const statusColor = {
    working:'#3b82f6', waiting_approval:'#f59e0b', idle:'#475569',
    scheduled:'#6366f1', blocked:'#ef4444', failed:'#dc2626',
    WORKING:'#3b82f6', IDLE:'#475569', BLOCKED:'#ef4444', FAILED:'#dc2626', NEEDS_APPROVAL:'#f59e0b',
  }[status] || '#475569';

  function Row({ label, value }) {
    if (!value && value !== 0) return null;
    return (
      <div style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'5px 0', borderBottom:'1px solid #0d1f3c', fontSize:12 }}>
        <span style={{ color:'#475569', flexShrink:0 }}>{label}</span>
        <span style={{ color:'#cbd5e1', textAlign:'right', maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{value}</span>
      </div>
    );
  }

  return (
    <div style={{
      position:'absolute', right:0, top:0, bottom:0, width:320, zIndex:30,
      background:'rgba(5,11,24,.97)', borderLeft:'1px solid #1e3a5f',
      display:'flex', flexDirection:'column', backdropFilter:'blur(16px)',
    }}>
      <div style={{ padding:'16px 18px', borderBottom:'1px solid #1e3a5f', display:'flex', gap:12, alignItems:'flex-start' }}>
        <div style={{
          width:42, height:42, borderRadius:'50%', flexShrink:0,
          border:`2px solid ${statusColor}`, background:`${statusColor}22`,
          display:'flex', alignItems:'center', justifyContent:'center',
          fontSize:15, fontWeight:800, color:statusColor,
        }}>
          {agent.initials || agent.display_name?.slice(0,2)?.toUpperCase() || '??'}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:14, fontWeight:700, color:'#f1f5f9' }}>{agent.display_name || agent.label}</div>
          <div style={{ fontSize:10, color:'#334155', fontFamily:'monospace', marginTop:1 }}>{agent.id || agent.profile_id}</div>
          <div style={{ marginTop:5, display:'inline-flex', alignItems:'center', gap:5, fontSize:10, fontWeight:700,
                        padding:'2px 8px', borderRadius:20, background:`${statusColor}22`, color:statusColor }}>
            <span style={{ width:5, height:5, borderRadius:'50%', background:statusColor }} />
            {status.toUpperCase().replace('_',' ')}
          </div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#475569', fontSize:18, cursor:'pointer', padding:4 }}>✕</button>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
        <Row label="Team"         value={agent._isWorker ? (agent._teamLabel || 'Pipeline Worker') : 'Primary Agent'} />
        <Row label="Role"         value={agent.role || agent.responsibility?.slice?.(0,80)} />
        <Row label="Station"      value={agent.station} />
        <Row label="Model"        value={agent.model || agent.current_model} />
        <Row label="Current task" value={agent.current_stage || agent.current_task_title} />
        <Row label="Article"      value={agent.current_article} />
        <Row label="Workflow"     value={agent.current_workflow_id} />
        <Row label="Last active"  value={agent.last_active_at ? new Date(agent.last_active_at).toLocaleString() : null} />
        <Row label="Last output"  value={agent.last_output?.slice?.(0,60)} />
        <Row label="Next run"     value={agent.next_scheduled_run ? new Date(agent.next_scheduled_run).toLocaleString() : null} />

        {agent.recent_error && (
          <div style={{ background:'#1a0a0a', border:'1px solid #7f1d1d', borderRadius:8, padding:'10px 12px', marginTop:12, fontSize:11, color:'#fca5a5' }}>
            ⚠ {agent.recent_error}
          </div>
        )}
        {(agent.status === 'blocked' || agent.status === 'BLOCKED') && (
          <div style={{ background:'#1a0d00', border:'1px solid #92400e', borderRadius:8, padding:'10px 12px', marginTop:12, fontSize:11, color:'#fde68a' }}>
            ⚠ Blocked — Pinterest OAuth pending or dependency not met
          </div>
        )}
      </div>

      <div style={{ padding:'12px 18px', borderTop:'1px solid #1e3a5f', display:'flex', flexWrap:'wrap', gap:8 }}>
        <button onClick={() => onAssign?.(agent)} style={{
          background:'#1d4ed8', border:'none', borderRadius:7,
          color:'#fff', fontSize:11, fontWeight:600, padding:'7px 14px', cursor:'pointer',
        }}>+ Assign Task</button>
        {agent.current_task_id && (
          <button style={{ background:'#1e3a5f', border:'none', borderRadius:7, color:'#93c5fd', fontSize:11, padding:'7px 12px', cursor:'pointer' }}>
            Open Task
          </button>
        )}
      </div>
    </div>
  );
}

/* ── Enriched Agent Inspector (Phase C) ─────────────────────────── */
function AgentDrawerEnriched({ agent, onClose, onAssign }) {
  if (!agent) return null;
  const sim    = agent._agentSim || agent;
  const status = sim._simState || agent.status || agent.current_status || 'idle';
  const statusColor = {
    working:'#3b82f6', presenting:'#f59e0b', walking:'#22c55e',
    success:'#fbbf24', returning:'#8b5cf6', blocked:'#ef4444',
    idle:'#475569', scheduled:'#6366f1', failed:'#dc2626',
    waiting_approval:'#f59e0b', WORKING:'#3b82f6', IDLE:'#475569',
    BLOCKED:'#ef4444', FAILED:'#dc2626', NEEDS_APPROVAL:'#f59e0b',
  }[status] || '#475569';

  function Row({ label, value }) {
    if (!value && value !== 0) return null;
    return (
      <div style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'5px 0', borderBottom:'1px solid #0d1f3c', fontSize:12 }}>
        <span style={{ color:'#475569', flexShrink:0 }}>{label}</span>
        <span style={{ color:'#cbd5e1', textAlign:'right', maxWidth:180, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{value}</span>
      </div>
    );
  }

  const gx = sim._gx ?? agent._gx; const gy = sim._gy ?? agent._gy;
  const tgx = sim._targetGx; const tgy = sim._targetGy;
  const posStr  = (gx != null && gy != null) ? `tile (${Math.round(gx*10)/10}, ${Math.round(gy*10)/10})` : null;
  const destStr = (tgx != null && tgy != null && (tgx !== sim._homeGx || tgy !== sim._homeGy))
    ? `(${tgx}, ${tgy}) — ${sim._stationKey || 'unknown'}` : null;
  const stateLabel = {
    idle:'Idle at home', walking:'Walking to station', working:'Working',
    presenting:'Presenting / Awaiting approval', success:'Task complete',
    returning:'Returning home', blocked:'Blocked → Troubleshoot',
  }[status] || status;

  return (
    <div style={{ position:'absolute', right:0, top:0, bottom:0, width:320, zIndex:30, background:'rgba(5,11,24,.97)', borderLeft:'1px solid #1e3a5f', display:'flex', flexDirection:'column', backdropFilter:'blur(16px)' }}>
      <div style={{ padding:'16px 18px', borderBottom:'1px solid #1e3a5f', display:'flex', gap:12, alignItems:'flex-start' }}>
        <div style={{ width:42, height:42, borderRadius:'50%', flexShrink:0, border:`2px solid ${statusColor}`, background:`${statusColor}22`, display:'flex', alignItems:'center', justifyContent:'center', fontSize:15, fontWeight:800, color:statusColor }}>
          {agent.initials || agent.display_name?.slice(0,2)?.toUpperCase() || '??'}
        </div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:14, fontWeight:700, color:'#f1f5f9' }}>{agent.display_name || agent.label}</div>
          <div style={{ fontSize:10, color:'#334155', fontFamily:'monospace', marginTop:1 }}>{agent.id || agent.profile_id}</div>
          <div style={{ marginTop:5, display:'inline-flex', alignItems:'center', gap:5, fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:20, background:`${statusColor}22`, color:statusColor }}>
            <span style={{ width:5, height:5, borderRadius:'50%', background:statusColor }} />
            {stateLabel}
          </div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#475569', fontSize:18, cursor:'pointer', padding:4 }}>✕</button>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
        <Row label="Sim state"    value={status} />
        <Row label="Position"     value={posStr} />
        <Row label="Destination"  value={destStr} />
        <Row label="Station"      value={sim._stationKey} />
        <Row label="Walking"      value={sim._walking ? `${sim._path?.length ?? 0} steps left` : null} />
        <Row label="Current task" value={sim.current_stage || agent.current_task_title} />
        <Row label="Task type"    value={agent.current_task_type} />
        <Row label="Article"      value={sim.current_article} />
        <Row label="Team"         value={agent._isWorker ? 'Pipeline Worker' : 'Primary Agent'} />
        <Row label="Model"        value={agent.model || agent.current_model} />
        <Row label="Workflow"     value={agent.current_workflow_id} />
        <Row label="Last active"  value={agent.last_active_at ? new Date(agent.last_active_at).toLocaleString() : null} />
        <Row label="Last output"  value={agent.last_output?.slice?.(0,60)} />

        {agent.recent_error && (
          <div style={{ background:'#1a0a0a', border:'1px solid #7f1d1d', borderRadius:8, padding:'10px 12px', marginTop:12, fontSize:11, color:'#fca5a5' }}>⚠ {agent.recent_error}</div>
        )}
        {(status === 'blocked' || agent.status === 'BLOCKED') && (
          <div style={{ background:'#1a0d00', border:'1px solid #92400e', borderRadius:8, padding:'10px 12px', marginTop:12, fontSize:11, color:'#fde68a' }}>⚠ Blocked — Pinterest OAuth pending or dependency not met</div>
        )}
      </div>

      <div style={{ padding:'12px 18px', borderTop:'1px solid #1e3a5f', display:'flex', flexWrap:'wrap', gap:8 }}>
        <button onClick={() => onAssign?.(agent)} style={{ background:'#1d4ed8', border:'none', borderRadius:7, color:'#fff', fontSize:11, fontWeight:600, padding:'7px 14px', cursor:'pointer' }}>+ Assign Task</button>
        {agent.current_task_id && (
          <button style={{ background:'#1e3a5f', border:'none', borderRadius:7, color:'#93c5fd', fontSize:11, padding:'7px 12px', cursor:'pointer' }}>Open Task</button>
        )}
      </div>
    </div>
  );
}


function DeliverableDrawer({ item, onClose }) {
  if (!item) return null;
  const published = item.status === 'published' || item.status === 'PUBLISHED';
  const Row = ({ label, value, link }) => {
    if (!value && value !== 0) return null;
    return (
      <div style={{ display:'flex', justifyContent:'space-between', gap:12, padding:'5px 0', borderBottom:'1px solid #0d1f3c', fontSize:12 }}>
        <span style={{ color:'#475569', flexShrink:0 }}>{label}</span>
        {link
          ? <a href={link} target="_blank" rel="noreferrer" style={{ color:'#3b82f6', textAlign:'right', maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', textDecoration:'none' }}>{value}</a>
          : <span style={{ color:'#cbd5e1', textAlign:'right', maxWidth:200, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{value}</span>
        }
      </div>
    );
  };
  return (
    <div style={{ position:'absolute', top:0, right:0, width:320, height:'100%', background:'rgba(5,11,24,.97)', borderLeft:'1px solid #1e3a5f', display:'flex', flexDirection:'column', zIndex:50 }}>
      <div style={{ padding:'16px 18px', borderBottom:'1px solid #1e3a5f', display:'flex', alignItems:'center', gap:12 }}>
        <div style={{ fontSize:22 }}>{item._icon || '📄'}</div>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:13, fontWeight:700, color:'#f1f5f9', overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{item.title || item.filename || 'Output'}</div>
          <div style={{ marginTop:4, display:'inline-flex', alignItems:'center', gap:5, fontSize:10, fontWeight:700, padding:'2px 8px', borderRadius:20, background: published ? 'rgba(16,185,129,0.18)' : 'rgba(202,160,64,0.18)', color: published ? '#10b981' : '#b08020' }}>
            <span style={{ width:5, height:5, borderRadius:'50%', background: published ? '#10b981' : '#b08020' }} />
            {published ? 'PUBLISHED' : 'DRAFT'}
          </div>
        </div>
        <button onClick={onClose} style={{ background:'none', border:'none', color:'#475569', fontSize:18, cursor:'pointer', padding:4 }}>✕</button>
      </div>
      <div style={{ flex:1, overflowY:'auto', padding:'14px 18px' }}>
        <Row label="Agent"         value={item.agent || item.responsible_agent} />
        <Row label="Type"          value={item.type} />
        <Row label="Workflow"      value={item.workflow} />
        <Row label="Completed"     value={item.completed_at ? new Date(item.completed_at).toLocaleString() : item.date} />
        <Row label="QA status"     value={item.qa_status || item.qa} />
        <Row label="File"          value={item.filename} />
      </div>
      <div style={{ padding:'12px 18px', borderTop:'1px solid #1e3a5f', display:'flex', flexWrap:'wrap', gap:8 }}>
        {item.output_url && (
          <a href={item.output_url} target="_blank" rel="noreferrer" style={{ background:'#1e3a5f', border:'none', borderRadius:7, color:'#93c5fd', fontSize:11, padding:'7px 14px', cursor:'pointer', textDecoration:'none', fontWeight:600 }}>Open Output ↗</a>
        )}
        {item.published_url && (
          <a href={item.published_url} target="_blank" rel="noreferrer" style={{ background:'#064e3b', border:'none', borderRadius:7, color:'#6ee7b7', fontSize:11, padding:'7px 14px', cursor:'pointer', textDecoration:'none', fontWeight:600 }}>View Published ↗</a>
        )}
        {item.report_url && (
          <a href={item.report_url} target="_blank" rel="noreferrer" style={{ background:'#1d4ed8', border:'none', borderRadius:7, color:'#fff', fontSize:11, padding:'7px 14px', cursor:'pointer', textDecoration:'none', fontWeight:600 }}>View Report ↗</a>
        )}
      </div>
    </div>
  );
}


function AgentBadges({ agents, cam, canvasRect, onSelect }) {
  const [hoverId, setHoverId] = useState(null);
  if (!canvasRect) return null;

  return (
    <div style={{ position:'absolute', inset:0, pointerEvents:'none', overflow:'hidden' }}>
      {agents.filter(a => {
        if (a._gy === undefined) return false;
        // Show badge: hovered, working, approval-waiting, blocked
        // At very high zoom show all primary agents
        const isActive = a.status === 'working' || a.status === 'waiting_approval' || a.status === 'blocked';
        const isHover  = a.id === hoverId;
        const highZoom = cam.zoom >= 1.5 && !a._isWorker;
        return isActive || isHover || highZoom;
      }).map(agent => {
        const { sx, sy } = charScreenPos(agent._gx ?? agent._homeGx, agent._gy ?? agent._homeGy, cam);
        const statusColor = {
          working:'#22c55e', waiting_approval:'#f59e0b', idle:'#334155',
          scheduled:'#6366f1', blocked:'#ef4444', failed:'#dc2626',
        }[agent.status] || '#334155';
        const charH = 130 * cam.zoom;
        if (sx < -60 || sx > canvasRect.width + 60 || sy < -60 || sy > canvasRect.height + 60) return null;
        const isActive = agent.status === 'working' || agent.status === 'waiting_approval';
        return (
          <div key={agent.id} style={{
            position:'absolute', left: sx - 48, top: sy - charH - 4,
            pointerEvents:'auto', cursor:'pointer',
            transform: `scale(${Math.min(1, cam.zoom * 0.9)})`,
            transformOrigin: 'bottom center',
          }}
            onClick={e => { e.stopPropagation(); onSelect?.(agent); }}
            onMouseEnter={() => setHoverId(agent.id)}
            onMouseLeave={() => setHoverId(null)}
          >
            <div style={{
              background: isActive ? 'rgba(5,11,24,.96)' : 'rgba(5,11,24,.80)',
              border:`1px solid ${statusColor}`,
              borderRadius:7, padding:'2px 7px', whiteSpace:'nowrap',
              fontSize:10, fontWeight:600, color:'#e2e8f0',
              backdropFilter:'blur(8px)',
              boxShadow: isActive ? `0 0 10px ${statusColor}44` : 'none',
              minWidth:76, textAlign:'center',
            }}>
              <span style={{ color:statusColor, marginRight:3 }}>●</span>
              {agent.display_name || agent.label || agent.id}
              {isActive && agent.current_stage && (
                <div style={{ fontSize:8, color:'#64748b', marginTop:1 }}>
                  {agent.current_stage.slice(0,24)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ── HUD ────────────────────────────────────────────────────────── */
function HUD({ summary, dataHealth, preset, setPreset, onRefresh, onAssign }) {
  const [time, setTime] = useState('');
  useEffect(() => {
    const t = () => setTime(new Date().toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'America/Denver'})+' MDT');
    t(); const id = setInterval(t,1000); return () => clearInterval(id);
  }, []);

  return (
    <div style={{
      height:52, display:'flex', alignItems:'center', gap:0, flexShrink:0,
      background:'rgba(5,11,24,.96)', borderBottom:'1px solid #1e3a5f',
      paddingLeft:14, paddingRight:14,
    }}>
      <div style={{ display:'flex', alignItems:'center', gap:8, paddingRight:14, borderRight:'1px solid #1e3a5f' }}>
        <div style={{ width:24, height:24, borderRadius:6, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:800, color:'#fff' }}>S</div>
        <span style={{ fontSize:10, fontWeight:700, letterSpacing:'.12em', textTransform:'uppercase', color:'#64748b' }}>SGC HQ SIMULATOR</span>
        <span style={{ fontSize:9, color:'#1d4ed8', fontWeight:700, letterSpacing:'.06em' }}>PHASE 2 PROTOTYPE</span>
      </div>

      <div style={{ display:'flex', alignItems:'center', gap:5, padding:'0 14px', borderRight:'1px solid #1e3a5f' }}>
        <div style={{ width:6, height:6, borderRadius:'50%', background: dataHealth?.hq_backend==='ok' ? '#10b981' : '#ef4444' }} />
        <span style={{ fontSize:10, color:'#475569' }}>{dataHealth?.hq_backend==='ok' ? 'Connected' : 'Offline'}</span>
      </div>

      <div style={{ padding:'0 14px', borderRight:'1px solid #1e3a5f', fontSize:11, fontFamily:'monospace', color:'#64748b' }}>{time}</div>

      <div style={{ display:'flex', alignItems:'center', borderRight:'1px solid #1e3a5f' }}>
        <Pill label="Working"  value={summary?.working ?? 0}       color='#3b82f6' />
        <Pill label="Approval" value={summary?.needsApproval ?? 0} color='#f59e0b' />
        <Pill label="Blocked"  value={summary?.blocked ?? 0}       color='#ef4444' />
        <Pill label="Agents"   value={summary?.primary_agents ?? 10} color='#10b981' />
      </div>

      {/* Camera presets */}
      <div style={{ display:'flex', gap:4, padding:'0 12px', borderRight:'1px solid #1e3a5f' }}>
        {Object.entries(PRESETS).map(([id, p]) => (
          <button key={id} onClick={() => setPreset(id)} style={{
            padding:'4px 10px', borderRadius:6, fontSize:10, fontWeight:600, cursor:'pointer',
            background: preset===id ? '#1d4ed8' : 'transparent',
            color: preset===id ? '#fff' : '#475569',
            border: preset===id ? 'none' : '1px solid #1e3a5f',
          }}>
            {p.key}·{p.label}
          </button>
        ))}
      </div>

      <div style={{ flex:1 }} />
      <button onClick={onRefresh} style={{ background:'none', border:'1px solid #1e3a5f', borderRadius:6, color:'#475569', fontSize:10, padding:'5px 10px', cursor:'pointer', marginRight:8 }}>↻</button>
      <button onClick={() => onAssign?.()} style={{ background:'#1d4ed8', border:'none', borderRadius:6, color:'#fff', fontSize:10, fontWeight:700, padding:'6px 14px', cursor:'pointer' }}>+ Assign Task</button>
    </div>
  );
}

/* ── Canvas fallback (no Canvas2D) ──────────────────────────────── */
function CanvasFallback({ agents }) {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', background:'#050b18', gap:12, color:'#475569' }}>
      <div style={{ fontSize:12, letterSpacing:'.1em', textTransform:'uppercase' }}>Canvas not available — Agent Grid</div>
      <div style={{ display:'flex', flexWrap:'wrap', gap:8, maxWidth:600, justifyContent:'center' }}>
        {(agents||[]).map(a => (
          <div key={a.id||a.profile_id} style={{ background:'#0d1f3c', border:'1px solid #1e3a5f', borderRadius:8, padding:'8px 12px', fontSize:11, color:'#94a3b8' }}>
            {a.initials || a.display_name?.slice(0,2)} · {a.display_name || a.id}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Assign Task Dialog ─────────────────────────────────────────── */
// Reuses existing AssignTaskDialog from visual/
const AssignTaskDialog = lazy(() => import('../visual/AssignTaskDialog.jsx'));

/* ── Root View ──────────────────────────────────────────────────── */
export default function HQSimulatorView() {
  const data = useMissionData();
  const [cam, setCam]             = useCameraLerp();
  const [preset, setPreset]       = useState('full');
  const [selected, setSelected]   = useState(null);
  const [selectedDel, setSelectedDel] = useState(null);
  const [assignTarget, setAssign] = useState(null);
  const [canvasRect, setRect]     = useState(null);
  const [canvasOk, setCanvasOk]   = useState(true);
  const [simStats, setSimStats]   = useState({ working:0, waiting:0, blocked:0, total:10 });
  const [demo, setDemo]           = useState(null); // { overrides: {agentId:{status,stage}} }
  const [demoStep, setDemoStep]   = useState(-1);
  const containerRef = useRef(null);

  // Preload vertical-slice sprites — module-level cache, fires once per session
  const { loadStatus } = useSpriteLoader();

  // Canvas support check
  useEffect(() => {
    try { const c = document.createElement('canvas'); setCanvasOk(!!(c.getContext('2d'))); }
    catch { setCanvasOk(false); }
  }, []);

  // Update camera when preset changes
  useEffect(() => {
    const p = PRESETS[preset];
    if (p) setCam({ x: p.x, y: p.y, zoom: p.zoom });
  }, [preset, setCam]);

  // Track canvas container rect for badge positioning
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(() => setRect(el.getBoundingClientRect()));
    obs.observe(el);
    setRect(el.getBoundingClientRect());
    return () => obs.disconnect();
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const PRESET_KEYS = { '1':'full','2':'ssg','3':'pfw','4':'approval','5':'publishing','6':'active','7':'vs_slice' };
    const h = e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (PRESET_KEYS[e.key]) setPreset(PRESET_KEYS[e.key]);
      if (e.key === 'Escape') setSelected(null);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  const { summary, dataHealth, primaryAgents, ssgTeam, pfwTeam, outputs, refresh } = data;

  // ── SSG demo workflow: 9 steps, each 4s, SIMULATION QA only ───────
  const SSG_DEMO_STEPS = [
    { label:'① Research',   overrides:{'ssg-classes-keyword-research':  {status:'working',  stage:'keyword-research', task_type:'keyword research'}} },
    { label:'② Strategy',  overrides:{'ssg-classes-content-strategist': {status:'working',  stage:'content-strategy', task_type:'content strategy'}} },
    { label:'③ Writing',   overrides:{'ssg-classes-blog-writer':        {status:'working',  stage:'blog-writing',     task_type:'blog writing'}} },
    { label:'④ Image',     overrides:{'ssg-classes-hero-image':         {status:'working',  stage:'image-generation', task_type:'image generation'}} },
    { label:'⑤ SEO QA',   overrides:{'ssg-classes-seo-qa':             {status:'working',  stage:'seo-qa',           task_type:'seo qa'}} },
    { label:'⑥ Edit QA',  overrides:{'ssg-classes-editorial-qa':       {status:'working',  stage:'editorial-qa',     task_type:'editorial qa'}} },
    { label:'⑦ Approval', overrides:{'ssg-classes':                    {status:'waiting_approval', stage:'waiting-approval', task_type:'approval'}} },
    { label:'⑧ Publish',  overrides:{'ssg-classes-blog-publisher':     {status:'working',  stage:'publishing',       task_type:'publishing'}} },
    { label:'⑨ Report',   overrides:{'ssg-classes-reporting':          {status:'working',  stage:'reporting',        task_type:'reporting'}} },
  ];

  // Compute active demo overrides from all steps up to current
  const demoOverrides = (() => {
    if (demoStep < 0) return null;
    // Only current step's agents are working; previous become idle
    return SSG_DEMO_STEPS[demoStep]?.overrides ?? null;
  })();

  // Demo step: manual advance only (no auto-advance during QA verification)
  // useEffect auto-advance removed — user clicks each step button
  // To restore: uncomment below
  // useEffect(() => {
  //   if (demoStep < 0 || demoStep >= SSG_DEMO_STEPS.length) return;
  //   const t = setTimeout(() => setDemoStep(s => s+1 >= SSG_DEMO_STEPS.length ? -1 : s+1), 5000);
  //   return () => clearTimeout(t);
  // }, [demoStep]);

  // Build flat agent list for badges (sim canvas has its own real list)
  const simAgents = [
    ...Object.entries(AGENT_HOME).map(([id, h]) => ({
      id, ...h, _homeGx:h.gx, _homeGy:h.gy, _gx:h.gx, _gy:h.gy,
      status: (primaryAgents?.find(a=>a.profile_id===id)?.current_status||'IDLE').toLowerCase(),
      display_name: h.label,
    })),
    ...Object.entries(WORKER_HOME).map(([id, h]) => ({
      id, ...h, _homeGx:h.gx, _homeGy:h.gy, _gx:h.gx, _gy:h.gy,
      status: ([...(ssgTeam?.workers||[]),...(pfwTeam?.workers||[])].find(w=>w.id===id)?.status||'idle').toLowerCase(),
      display_name: id.replace('ssg-classes-','SSG ').replace('pfwks-','PFW ').replace(/-/g,' '),
    })),
  ];

  // HUD prefers live sim stats when they differ from API
  const hudStats = {
    ...summary,
    working:      Math.max(simStats.working,  summary?.working ?? 0),
    needsApproval:Math.max(simStats.waiting,  summary?.needsApproval ?? 0),
    blocked:      Math.max(simStats.blocked,  summary?.blocked ?? 0),
    primary_agents: simStats.total || summary?.primary_agents || 10,
  };

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:'#050b18', overflow:'hidden', fontFamily:'Inter,system-ui,sans-serif', color:'#e2e8f0' }}>
      <style>{`
        @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
        ::-webkit-scrollbar{width:4px;background:transparent}
        ::-webkit-scrollbar-thumb{background:#1e3a5f;border-radius:2px}
      `}</style>

      <HUD summary={hudStats} dataHealth={dataHealth} preset={preset} setPreset={setPreset}
           onRefresh={refresh} onAssign={() => setAssign({})} />

      {/* Demo controls — SIMULATION QA only, never touches prod */}
      {(demoStep >= 0 || true) && (
        <div style={{ display:'flex', alignItems:'center', gap:8, padding:'5px 14px', background:'rgba(15,30,60,0.95)', borderBottom:'1px solid #0d2040', flexShrink:0 }}>
          <span style={{ fontSize:9, fontWeight:700, color:'#f59e0b', letterSpacing:'.1em' }}>SIMULATION QA — SSG Blog Workflow</span>
          <div style={{ flex:1 }} />
          {SSG_DEMO_STEPS.map((s, i) => (
            <button key={i} onClick={() => setDemoStep(i)} style={{
              padding:'2px 8px', borderRadius:4, fontSize:9, fontWeight:600, cursor:'pointer',
              background: demoStep===i ? '#f59e0b' : 'transparent',
              color: demoStep===i ? '#000' : '#475569',
              border: demoStep===i ? 'none' : '1px solid #1e3a5f',
            }}>{s.label}</button>
          ))}
          <button onClick={() => { setDemoStep(0); }} style={{ padding:'2px 10px', borderRadius:4, fontSize:9, fontWeight:700, cursor:'pointer', background:'#1d4ed8', color:'#fff', border:'none', marginLeft:4 }}>▶ Run</button>
          {demoStep >= 0 && <button onClick={() => setDemoStep(-1)} style={{ padding:'2px 8px', borderRadius:4, fontSize:9, cursor:'pointer', background:'#1e3a5f', color:'#94a3b8', border:'none' }}>■ Stop</button>}
          {/* Sprite load indicator */}
          <span style={{ fontSize:8, color: loadStatus.loaded >= loadStatus.total ? '#22c55e' : '#f59e0b', letterSpacing:'.05em', marginLeft:8 }}>
            {loadStatus.loaded >= loadStatus.total
              ? `✦ ${loadStatus.total} sprites`
              : `⟳ ${loadStatus.loaded}/${loadStatus.total} sprites`}
            {loadStatus.errors.length > 0 && ` (${loadStatus.errors.length} fallback)`}
          </span>

        </div>
      )}

      {/* Main world */}
      <div ref={containerRef} style={{ flex:1, position:'relative', overflow:'hidden' }}>
        {!canvasOk ? (
          <CanvasFallback agents={simAgents} />
        ) : (
          <Suspense fallback={
            <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', background:'#050b18', color:'#3b82f6', fontSize:12, letterSpacing:'.1em' }}>
              LOADING SIMULATOR…
            </div>
          }>
            <SimCanvas
              data={data}
              onSelectAgent={setSelected}
              cam={cam}
              setCam={setCam}
              demoOverrides={demoOverrides}
              onSimStats={setSimStats}
              vsOnly={PRESETS[preset]?.vsOnly}
            />
          </Suspense>
        )}

        {/* Agent name badges — idle suppressed, active only */}
        {canvasOk && cam.zoom > 0.45 && (
          <AgentBadges agents={simAgents} cam={cam} canvasRect={canvasRect} onSelect={setSelected} />
        )}

        {/* Agent inspector drawer */}
        {selected && !selectedDel && (
          <AgentDrawerEnriched agent={selected} onClose={() => setSelected(null)} onAssign={a => { setAssign(a); setSelected(null); }} />
        )}

        {/* Deliverable inspector drawer */}
        {selectedDel && (
          <DeliverableDrawer item={selectedDel} onClose={() => setSelectedDel(null)} />
        )}

        {/* Camera hint */}
        <div style={{ position:'absolute', bottom:16, left:'50%', transform:'translateX(-50%)', display:'flex', gap:6, alignItems:'center', zIndex:10 }}>
          <span style={{ fontSize:9, color:'#1e3a5f', letterSpacing:'.08em' }}>SCROLL TO ZOOM · DRAG TO PAN · CLICK AGENT</span>
        </div>
      </div>

      {/* Assign Task */}
      {assignTarget !== null && (
        <Suspense fallback={null}>
          <AssignTaskDialog
            agents={primaryAgents || []}
            initialAgent={assignTarget?.profile_id || assignTarget?.id}
            onClose={() => setAssign(null)}
            onSubmit={() => { setAssign(null); setTimeout(refresh, 1000); }}
          />
        </Suspense>
      )}
    </div>
  );
}
