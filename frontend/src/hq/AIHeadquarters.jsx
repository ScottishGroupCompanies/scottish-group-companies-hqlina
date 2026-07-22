/**
 * AIHeadquarters.jsx — Phase H.3A Interactive Live Headquarters
 *
 * Premium isometric background + motion-lite operational layer.
 * - Hotspots: invisible by default, subtle on hover, outlined when selected
 * - Agent markers: compact initials dots derived from live API only
 * - Right panel: real dept data, honest empty states
 * - Image: contain-fit, full scene visible, no crop
 * - No Three.js, no sprites, no fake motion
 */
import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useHQViewModel } from '../data/useHQViewModel.js';
import ConnectionBar from '../scene/ConnectionBar.jsx';
import { DEPARTMENTS, DEPT_ORDER, STATE_CONFIG, deptStateFromAgents } from './hqManifest.js';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

/* ── Initials from display name ─────────────────────────────────────── */
function initials(name) {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  return parts.length >= 2
    ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
    : name.slice(0, 2).toUpperCase();
}

/* ── Status dot ─────────────────────────────────────────────────────── */
function StatusDot({ state, size = 7 }) {
  const sc = STATE_CONFIG[state] || STATE_CONFIG.idle;
  return (
    <span style={{
      display: 'inline-block', width: size, height: size,
      borderRadius: '50%', background: sc.ring,
      flexShrink: 0,
      boxShadow: sc.pulse ? `0 0 ${size}px ${sc.ring}88` : 'none',
      animation: sc.pulse ? 'hq-pulse 1.8s ease-in-out infinite' : 'none',
    }} aria-label={sc.label} />
  );
}

/* ── Agent marker overlay ───────────────────────────────────────────── */
// Purely decorative — pointerEvents:none so clicks pass through to hotspot.
// Agent name is shown in the hotspot label and the right panel.
function AgentMarker({ agent, deptId, imgRect }) {
  const dept   = DEPARTMENTS[deptId];
  if (!dept || !imgRect) return null;
  const x = imgRect.left + (dept.hotspot.cx / 100) * imgRect.width;
  const y = imgRect.top  + (dept.hotspot.cy / 100) * imgRect.height;
  const status = (agent.status || agent.current_status || 'idle').toLowerCase();
  const sc     = STATE_CONFIG[status === 'working' ? 'working' : status === 'blocked' ? 'blocked' : 'idle'];

  return (
    <div
      style={{
        position: 'fixed',
        left: x - 12, top: y - 12,
        width: 24, height: 24,
        borderRadius: '50%',
        background: '#0f172a',
        border: `2px solid ${sc.ring}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 8, fontWeight: 700, color: sc.ring,
        letterSpacing: '.02em',
        pointerEvents: 'none',   // pass clicks through to hotspot below
        zIndex: 13,
        boxShadow: sc.pulse ? `0 0 6px ${sc.ring}66` : `0 1px 4px rgba(0,0,0,.6)`,
      }}
    >
      {initials(agent.displayName || agent.display_name || agent.id)}
    </div>
  );
}

/* ── Department hotspot ─────────────────────────────────────────────── */
function DeptHotspot({ dept, state, isSelected, onSelect, imgRect }) {
  const [hovered, setHovered] = useState(false);
  if (!imgRect) return null;

  const sc   = STATE_CONFIG[state] || STATE_CONFIG.idle;
  const hs   = dept.hotspot;
  const x    = imgRect.left + ((hs.cx - hs.w / 2) / 100) * imgRect.width;
  const y    = imgRect.top  + ((hs.cy - hs.h / 2) / 100) * imgRect.height;
  const w    = (hs.w / 100) * imgRect.width;
  const h    = (hs.h / 100) * imgRect.height;
  const show = hovered || isSelected || state !== 'idle';

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${dept.label}: ${sc.label}`}
      aria-pressed={isSelected}
      onClick={() => onSelect(dept.id)}
      onKeyDown={e => (e.key === 'Enter' || e.key === ' ') && onSelect(dept.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: 'fixed',
        left: x, top: y, width: w, height: h,
        cursor: 'pointer',
        borderRadius: 6,
        border: show
          ? `1px solid ${isSelected ? sc.ring : sc.ring + '66'}`
          : '1px solid transparent',
        background: isSelected
          ? sc.ring + '18'
          : hovered
          ? sc.ring + '0e'
          : state !== 'idle' ? sc.ring + '08' : 'transparent',
        transition: 'border-color .2s, background .2s',
        zIndex: 11,
        outline: 'none',
        // Subtle inner glow only when active
        boxShadow: isSelected && state !== 'idle'
          ? `inset 0 0 16px ${sc.ring}22`
          : 'none',
      }}
    >
      {/* Status dot — always tiny, top-right corner */}
      {state !== 'idle' && (
        <span style={{
          position: 'absolute', top: 4, right: 4,
          width: 7, height: 7, borderRadius: '50%',
          background: sc.ring,
          boxShadow: `0 0 6px ${sc.ring}`,
          animation: sc.pulse ? 'hq-pulse 1.8s ease-in-out infinite' : 'none',
        }} />
      )}
      {/* Label — visible on hover or selected */}
      {(hovered || isSelected) && (
        <div style={{
          position: 'absolute', bottom: '100%', left: '50%',
          transform: 'translateX(-50%)',
          marginBottom: 4,
          background: 'rgba(7,14,31,.92)', border: `1px solid ${sc.ring}44`,
          borderRadius: 5, padding: '3px 8px',
          fontSize: 10, fontWeight: 600, color: '#cbd5e1',
          whiteSpace: 'nowrap', letterSpacing: '.04em',
          pointerEvents: 'none',
        }}>
          <span style={{ color: sc.ring, marginRight: 5 }}>●</span>
          {dept.label}
          {state !== 'idle' && <span style={{ color: sc.ring, marginLeft: 6 }}>{sc.label}</span>}
        </div>
      )}
    </div>
  );
}

/* ── Right panel ────────────────────────────────────────────────────── */
function DeptPanel({ deptId, viewModel, onClose }) {
  const dept   = DEPARTMENTS[deptId];
  const panelRef = useRef(null);

  const state  = useMemo(() => deptStateFromAgents(
    deptId, viewModel?.agents||[], viewModel?.approvals||[], viewModel?.tasks||[],
  ), [deptId, viewModel]);
  const sc = STATE_CONFIG[state] || STATE_CONFIG.idle;

  const primaryAgents = useMemo(() => (viewModel?.agents||[]).filter(a =>
    dept.agentIds.includes(a.id || a.profile_id) && a.isPrimary !== false
  ), [viewModel, dept]);

  const teamWorkers = useMemo(() => (viewModel?.agents||[]).filter(a =>
    dept.agentIds.includes(a.id || a.profile_id) && a.isPrimary === false
  ), [viewModel, dept]);

  const activeTasks = useMemo(() => (viewModel?.tasks||[]).filter(t =>
    dept.stages.some(s => (t.stage||t.type||'').toLowerCase().includes(s))
    && ['running','working'].includes((t.status||'').toLowerCase())
  ), [viewModel, dept]);

  const recentTask = useMemo(() => (viewModel?.tasks||[]).find(t =>
    dept.stages.some(s => (t.stage||t.type||'').toLowerCase().includes(s))
    && t.status === 'COMPLETED'
  ), [viewModel, dept]);

  const pendingApprovals = useMemo(() =>
    deptId === 'approval' ? (viewModel?.approvals||[]) : [], [deptId, viewModel]);

  const recentActivity = useMemo(() =>
    (viewModel?.activity||[]).slice(0, 5), [viewModel]);

  const outputs = viewModel?.outputs;

  // Escape key closes panel
  useEffect(() => {
    const handler = e => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  // Focus panel on open
  useEffect(() => { panelRef.current?.focus(); }, [deptId]);

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={`${dept.label} department panel`}
      style={{
        width: 300, minWidth: 260, flexShrink: 0,
        background: '#070e1f', borderLeft: '1px solid #1e3a5f',
        display: 'flex', flexDirection: 'column',
        fontFamily: 'Inter, system-ui, sans-serif',
        overflow: 'hidden', outline: 'none',
        animation: 'hq-slidein .18s ease',
      }}
    >
      {/* Header */}
      <div style={{
        padding: '14px 16px 12px', borderBottom: '1px solid #1e3a5f',
        display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0,
      }}>
        <span style={{ fontSize: 20 }}>{dept.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#e2e8f0' }}>
            {dept.label}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 3 }}>
            <StatusDot state={state} size={6} />
            <span style={{ fontSize: 10, color: sc.ring }}>{sc.label}</span>
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="Close department panel"
          style={{
            background:'none', border:'none', color:'#334155',
            fontSize:16, cursor:'pointer', padding:4, lineHeight:1, borderRadius:4,
          }}
        >✕</button>
      </div>

      {/* Body */}
      <div style={{ flex:1, overflowY:'auto', padding:'12px 16px', display:'flex', flexDirection:'column', gap:14 }}>

        {/* Primary agents */}
        <Section label="AGENTS">
          {primaryAgents.length === 0 && teamWorkers.length === 0 ? (
            <Empty>No agents assigned to this department</Empty>
          ) : (
            <>
              {primaryAgents.map(a => <AgentRow key={a.id||a.profile_id} agent={a} />)}
              {teamWorkers.length > 0 && (
                <>
                  <div style={{ fontSize: 9, color: '#334155', letterSpacing: '.08em', marginTop: 4 }}>TEAM WORKERS</div>
                  {teamWorkers.map(a => <AgentRow key={a.id||a.profile_id} agent={a} secondary />)}
                </>
              )}
            </>
          )}
        </Section>

        {/* Active tasks */}
        <Section label="ACTIVE TASK">
          {activeTasks.length === 0 ? (
            <Empty>No active tasks in this department</Empty>
          ) : activeTasks.slice(0,2).map(t => (
            <TaskRow key={t.id||t.task_id} task={t} />
          ))}
        </Section>

        {/* Recent completed */}
        {recentTask && (
          <Section label="LAST COMPLETED">
            <TaskRow task={recentTask} muted />
          </Section>
        )}

        {/* Approvals */}
        {deptId === 'approval' && (
          <Section label="APPROVAL QUEUE">
            {pendingApprovals.length === 0 ? (
              <Empty>No pending approvals</Empty>
            ) : pendingApprovals.slice(0,3).map((ap,i) => (
              <div key={ap.id||i} style={{
                fontSize: 11, color: '#94a3b8', paddingLeft: 8,
                borderLeft: '2px solid #f59e044d', marginBottom: 6,
              }}>
                {ap.title || ap.task_title || 'Pending review'}
              </div>
            ))}
          </Section>
        )}

        {/* Recent activity */}
        <Section label="RECENT ACTIVITY">
          {recentActivity.length === 0 ? (
            <Empty>No recent activity recorded</Empty>
          ) : recentActivity.map((ev,i) => (
            <div key={ev.id||i} style={{ marginBottom:8, animation:`hq-fadein .3s ease ${i*60}ms both` }}>
              <div style={{ fontSize:10, color:'#475569' }}>{ev.agent_name||'—'}</div>
              <div style={{ fontSize:10, color:'#334155', marginTop:1 }}>
                {(ev.message||ev.summary||'').slice(0,72)}
              </div>
            </div>
          ))}
        </Section>

        {/* Outputs for publishing dept */}
        {deptId === 'publishing' && outputs && (
          <Section label="LATEST OUTPUT">
            {outputs.latest_blog?.title && (
              <div style={{ fontSize:11, color:'#94a3b8' }}>
                <span style={{ color:'#3b82f6' }}>Blog · </span>
                {outputs.latest_blog.title}
                <span style={{ color:'#475569', marginLeft:6 }}>({outputs.latest_blog.status})</span>
              </div>
            )}
          </Section>
        )}

        {/* Scheduled workflows */}
        {(viewModel?.workflows||[]).length > 0 && (
          <Section label="SCHEDULED">
            {(viewModel.workflows||[]).slice(0,2).map((wf,i) => (
              <div key={wf.id||i} style={{ fontSize:10, color:'#475569', marginBottom:4 }}>
                {wf.title||wf.id||'Workflow'}
                {wf.status && <span style={{ marginLeft:6, color:'#334155' }}>{wf.status}</span>}
              </div>
            ))}
          </Section>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding:'8px 16px', borderTop:'1px solid #0f172a', flexShrink:0 }}>
        <div style={{ fontSize:9, color:'#1e3a5f', letterSpacing:'.04em' }}>{dept.description}</div>
      </div>
    </aside>
  );
}

function Section({ label, children }) {
  return (
    <section>
      <div style={{ fontSize:9, fontWeight:700, letterSpacing:'.1em', color:'#1e3a5f', marginBottom:6 }}>
        {label}
      </div>
      {children}
    </section>
  );
}
function Empty({ children }) {
  return <div style={{ fontSize:11, color:'#334155', fontStyle:'italic' }}>{children}</div>;
}
function AgentRow({ agent, secondary }) {
  const status = (agent.status||agent.current_status||'idle').toLowerCase();
  const sc = STATE_CONFIG[status === 'working' ? 'working' : status === 'blocked' ? 'blocked' : 'idle'];
  return (
    <div style={{ display:'flex', alignItems:'center', gap:8, marginBottom:6, opacity: secondary ? .7 : 1 }}>
      <StatusDot state={status === 'working' ? 'working' : 'idle'} size={6} />
      <div>
        <div style={{ fontSize:11, color:'#94a3b8' }}>{agent.displayName||agent.display_name||agent.id}</div>
        <div style={{ fontSize:9, color:'#475569' }}>{sc.label}</div>
      </div>
    </div>
  );
}
function TaskRow({ task, muted }) {
  return (
    <div style={{
      fontSize:11, color: muted ? '#334155' : '#94a3b8',
      paddingLeft:8, borderLeft:`2px solid ${muted ? '#1e3a5f' : '#3b82f644'}`,
      marginBottom:4,
    }}>
      <div style={{ color: muted ? '#334155' : '#64748b' }}>
        {task.title || task.task_type || task.id || '—'}
      </div>
      <div style={{ fontSize:9, color:'#334155', marginTop:1 }}>{task.status}</div>
    </div>
  );
}

/* ── Top bar counters ───────────────────────────────────────────────── */
function TopBar({ counters, onExit }) {
  const pills = [
    { label:'Working',     value: counters.working              ?? 0, color:'#22c55e' },
    { label:'Approval',    value: counters.needsApproval        ?? 0, color:'#f59e0b' },
    { label:'Blocked',     value: counters.blocked              ?? 0, color:'#ef4444' },
    { label:'Active',      value: counters.active_primary_agents?? 0, color:'#3b82f6',
      title:`${counters.total??0} primary · ${counters.nested_team_workers??0} workers` },
  ];
  return (
    <div style={{
      display:'flex', alignItems:'center', gap:6,
      padding:'5px 12px', background:'#070e1f', borderBottom:'1px solid #1e3a5f',
      flexWrap:'wrap', flexShrink:0,
    }}>
      <button onClick={onExit} style={{
        background:'none', border:'none', color:'#334155',
        fontSize:10, cursor:'pointer', letterSpacing:'.06em', padding:'2px 4px', marginRight:4,
      }}>← Overview</button>
      <div style={{ width:1, height:12, background:'#1e3a5f', flexShrink:0 }} />
      <span style={{ fontSize:9, color:'#1e3a5f', letterSpacing:'.04em', whiteSpace:'nowrap' }}>
        <span style={{ color:'#334155', fontWeight:600 }}>{counters.total??10}</span> primary ·{' '}
        <span style={{ color:'#1e3a5f' }}>{counters.nested_team_workers??6}</span> workers
      </span>
      <div style={{ flex:1 }} />
      {pills.map(p => (
        <div key={p.label} title={p.title} style={{
          display:'flex', alignItems:'center', gap:4,
          padding:'3px 8px', borderRadius:5,
          background:'rgba(5,11,24,.8)', border:`1px solid ${p.color}2a`,
        }}>
          <span style={{ fontSize:12, fontWeight:700, color:p.color, lineHeight:1 }}>{p.value}</span>
          <span style={{ fontSize:9, color:'#475569', letterSpacing:'.03em' }}>{p.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Main ───────────────────────────────────────────────────────────── */
export default function AIHeadquarters({ onExit }) {
  const { viewModel, connStatus, lastUpdated, mode, setMode, error } = useHQViewModel();
  const [imgState,     setImgState]     = useState('loading');
  const [selectedDept, setSelectedDept] = useState(null);
  const [imgRect,      setImgRect]      = useState(null);
  const imgRef = useRef(null);
  const containerRef = useRef(null);

  const handleLoad  = useCallback(() => {
    setImgState('loaded');
    // Measure actual rendered image bounds for hotspot positioning
    const el = imgRef.current;
    if (el) {
      const nr = el.getBoundingClientRect();
      // objectFit:contain — compute inner image rect
      const nat = HQ_IMAGE;
      const cW = nr.width, cH = nr.height;
      const imgAR = nat.nativeWidth / nat.nativeHeight;
      const conAR = cW / cH;
      let iW, iH;
      if (imgAR > conAR) { iW = cW; iH = cW / imgAR; }
      else               { iH = cH; iW = cH * imgAR; }
      setImgRect({ left: nr.left + (cW - iW) / 2, top: nr.top + (cH - iH) / 2, width: iW, height: iH });
    }
  }, []);
  const handleError = useCallback(() => setImgState('error'), []);

  // Recompute imgRect on resize
  useEffect(() => {
    if (imgState !== 'loaded') return;
    const obs = new ResizeObserver(() => {
      const el = imgRef.current;
      if (!el) return;
      const nr = el.getBoundingClientRect();
      const imgAR = HQ_IMAGE.nativeWidth / HQ_IMAGE.nativeHeight;
      const cW = nr.width, cH = nr.height;
      const conAR = cW / cH;
      let iW, iH;
      if (imgAR > conAR) { iW = cW; iH = cW / imgAR; }
      else               { iH = cH; iW = cH * imgAR; }
      setImgRect({ left: nr.left + (cW - iW) / 2, top: nr.top + (cH - iH) / 2, width: iW, height: iH });
    });
    if (containerRef.current) obs.observe(containerRef.current);
    return () => obs.disconnect();
  }, [imgState]);

  // Close panel on Escape or background click
  useEffect(() => {
    const k = e => e.key === 'Escape' && setSelectedDept(null);
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);

  const counters = viewModel?.counters || {};

  const deptStates = useMemo(() => {
    const s = {};
    for (const id of DEPT_ORDER) {
      s[id] = deptStateFromAgents(id, viewModel?.agents||[], viewModel?.approvals||[], viewModel?.tasks||[]);
    }
    return s;
  }, [viewModel]);

  // Map primary agents to depts for markers
  const agentDeptMap = useMemo(() => {
    const m = {};
    for (const a of (viewModel?.agents||[])) {
      for (const [dId, dept] of Object.entries(DEPARTMENTS)) {
        if (dept.agentIds.includes(a.id||a.profile_id)) { m[a.id||a.profile_id] = dId; break; }
      }
    }
    return m;
  }, [viewModel]);

  const handleDeptSelect = useCallback(id => {
    setSelectedDept(prev => prev === id ? null : id);
  }, []);

  const handleSceneClick = useCallback(e => {
    // Close panel if clicking the scene background (not a hotspot)
    if (e.target === e.currentTarget) setSelectedDept(null);
  }, []);

  return (
    <div style={{
      position:'fixed', inset:0, zIndex:100,
      background:'#050b18',
      display:'flex', flexDirection:'column',
      fontFamily:'Inter, system-ui, sans-serif',
    }}>
      <style>{`
        @keyframes hq-pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
        @keyframes hq-slidein { from{transform:translateX(12px);opacity:0} to{transform:none;opacity:1} }
        @keyframes hq-fadein  { from{opacity:0;transform:translateY(4px)} to{opacity:1;transform:none} }
        @keyframes hq-progress{ 0%{transform:translateX(-100%)} 50%{transform:translateX(250%)} 100%{transform:translateX(-100%)} }
      `}</style>

      {/* Connection bar */}
      <div style={{ flexShrink:0 }}>
        <ConnectionBar
          connStatus={connStatus} lastUpdated={lastUpdated} apiBase={API_BASE}
          mode={mode} error={error}
          onRefresh={() => {}}
          onToggleMode={() => setMode(m => m === 'demo' ? 'live' : 'demo')}
        />
        <TopBar counters={counters} onExit={onExit} />
      </div>

      {/* Content */}
      <div style={{ flex:1, display:'flex', overflow:'hidden', minHeight:0 }}>

        {/* Scene */}
        <div
          ref={containerRef}
          onClick={handleSceneClick}
          style={{ flex:1, position:'relative', overflow:'hidden', background:'#050b18', minWidth:0 }}
        >
          {/* Loading shimmer */}
          {imgState === 'loading' && (
            <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', background:'#050b18', zIndex:2 }}>
              <div style={{ textAlign:'center' }}>
                <div style={{ fontSize:10, letterSpacing:'.1em', color:'#1e3a5f', marginBottom:10 }}>LOADING HEADQUARTERS</div>
                <div style={{ width:120, height:2, background:'#0f172a', borderRadius:2, overflow:'hidden' }}>
                  <div style={{ height:'100%', width:'40%', background:'#10b981', animation:'hq-progress 1.2s ease-in-out infinite', borderRadius:2 }} />
                </div>
              </div>
            </div>
          )}

          {/* Error fallback */}
          {imgState === 'error' && (
            <div style={{ position:'absolute', inset:0, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:12, zIndex:2 }}>
              <div style={{ fontSize:12, color:'#334155' }}>Headquarters visual temporarily unavailable</div>
              <button onClick={() => setImgState('loading')} style={{
                padding:'6px 16px', background:'transparent', cursor:'pointer',
                border:'1px solid #1e3a5f', borderRadius:6, color:'#475569', fontSize:11,
              }}>↻ Retry</button>
            </div>
          )}

          {/* Premium image — contain-fit so full scene is visible */}
          <picture style={{ display:'block', width:'100%', height:'100%' }}>
            <source srcSet="/hq-scenes/full-hq/headquarters.webp" type="image/webp" />
            <img
              ref={imgRef}
              src="/hq-scenes/full-hq/headquarters.png"
              alt="Scottish Group Companies AI Headquarters"
              onLoad={handleLoad}
              onError={handleError}
              draggable={false}
              style={{
                display:'block', width:'100%', height:'100%',
                objectFit:'contain',        // full scene visible, no crop
                objectPosition:'center',
                opacity: imgState === 'loaded' ? 1 : 0,
                transition:'opacity .4s ease',
                userSelect:'none',
              }}
            />
          </picture>

          {/* Hotspot + agent layers — fixed-position, mapped to actual image rect */}
          {imgState === 'loaded' && imgRect && (
            <>
              {/* Dept hotspots */}
              {DEPT_ORDER.map(id => (
                <DeptHotspot
                  key={id}
                  dept={DEPARTMENTS[id]}
                  state={deptStates[id] || 'idle'}
                  isSelected={selectedDept === id}
                  onSelect={handleDeptSelect}
                  imgRect={imgRect}
                />
              ))}
              {/* Agent markers — one per dept they're assigned to */}
              {(viewModel?.agents||[])
                .filter(a => a.isPrimary !== false && agentDeptMap[a.id||a.profile_id])
                .slice(0, 10)
                .map(a => (
                  <AgentMarker
                    key={a.id||a.profile_id}
                    agent={a}
                    deptId={agentDeptMap[a.id||a.profile_id]}
                    imgRect={imgRect}
                  />
                ))
              }
            </>
          )}
        </div>

        {/* Side panel */}
        {selectedDept && (
          <DeptPanel
            key={selectedDept}
            deptId={selectedDept}
            viewModel={viewModel}
            onClose={() => setSelectedDept(null)}
          />
        )}
      </div>
    </div>
  );
}

// HQ_IMAGE aspect ratio const used for imgRect calc — matches hqManifest.js
const HQ_IMAGE = { nativeWidth: 2752, nativeHeight: 1536 };
