/**
 * SimCanvas.jsx — Phase C: live agent behavior.
 *
 * State machine per agent:
 *   idle → (status change) → walking → working
 *                                     → success (brief flash) → returning_home → idle
 *   waiting_approval: walk to approval slot, present pose
 *   blocked/failed:   walk to troubleshoot
 *
 * Slot system: each station has N ordered slots.  When an agent claims a slot
 * no other agent can use it — preventing overlap at destinations.
 *
 * All engine internals (floorPlan, pathfinding, isoMath, stationMap) unchanged.
 */
import { useRef, useEffect, useCallback } from 'react';
import { renderWorld } from './IsoRenderer.js';
import { charScreenPos } from './isoMath.js';
import { AGENT_HOME, WORKER_HOME, STATION_SLOTS, resolveTargetInfo } from './stationMap.js';
import { findPath } from './pathfinding.js';
import { GRID, GRID_W, GRID_H } from './floorPlan.js';

const WALK_SPEED   = 3.2;   // tiles/sec
const SUCCESS_HOLD = 1.8;   // sec agent stays in success pose before returning home

/* ── Agent animation states ───────────────────────────────────────── */
const STATE = {
  IDLE:       'idle',
  WALKING:    'walking',
  WORKING:    'working',
  PRESENTING: 'presenting', // approval room
  SUCCESS:    'success',
  RETURNING:  'returning',
  BLOCKED:    'blocked',
};

/* ── Slot book — slot key → agentId (mutable shared registry) ─────── */
const slotBook = new Map(); // 'station:slotIdx' → agentId

function claimSlot(stationKey, agentId) {
  const slots = STATION_SLOTS[stationKey];
  if (!slots) return slots?.[0] ?? null;
  // Release any current claim by this agent in this station
  for (const [k, v] of slotBook) {
    if (v === agentId && k.startsWith(stationKey + ':')) slotBook.delete(k);
  }
  for (let i = 0; i < slots.length; i++) {
    const k = `${stationKey}:${i}`;
    if (!slotBook.has(k)) { slotBook.set(k, agentId); return slots[i]; }
  }
  return slots[0]; // overflow → primary slot (agent will still walk, visual quirk acceptable)
}

function releaseSlots(agentId) {
  for (const [k, v] of slotBook) { if (v === agentId) slotBook.delete(k); }
}

/* ── Build roster ─────────────────────────────────────────────────── */
function buildAgentRoster(primaryAgents, ssgTeam, pfwTeam) {
  const roster = [];

  for (const [id, home] of Object.entries(AGENT_HOME)) {
    const be = primaryAgents?.find(a => a.profile_id === id);
    const raw = (be?.current_status || 'IDLE').toLowerCase();
    const status = raw === 'working' ? 'working'
      : raw === 'needs_approval'     ? 'waiting_approval'
      : raw === 'blocked'            ? 'blocked'
      : raw === 'failed'             ? 'failed'
      : raw === 'scheduled'          ? 'scheduled'
      : 'idle';
    roster.push({
      id, status,
      display_name:      home.label || id,
      initials:          home.initials,
      color:             home.color,
      current_task_title: be?.current_task_title,
      current_task_type:  be?.current_task_type,
      current_stage:      be?.current_stage,
      _homeGx: home.gx,  _homeGy: home.gy,
      _gx: home.gx,      _gy: home.gy,
      _fx: home.gx,      _fy: home.gy,
      _path:    [],      _walking: false,
      _simState: STATE.IDLE,
      _stationKey: null,
      _successTimer: 0,
      _prevStatus: status,
      _backendData: be,
      _isWorker: false,
    });
  }

  const ssgWorkers = ssgTeam?.workers || [];
  for (const [id, home] of Object.entries(WORKER_HOME)) {
    if (!id.startsWith('ssg-classes-')) continue;
    const w = ssgWorkers.find(w => w.id === id);
    const status = (w?.status || 'idle').toLowerCase();
    roster.push({
      id, status,
      display_name: w?.display_name || home.label || id,
      initials: home.initials, color: home.color,
      current_stage: w?.current_stage,
      current_article: ssgTeam?.current_article,
      _homeGx: home.gx,  _homeGy: home.gy,
      _gx: home.gx,      _gy: home.gy,
      _fx: home.gx,      _fy: home.fy || home.gy,
      _path: [], _walking: false,
      _simState: STATE.IDLE, _stationKey: null, _successTimer: 0,
      _prevStatus: status, _backendData: w, _isWorker: true,
    });
  }

  const pfwWorkers = pfwTeam?.workers || [];
  for (const [id, home] of Object.entries(WORKER_HOME)) {
    if (!id.startsWith('pfwks-')) continue;
    const w = pfwWorkers.find(w => w.id === id);
    const status = (w?.status || 'idle').toLowerCase();
    roster.push({
      id, status,
      display_name: w?.display_name || home.label || id,
      initials: home.initials, color: home.color,
      current_stage: w?.current_stage,
      _homeGx: home.gx,  _homeGy: home.gy,
      _gx: home.gx,      _gy: home.gy,
      _fx: home.gx,      _fy: home.gy,
      _path: [], _walking: false,
      _simState: STATE.IDLE, _stationKey: null, _successTimer: 0,
      _prevStatus: status, _backendData: w, _isWorker: true,
    });
  }

  return roster;
}

/* ── Path to target with offset ──────────────────────────────────── */
function pathTo(agent, tgx, tgy) {
  const sx = Math.round(agent._fx), sy = Math.round(agent._fy);
  if (sx === tgx && sy === tgy) return [];
  return findPath(sx, sy, tgx, tgy);
}

/* ── Per-frame agent tick ─────────────────────────────────────────── */
function tickAgent(agent, dt) {
  const { status, _simState: sim } = agent;

  // ── SUCCESS timer drain ──────────────────────────────────────────
  if (sim === STATE.SUCCESS) {
    agent._successTimer -= dt;
    if (agent._successTimer <= 0) {
      releaseSlots(agent.id);
      agent._stationKey  = null;
      agent._simState    = STATE.RETURNING;
      agent._path        = pathTo(agent, agent._homeGx, agent._homeGy);
      agent._walking     = agent._path.length > 0;
    }
    return;
  }

  // ── RETURNING home ───────────────────────────────────────────────
  if (sim === STATE.RETURNING) {
    if (!agent._walking && agent._path.length === 0) {
      // Snap to home
      agent._fx = agent._homeGx; agent._fy = agent._homeGy;
      agent._gx = agent._fx;     agent._gy = agent._fy;
      agent._simState = STATE.IDLE;
    }
    return; // movement handled below
  }

  // ── Determine what the agent should be doing ─────────────────────
  const wantActive = status === 'working' || status === 'waiting_approval'
                  || status === 'blocked' || status === 'failed';

  // Status just became active → compute destination
  const statusChanged = status !== agent._prevStatus;
  agent._prevStatus = status;

  if (wantActive && (statusChanged || (sim === STATE.IDLE && !agent._walking))) {
    const info = resolveTargetInfo(agent.id, status, agent.current_stage || '', agent.current_task_type || '');
    if (info) {
      const slot = claimSlot(info.key, agent.id);
      const tgx = slot.gx, tgy = slot.gy;
      agent._stationKey = info.key;
      agent._simState   = STATE.WALKING;
      const p = pathTo(agent, tgx, tgy);
      agent._path    = p;
      agent._walking = p.length > 0;
      agent._targetGx = tgx; agent._targetGy = tgy;
      if (!p.length) {
        // Already there
        agent._fx = tgx; agent._fy = tgy;
        agent._gx = tgx; agent._gy = tgy;
        agent._simState = status === 'waiting_approval' ? STATE.PRESENTING : STATE.WORKING;
        agent._walking  = false;
      }
    }
  }

  // Status became idle while active → return home
  if (!wantActive && sim !== STATE.IDLE && sim !== STATE.RETURNING && sim !== STATE.SUCCESS) {
    if (sim === STATE.WORKING || sim === STATE.PRESENTING || sim === STATE.BLOCKED) {
      agent._successTimer = SUCCESS_HOLD;
      agent._simState     = STATE.SUCCESS;
    } else if (sim === STATE.WALKING) {
      releaseSlots(agent.id);
      agent._stationKey = null;
      agent._simState   = STATE.RETURNING;
      agent._path       = pathTo(agent, agent._homeGx, agent._homeGy);
      agent._walking    = agent._path.length > 0;
    }
    return;
  }

  // WALKING → arrived?
  if (sim === STATE.WALKING && !agent._walking && agent._path.length === 0) {
    agent._simState = status === 'waiting_approval' ? STATE.PRESENTING
                    : status === 'blocked' || status === 'failed' ? STATE.BLOCKED
                    : STATE.WORKING;
  }

  // Blocked → walk to troubleshoot
  if ((status === 'blocked' || status === 'failed') && sim === STATE.IDLE) {
    const slot = claimSlot('troubleshoot', agent.id);
    agent._stationKey = 'troubleshoot';
    agent._simState   = STATE.WALKING;
    const p = pathTo(agent, slot.gx, slot.gy);
    agent._path = p; agent._walking = p.length > 0;
  }
}

/* ── Follow path interpolation ────────────────────────────────────── */
function stepPath(agent, dt) {
  if (agent._path.length === 0) { agent._walking = false; return; }
  const next = agent._path[0];
  const dx = next.gx - agent._fx, dy = next.gy - agent._fy;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const step = WALK_SPEED * dt;
  if (step >= dist) {
    agent._fx = next.gx; agent._fy = next.gy;
    agent._path.shift();
    agent._walking = agent._path.length > 0;
  } else {
    agent._fx += (dx / dist) * step;
    agent._fy += (dy / dist) * step;
    agent._walking = true;
  }
  agent._gx = agent._fx; agent._gy = agent._fy;
}

export default function SimCanvas({ data, onSelectAgent, cam, setCam, demoOverrides, onSimStats, vsOnly }) {
  const canvasRef   = useRef(null);
  const agentsRef   = useRef([]);
  const camRef      = useRef(cam);
  const dragRef     = useRef({ dragging: false, lx: 0, ly: 0 });
  const frameRef    = useRef(null);
  const lastTimeRef = useRef(null);
  const statsFrameRef = useRef(0);

  // Keep demoOverrides and vsOnly in ref so RAF loop reads latest without re-subscribing
  const demoRef = useRef(demoOverrides);
  useEffect(() => { demoRef.current = demoOverrides; }, [demoOverrides]);
  const vsOnlyRef = useRef(vsOnly);
  useEffect(() => { vsOnlyRef.current = vsOnly; }, [vsOnly]);
  const onSimStatsRef = useRef(onSimStats);
  useEffect(() => { onSimStatsRef.current = onSimStats; }, [onSimStats]);
  useEffect(() => { camRef.current = cam; }, [cam]);

  const { primaryAgents, ssgTeam, pfwTeam, outputs } = data;
  useEffect(() => {
    const newRoster = buildAgentRoster(primaryAgents, ssgTeam, pfwTeam);
    const existing  = Object.fromEntries(agentsRef.current.map(a => [a.id, a]));
    agentsRef.current = newRoster.map(agent => {
      const prev = existing[agent.id];
      if (!prev) return agent;
      // Preserve locomotion + sim state; absorb new backend fields
      return {
        ...agent,
        _gx: prev._gx,      _gy: prev._gy,
        _fx: prev._fx,      _fy: prev._fy,
        _path: prev._path,  _walking: prev._walking,
        _simState:     prev._simState,
        _stationKey:   prev._stationKey,
        _successTimer: prev._successTimer,
        _targetGx:     prev._targetGx,
        _targetGy:     prev._targetGy,
        // Only take _prevStatus from prev so status-change detection works
        _prevStatus: prev._prevStatus,
      };
    });
  }, [primaryAgents, ssgTeam, pfwTeam]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function loop(timestamp) {
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const dt  = Math.min((timestamp - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = timestamp;
      const t   = timestamp / 1000;
      const cam = camRef.current;

      for (const agent of agentsRef.current) {
        // Demo override injection: force status/stage without touching backend
        const ov = demoRef.current?.[agent.id];
        if (ov) {
          if (ov.status    !== undefined) agent.status       = ov.status;
          if (ov.stage     !== undefined) agent.current_stage = ov.stage;
          if (ov.task_type !== undefined) agent.current_task_type = ov.task_type;
        }
        tickAgent(agent, dt);
        stepPath(agent, dt);
      }

      // Emit live sim stats every 30 frames (~0.5s)
      if (onSimStatsRef.current && ++statsFrameRef.current % 30 === 0) {
        let working = 0, waiting = 0, blocked = 0;
        for (const a of agentsRef.current) {
          const s = a._simState;
          if (s === 'working' || s === 'walking' || s === 'success') working++;
          else if (s === 'presenting') waiting++;
          else if (s === 'blocked') blocked++;
        }
        onSimStatsRef.current({ working, waiting, blocked, total: agentsRef.current.length });
      }

      const parent = canvas.parentElement;
      if (parent) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = parent.clientWidth, h = parent.clientHeight;
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr; canvas.height = h * dpr;
          canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
        }
        canvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      renderWorld(canvas, agentsRef.current, outputs || [], data.approvals || [], cam, t, vsOnlyRef.current);
      frameRef.current = requestAnimationFrame(loop);
    }

    frameRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameRef.current);
  }, [outputs]);

  useEffect(() => {
    const h = () => { if (document.hidden) cancelAnimationFrame(frameRef.current); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);

  const handleClick = useCallback((e) => {
    if (dragRef.current.moved) return;
    const canvas = canvasRef.current;
    const rect   = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left, my = e.clientY - rect.top;
    const cam = camRef.current;
    let closest = null, closestDist = Infinity;
    for (const agent of agentsRef.current) {
      if (agent._gy == null) continue;
      const { sx, sy } = charScreenPos(agent._gx, agent._gy, cam);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < 44 * cam.zoom && d < closestDist) { closestDist = d; closest = agent; }
    }
    onSelectAgent?.(closest ? { ...closest._backendData, ...closest, _agentSim: closest } : null);
  }, [onSelectAgent]);

  const handleMouseDown = useCallback((e) => {
    dragRef.current = { dragging: true, lx: e.clientX, ly: e.clientY, moved: false };
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.lx, dy = e.clientY - dragRef.current.ly;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setCam(c => ({ ...c, x: c.x + dx, y: c.y + dy }));
    dragRef.current.lx = e.clientX; dragRef.current.ly = e.clientY;
  }, [setCam]);

  const handleMouseUp   = useCallback(() => { dragRef.current.dragging = false; }, []);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.93;
    setCam(c => ({ ...c, zoom: Math.max(0.3, Math.min(2.5, c.zoom * factor)) }));
  }, [setCam]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display:'block', cursor: dragRef.current?.dragging ? 'grabbing' : 'grab', touchAction:'none' }}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
    />
  );
}
