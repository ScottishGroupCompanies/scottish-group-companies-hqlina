/**
 * MissionControlView.jsx
 * SGC Neural Operations Center — full-page view.
 * Layout: top HUD · left nav · center scene · right intel panel · bottom timeline.
 * All data via useMissionData (real backend, 8s poll).
 */
import { useState, useEffect, useCallback, Suspense, lazy } from 'react';
import { useMissionData } from '../hooks/useMissionData.js';
import AgentIntelligenceDrawer from '../visual/AgentIntelligenceDrawer.jsx';
import AssignTaskDialog from '../visual/AssignTaskDialog.jsx';
import WebGLFallback from '../visual/WebGLFallback.jsx';

// 3D scene lazy-loaded — zero cost until this view opens
const NeuralScene = lazy(() => import('../visual/NeuralScene.jsx'));

const C = {
  bg:     '#050b18',
  panel:  '#070e1f',
  border: '#1e3a5f',
  blue:   '#3b82f6',
  amber:  '#f59e0b',
  green:  '#10b981',
  red:    '#ef4444',
  muted:  '#334155',
  text:   '#94a3b8',
  bright: '#e2e8f0',
};

/* ── Camera preset buttons ──────────────────────────────────────────── */
const PRESETS = [
  { id:'global',   label:'Global',    shortcut:'1' },
  { id:'ssg',      label:'SSG Blog',  shortcut:'2' },
  { id:'pfw',      label:'PFW',       shortcut:'3' },
  { id:'approval', label:'Approvals', shortcut:'4' },
  { id:'vault',    label:'Vault',     shortcut:'5' },
];

/* ── Status pill ────────────────────────────────────────────────────── */
function Pill({ label, value, color }) {
  return (
    <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:1, padding:'0 10px' }}>
      <span style={{ fontSize:17, fontWeight:800, color: value > 0 ? color : C.muted }}>{value ?? '—'}</span>
      <span style={{ fontSize:8, letterSpacing:'.1em', textTransform:'uppercase', color:C.muted }}>{label}</span>
    </div>
  );
}

/* ── Top control bar ────────────────────────────────────────────────── */
function ControlBar({ summary, dataHealth, lastRefresh, onRefresh, onAssign }) {
  const [time, setTime] = useState('');
  useEffect(() => {
    const tick = () => {
      setTime(new Date().toLocaleTimeString('en-US',{ hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false, timeZone:'America/Denver' })+' MDT');
    };
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, []);

  return (
    <div style={{
      height:52, display:'flex', alignItems:'center', gap:0,
      background:C.panel, borderBottom:`1px solid ${C.border}`,
      paddingLeft:16, paddingRight:16, flexShrink:0,
    }}>
      {/* Brand */}
      <div style={{ display:'flex', alignItems:'center', gap:8, paddingRight:16, borderRight:`1px solid ${C.border}` }}>
        <div style={{ width:24, height:24, borderRadius:6, background:'linear-gradient(135deg,#1d4ed8,#7c3aed)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:12, fontWeight:800, color:'#fff' }}>S</div>
        <div style={{ fontSize:10, fontWeight:700, letterSpacing:'.14em', textTransform:'uppercase', color:C.text }}>
          NEURAL OPS
        </div>
      </div>

      {/* Connection */}
      <div style={{ display:'flex', alignItems:'center', gap:5, padding:'0 16px', borderRight:`1px solid ${C.border}` }}>
        <div style={{ width:6, height:6, borderRadius:'50%', background: dataHealth?.hq_backend==='ok' ? C.green : C.red }} />
        <span style={{ fontSize:10, color:C.muted }}>
          {dataHealth?.hq_backend==='ok' ? 'Connected' : 'Offline'}
        </span>
      </div>

      {/* Clock */}
      <div style={{ padding:'0 16px', borderRight:`1px solid ${C.border}`, fontSize:11, fontFamily:'monospace', color:C.text }}>
        {time}
      </div>

      {/* Metrics */}
      <div style={{ display:'flex', alignItems:'center', gap:0, borderRight:`1px solid ${C.border}`, padding:'0 8px' }}>
        <Pill label="Active" value={summary?.working ?? 0} color={C.blue} />
        <Pill label="Approval" value={summary?.needsApproval ?? 0} color={C.amber} />
        <Pill label="Scheduled" value={summary?.pipeline_workers ?? 0} color='#6366f1' />
        <Pill label="Failed" value={summary?.failed ?? 0} color={C.red} />
      </div>

      <div style={{ flex:1 }} />

      {/* Refresh */}
      <button onClick={onRefresh} style={{
        background:'none', border:`1px solid ${C.border}`, borderRadius:7,
        color:C.muted, fontSize:11, padding:'5px 12px', cursor:'pointer', marginRight:8,
      }}>↻ Refresh</button>

      {/* Assign Task */}
      <button onClick={onAssign} style={{
        background:C.blue, border:'none', borderRadius:7,
        color:'#fff', fontSize:11, fontWeight:600, padding:'6px 14px', cursor:'pointer',
      }}>+ Assign Task</button>
    </div>
  );
}

/* ── Left navigation ────────────────────────────────────────────────── */
function LeftNav({ preset, setPreset }) {
  const items = [
    { id:'global',   label:'Global Network', icon:'◉' },
    { id:'ssg',      label:'SSG Classes',    icon:'✦' },
    { id:'pfw',      label:'Picture Framing', icon:'✦' },
    { id:'approval', label:'Approval Center', icon:'⏳' },
    { id:'vault',    label:'Publishing Vault', icon:'◈' },
  ];
  return (
    <div style={{ width:160, background:C.panel, borderRight:`1px solid ${C.border}`, display:'flex', flexDirection:'column', padding:'12px 8px', gap:2, flexShrink:0 }}>
      <div style={{ fontSize:8, letterSpacing:'.12em', textTransform:'uppercase', color:C.muted, padding:'4px 8px', marginBottom:4 }}>
        Camera Views
      </div>
      {items.map(item => (
        <button key={item.id} onClick={() => setPreset(item.id)} style={{
          display:'flex', alignItems:'center', gap:8, padding:'8px 10px',
          borderRadius:7, border:'none', cursor:'pointer', textAlign:'left',
          background: preset===item.id ? '#1e3a5f' : 'transparent',
          color: preset===item.id ? C.bright : C.text,
        }}>
          <span style={{ fontSize:12, color: preset===item.id ? C.blue : C.muted }}>{item.icon}</span>
          <span style={{ fontSize:12, fontWeight: preset===item.id ? 600 : 400 }}>{item.label}</span>
        </button>
      ))}

      <div style={{ flex:1 }} />
      <div style={{ fontSize:8, letterSpacing:'.1em', color:C.muted, padding:'4px 8px', borderTop:`1px solid ${C.border}`, paddingTop:8 }}>
        Shortcuts: 1–5
      </div>
    </div>
  );
}

/* ── Right intel panel ─────────────────────────────────────────────── */
function IntelPanel({ summary, ssgTeam, pfwTeam, approvals, outputs, onSelect }) {
  return (
    <div style={{ width:220, background:C.panel, borderLeft:`1px solid ${C.border}`, display:'flex', flexDirection:'column', overflow:'hidden', flexShrink:0 }}>
      <div style={{ padding:'12px 14px', borderBottom:`1px solid ${C.border}` }}>
        <div style={{ fontSize:9, letterSpacing:'.12em', textTransform:'uppercase', color:C.muted }}>Intelligence</div>
      </div>

      <div style={{ flex:1, overflowY:'auto', padding:10, display:'flex', flexDirection:'column', gap:10 }}>
        {/* SSG status */}
        {ssgTeam && (
          <div style={{ background:'#0a1628', border:`1px solid ${C.border}`, borderRadius:8, padding:'10px 12px' }}>
            <div style={{ fontSize:9, letterSpacing:'.1em', textTransform:'uppercase', color:C.blue, marginBottom:6 }}>SSG Blog</div>
            <div style={{ fontSize:11, color:C.bright, marginBottom:3 }}>{ssgTeam.current_stage || 'Idle'}</div>
            {ssgTeam.current_article && (
              <div style={{ fontSize:10, color:C.text, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                {ssgTeam.current_article}
              </div>
            )}
            <div style={{ fontSize:9, color:C.muted, marginTop:4 }}>
              Workers: {ssgTeam.worker_count} · {ssgTeam.model_text}
            </div>
            <div style={{ fontSize:9, color:C.muted }}>
              Next: {ssgTeam.next_scheduled_run ? new Date(ssgTeam.next_scheduled_run).toLocaleDateString() : '—'}
            </div>
          </div>
        )}

        {/* PFW status */}
        {pfwTeam && (
          <div style={{ background:'#0a1628', border:`1px solid ${C.border}`, borderRadius:8, padding:'10px 12px' }}>
            <div style={{ fontSize:9, letterSpacing:'.1em', textTransform:'uppercase', color:'#7c3aed', marginBottom:6 }}>PFW Content</div>
            <div style={{ fontSize:11, color:C.bright, marginBottom:3 }}>{pfwTeam.current_stage || 'Scheduled'}</div>
            <div style={{ fontSize:9, color:C.muted }}>
              Workers: {pfwTeam.worker_count} · {pfwTeam.model_text}
            </div>
            {(pfwTeam.status_counts?.blocked || 0) > 0 && (
              <div style={{ fontSize:9, color:C.red, marginTop:3 }}>
                ⚠ {pfwTeam.status_counts.blocked} blocked
              </div>
            )}
          </div>
        )}

        {/* Approvals */}
        {approvals.length > 0 && (
          <div style={{ background:'#1a0d00', border:`1px solid ${C.amber}44`, borderRadius:8, padding:'10px 12px' }}>
            <div style={{ fontSize:9, letterSpacing:'.1em', textTransform:'uppercase', color:C.amber, marginBottom:6 }}>
              Needs Approval ({approvals.length})
            </div>
            {approvals.slice(0,2).map((a,i) => (
              <button key={i} onClick={() => onSelect?.(a)} style={{
                background:'none', border:'none', cursor:'pointer', textAlign:'left',
                padding:0, marginBottom:4, width:'100%',
              }}>
                <div style={{ fontSize:10, color:C.bright, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
                  {a.article || a.title || 'Approval required'}
                </div>
                <div style={{ fontSize:9, color:C.amber }}>{a.stage || a.reason}</div>
              </button>
            ))}
          </div>
        )}

        {/* Recent outputs */}
        {outputs.length > 0 && (
          <div style={{ background:'#001a0a', border:`1px solid ${C.green}33`, borderRadius:8, padding:'10px 12px' }}>
            <div style={{ fontSize:9, letterSpacing:'.1em', textTransform:'uppercase', color:C.green, marginBottom:6 }}>
              Recent Outputs ({outputs.length})
            </div>
            {outputs.slice(0,3).map((o,i) => (
              <div key={i} style={{ fontSize:10, color:C.text, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', marginBottom:2 }}>
                {o.content_type==='blog'?'📄':o.content_type==='social'?'📱':o.content_type==='video'?'🎬':'📦'} {o.title || o.filename}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Bottom timeline ────────────────────────────────────────────────── */
function Timeline({ activity, cronJobs }) {
  const recentEvents = (activity || []).slice(0, 8);
  const nextCrons = (cronJobs || [])
    .filter(c => c.enabled)
    .map(c => ({ name: c.name, schedule: c.schedule }))
    .slice(0, 3);

  return (
    <div style={{
      height:56, background:C.panel, borderTop:`1px solid ${C.border}`,
      display:'flex', alignItems:'center', gap:0, overflow:'hidden', flexShrink:0, paddingLeft:16,
    }}>
      <div style={{ fontSize:8, letterSpacing:'.12em', textTransform:'uppercase', color:C.muted, marginRight:14, flexShrink:0 }}>
        TIMELINE
      </div>
      <div style={{ display:'flex', gap:20, alignItems:'center', overflow:'hidden' }}>
        {recentEvents.map((e,i) => (
          <div key={i} style={{ display:'flex', flexDirection:'column', gap:1, flexShrink:0 }}>
            <div style={{ fontSize:9, color:C.blue, fontFamily:'monospace' }}>
              {e.created_at ? new Date(e.created_at).toLocaleTimeString('en-US',{hour:'2-digit',minute:'2-digit',hour12:false,timeZone:'America/Denver'}) : '?'}
            </div>
            <div style={{ fontSize:9, color:C.text, maxWidth:160, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>
              {e.message || e.task_title}
            </div>
          </div>
        ))}
        {recentEvents.length === 0 && (
          <div style={{ fontSize:10, color:C.muted }}>No activity today · all systems idle</div>
        )}
      </div>
      <div style={{ flex:1 }} />
      {nextCrons.map((c,i) => (
        <div key={i} style={{ padding:'0 12px', borderLeft:`1px solid ${C.border}`, flexShrink:0 }}>
          <div style={{ fontSize:8, color:C.indigo, letterSpacing:'.08em' }}>NEXT</div>
          <div style={{ fontSize:9, color:C.text, maxWidth:120, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{c.name}</div>
          <div style={{ fontSize:8, color:C.muted, fontFamily:'monospace' }}>{c.schedule}</div>
        </div>
      ))}
    </div>
  );
}

/* ── Scene loading overlay ──────────────────────────────────────────── */
function SceneLoader() {
  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', background:C.bg, gap:16 }}>
      <div style={{ width:44, height:44, borderRadius:'50%', border:`2px solid ${C.border}`, borderTopColor:C.blue, animation:'spin .8s linear infinite' }} />
      <div style={{ fontSize:10, letterSpacing:'.14em', textTransform:'uppercase', color:C.muted }}>Initializing Neural Scene</div>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}

/* ── Root view ──────────────────────────────────────────────────────── */
export default function MissionControlView() {
  const data = useMissionData();
  const [preset,        setPreset]        = useState('global');
  const [selectedTarget, setSelectedTarget] = useState(null);
  const [assignTarget,   setAssignTarget]  = useState(null);
  const [webglOk,        setWebglOk]       = useState(null);

  // Keyboard shortcuts
  useEffect(() => {
    const PRESET_KEYS = { '1':'global','2':'ssg','3':'pfw','4':'approval','5':'vault' };
    const handler = e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (PRESET_KEYS[e.key]) setPreset(PRESET_KEYS[e.key]);
      if (e.key === 'Escape') setSelectedTarget(null);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // WebGL check
  useEffect(() => {
    try {
      const c = document.createElement('canvas');
      const g = c.getContext('webgl2') || c.getContext('webgl');
      setWebglOk(!!g);
    } catch { setWebglOk(false); }
  }, []);

  const { summary, ssgTeam, pfwTeam, approvals, outputs, activity, cronJobs, dataHealth, refresh, loading } = data;

  if (loading && !data.snapshot) {
    return <div style={{ flex:1, display:'flex', flexDirection:'column', background:C.bg }}><SceneLoader /></div>;
  }

  return (
    <div style={{ display:'flex', flexDirection:'column', height:'100%', background:C.bg, overflow:'hidden', color:C.bright, fontFamily:'Inter, system-ui, sans-serif' }}>
      <style>{`
        * { box-sizing: border-box; }
        ::-webkit-scrollbar { width: 4px; background: transparent; }
        ::-webkit-scrollbar-thumb { background: #1e3a5f; border-radius: 2px; }
        @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; } }
      `}</style>

      {/* Top bar */}
      <ControlBar
        summary={summary}
        dataHealth={dataHealth}
        lastRefresh={data.snapshot?.generated_at_mdt}
        onRefresh={refresh}
        onAssign={() => setAssignTarget({})}
      />

      {/* Main body */}
      <div style={{ flex:1, display:'flex', overflow:'hidden', minHeight:0 }}>
        <LeftNav preset={preset} setPreset={setPreset} />

        {/* Center scene */}
        <div style={{ flex:1, display:'flex', position:'relative', overflow:'hidden' }}>
          {webglOk === false ? (
            <WebGLFallback agents={data.primaryAgents} teams={data.teams} onSelectAgent={setSelectedTarget} />
          ) : (
            <Suspense fallback={<SceneLoader />}>
              <NeuralScene
                data={data}
                preset={preset}
                onSelectTarget={setSelectedTarget}
                onSelectApproval={a => setSelectedTarget(a)}
                onSelectVault={() => setSelectedTarget({ display_name:'Publishing Vault', id:'publishing-vault', outputs })}
              />
            </Suspense>
          )}

          {/* Camera preset pills (bottom-center of scene) */}
          <div style={{ position:'absolute', bottom:16, left:'50%', transform:'translateX(-50%)', display:'flex', gap:6, zIndex:10 }}>
            {PRESETS.map(p => (
              <button key={p.id} onClick={() => setPreset(p.id)} style={{
                padding:'5px 12px', borderRadius:20, fontSize:10, fontWeight:600, cursor:'pointer',
                background: preset===p.id ? C.blue : 'rgba(5,11,24,.85)',
                color: preset===p.id ? '#fff' : C.muted,
                border:`1px solid ${preset===p.id ? C.blue : C.border}`,
                backdropFilter:'blur(8px)',
              }}>
                {p.shortcut} · {p.label}
              </button>
            ))}
          </div>

          {/* Intel drawer overlay */}
          {selectedTarget && (
            <AgentIntelligenceDrawer
              target={selectedTarget}
              onClose={() => setSelectedTarget(null)}
              onAssignTask={t => { setAssignTarget(t); setSelectedTarget(null); }}
            />
          )}
        </div>

        {/* Right intel panel (only shown when no drawer) */}
        {!selectedTarget && (
          <IntelPanel
            summary={summary}
            ssgTeam={ssgTeam}
            pfwTeam={pfwTeam}
            approvals={approvals}
            outputs={outputs}
            onSelect={setSelectedTarget}
          />
        )}
      </div>

      {/* Timeline */}
      <Timeline activity={activity} cronJobs={cronJobs} />

      {/* Assign task dialog */}
      {assignTarget !== null && (
        <AssignTaskDialog
          agents={data.primaryAgents}
          initialAgent={assignTarget?.profile_id || assignTarget?.id}
          onClose={() => setAssignTarget(null)}
          onSubmit={() => { setAssignTarget(null); setTimeout(refresh, 1000); }}
        />
      )}
    </div>
  );
}
