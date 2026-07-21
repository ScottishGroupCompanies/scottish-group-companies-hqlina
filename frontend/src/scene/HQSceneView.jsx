/**
 * HQSceneView.jsx — Phase G: unified data source, explicit mode control.
 *
 * Two levels:
 *   1. Full HQ Map  — interactive overview, hotspots, workflow strip
 *   2. Room View    — pre-rendered scene + task inspector
 *
 * Data comes from useHQViewModel (LiveHQDataSource | DemoHQDataSource).
 * Components never mix sources. Mode switch is always explicit.
 */
import { useState, useEffect, useMemo } from 'react';
import { useHQViewModel }   from '../data/useHQViewModel.js';
import { ROOMS, resolveRoomState, resolveActiveRoom, roomAgentCounts } from './sceneManifest.js';
import HQMapView            from './HQMapView.jsx';
import RoomView             from './RoomView.jsx';
import ConnectionBar        from './ConnectionBar.jsx';
import { useWorkflowTransition, TransitionOverlay } from './WorkflowTransition.jsx';

/* ── Demo step definitions ───────────────────────────────────────────── */
const DEMO_STEPS = [
  { label: '① Research', dept: 'research',     roomState: 'working' },
  { label: '② Writing',  dept: 'writing',      roomState: 'working' },
  { label: '③ Image',    dept: 'image_studio', roomState: 'working' },
  { label: '④ QA',       dept: 'qa',           roomState: 'working' },
  { label: '⑤ Approval', dept: 'approval',     roomState: 'waiting' },
  { label: '⑥ Publish',  dept: 'publishing',   roomState: 'working' },
];

/* ── Room states from normalized view model ──────────────────────────── */
function deriveRoomStates(viewModel, demoStep) {
  if (!viewModel) return {};

  // Demo overrides: only the active demo room changes
  if (viewModel.mode === 'demo' && demoStep >= 0) {
    const step = DEMO_STEPS[demoStep];
    const base = {};
    for (const id of Object.keys(ROOMS)) base[id] = 'idle';
    if (step) base[step.dept] = step.roomState;
    return base;
  }

  // Live: derive from normalized agents
  const states = {};
  for (const id of Object.keys(ROOMS)) {
    states[id] = resolveRoomState(id, {
      primaryAgents: viewModel.agents.filter(a => a.isPrimary).map(a => ({
        profile_id: a.id, current_status: a.status,
        current_stage: a.currentStage, current_task_type: a.currentTaskType,
      })),
      ssgTeam: {
        workers: viewModel.agents.filter(a => !a.isPrimary).map(a => ({
          id: a.id, status: a.status,
          current_stage: a.currentStage,
        })),
      },
      approvals: viewModel.approvals,
    });
  }
  return states;
}

/* ── Active room from view model ─────────────────────────────────────── */
function deriveActiveRoom(viewModel, demoStep) {
  if (!viewModel) return null;
  if (viewModel.mode === 'demo' && demoStep >= 0) return DEMO_STEPS[demoStep]?.dept || null;
  for (const agent of viewModel.agents) {
    const room = resolveActiveRoom(agent.currentStage || '', agent.status || '');
    if (room) return room;
  }
  return null;
}

/* ── Root HQSceneView ────────────────────────────────────────────────── */
export default function HQSceneView() {
  const [activeRoom, setActiveRoom]   = useState(null);
  const [demoStep,   setDemoStep]     = useState(-1);

  // Demo state passed to data source so room-state overrides work
  const demoState = demoStep >= 0 ? DEMO_STEPS[demoStep] : null;

  const { viewModel, mode, setMode, connStatus, lastUpdated, error, refresh } =
    useHQViewModel({ demoState });

  // Auto-open active room when demo step changes
  const activeRoomId = deriveActiveRoom(viewModel, demoStep);
  useEffect(() => {
    if (activeRoomId) setActiveRoom(activeRoomId);
  }, [activeRoomId]);

  const roomStates   = useMemo(() => deriveRoomStates(viewModel, demoStep), [viewModel, demoStep]);
  const agentCounts  = useMemo(() => {
    if (!viewModel) return {};
    return roomAgentCounts(
      viewModel.agents.filter(a => a.isPrimary).map(a => ({ profile_id: a.id, current_status: a.status, current_stage: a.currentStage })),
      { workers: viewModel.agents.filter(a => !a.isPrimary).map(a => ({ id: a.id, status: a.status })) }
    );
  }, [viewModel]);

  const roomAgents = useMemo(() => {
    if (!viewModel || !activeRoom) return [];
    const room = ROOMS[activeRoom];
    if (!room) return [];
    return viewModel.agents.filter(a => room.agentIds.includes(a.id));
  }, [viewModel, activeRoom]);

  const roomTasks = useMemo(() => {
    if (!viewModel || !activeRoom) return [];
    return viewModel.tasks.filter(t => t.dept === activeRoom).slice(0, 6);
  }, [viewModel, activeRoom]);

  // Workflow transition animation
  const { transitioning, fromRoom, toRoom } = useWorkflowTransition(activeRoomId);

  const summary = viewModel?.counters || {};

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 100,
      display: 'flex', flexDirection: 'column',
      background: '#050b18', color: '#e2e8f0',
      fontFamily: 'Inter, system-ui, sans-serif',
    }}>
      {/* ── Top bar ───────────────────────────────────────────────────── */}
      <TopBar
        mode={mode}
        setMode={setMode}
        demoStep={demoStep}
        setDemoStep={setDemoStep}
        activeRoom={activeRoom}
        connStatus={connStatus}
        onRefresh={refresh}
      />

      {/* ── Connection bar ────────────────────────────────────────────── */}
      <ConnectionBar
        connStatus={connStatus}
        lastUpdated={lastUpdated}
        apiBase={viewModel?.apiBase}
        mode={mode}
        error={error}
        onRefresh={refresh}
        onToggleMode={() => setMode(m => m === 'demo' ? 'live' : 'demo')}
      />

      {/* ── Loading / empty state ─────────────────────────────────────── */}
      {!viewModel && (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: connStatus === 'offline' ? '#ef4444' : '#3b82f6', fontSize: 12, letterSpacing: '.1em' }}>
          {connStatus === 'offline' ? '⚠ Backend unavailable — check connection' : '⟳ Loading…'}
        </div>
      )}

      {/* ── Main area ─────────────────────────────────────────────────── */}
      {viewModel && (
        <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
          {!activeRoom ? (
            <div style={{ height: '100%', position: 'relative' }}>
              <HQMapView
                roomStates={roomStates}
                agentCounts={agentCounts}
                summary={summary}
                onSelectRoom={setActiveRoom}
                activeRoomId={activeRoomId}
              />
              <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
                <TransitionOverlay fromRoom={fromRoom} toRoom={toRoom} visible={transitioning} />
              </div>
            </div>
          ) : (
            <RoomView
              roomId={activeRoom}
              roomState={roomStates[activeRoom] || 'idle'}
              activeAgents={roomAgents}
              tasks={roomTasks}
              onBack={() => setActiveRoom(null)}
            />
          )}
        </div>
      )}
    </div>
  );
}

/* ── Top bar ─────────────────────────────────────────────────────────── */
function TopBar({ mode, setMode, demoStep, setDemoStep, activeRoom, connStatus, onRefresh }) {
  return (
    <div style={{
      height: 44, display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0,
      padding: '0 14px',
      background: 'rgba(5,11,24,.97)', borderBottom: '1px solid rgba(255,255,255,.06)',
    }}>
      {/* Logo */}
      <div style={{
        width: 26, height: 26, borderRadius: 7,
        background: 'linear-gradient(135deg,#1d4ed8,#7c3aed)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 12, fontWeight: 800, color: '#fff', flexShrink: 0,
      }}>S</div>
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.12em',
        textTransform: 'uppercase', color: '#475569' }}>
        SGC HQ
      </span>
      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: '.06em',
        color: mode === 'demo' ? '#fbbf24' : '#1d4ed8' }}>
        PHASE G
      </span>

      {/* Breadcrumb */}
      {activeRoom && (
        <>
          <span style={{ color: '#334155', fontSize: 11 }}>›</span>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>
            {ROOMS[activeRoom]?.icon} {ROOMS[activeRoom]?.label}
          </span>
        </>
      )}

      <div style={{ flex: 1 }} />

      {/* Demo steps */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 5,
        padding: '0 10px', borderRight: '1px solid #1e3a5f', marginRight: 4 }}>
        <span style={{ fontSize: 8, color: '#f59e0b', fontWeight: 700, letterSpacing: '.1em' }}>
          QA DEMO
        </span>
        {DEMO_STEPS.map((d, i) => (
          <button key={i}
            onClick={() => { setDemoStep(i); setMode('demo'); }}
            style={{
              padding: '2px 7px', borderRadius: 4, fontSize: 9, fontWeight: 600, cursor: 'pointer',
              background: demoStep === i && mode === 'demo' ? '#f59e0b' : 'transparent',
              color: demoStep === i && mode === 'demo' ? '#000' : '#475569',
              border: demoStep === i && mode === 'demo' ? 'none' : '1px solid #1e3a5f',
            }}>{d.label}</button>
        ))}
        {mode === 'demo' && (
          <button onClick={() => { setDemoStep(-1); setMode('live'); }}
            style={{ padding: '2px 7px', borderRadius: 4, fontSize: 9, cursor: 'pointer',
              background: '#1e3a5f', color: '#94a3b8', border: 'none', marginLeft: 2 }}>
            ■ Live
          </button>
        )}
      </div>

      <button onClick={onRefresh} style={{
        background: 'none', border: '1px solid #1e3a5f', borderRadius: 6,
        color: '#475569', fontSize: 10, padding: '3px 9px', cursor: 'pointer',
      }}>↻</button>
    </div>
  );
}
