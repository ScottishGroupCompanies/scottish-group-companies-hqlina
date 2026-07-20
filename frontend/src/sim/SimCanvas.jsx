/**
 * SimCanvas.jsx — The living isometric HQ canvas.
 *
 * Manages:
 *   - requestAnimationFrame render loop
 *   - agent state machine (idle / walking / working / waiting / blocked / success)
 *   - pathfinding + position interpolation between waypoints
 *   - camera pan (drag) + zoom (wheel)
 *   - click detection → agent selection
 *   - live backend polling via useMissionData
 *
 * Phase 2: stand-in sprites (colored body shapes + halo rings).
 * Phase 3: replaced with pre-rendered Blender sprite sheets.
 */
import { useRef, useEffect, useCallback, useState } from 'react';
import { renderWorld } from './IsoRenderer.js';
import { charScreenPos, TILE_W, TILE_H } from './isoMath.js';
import { AGENT_HOME, WORKER_HOME, resolveTargetStation } from './stationMap.js';
import { findPath } from './pathfinding.js';
import { GRID, GRID_W, GRID_H } from './floorPlan.js';

const WALK_SPEED = 3.2; // tiles per second

function buildAgentRoster(primaryAgents, ssgTeam, pfwTeam) {
  const roster = [];

  // Primary agents
  for (const [id, home] of Object.entries(AGENT_HOME)) {
    const backendAgent = primaryAgents?.find(a => a.profile_id === id);
    if (!backendAgent && !home) continue;
    const status = (backendAgent?.current_status || 'IDLE').toLowerCase();
    roster.push({
      id,
      display_name: home.label || id,
      initials: home.initials,
      color: home.color,
      status: status === 'working' ? 'working' : status === 'needs_approval' ? 'waiting_approval' : status === 'blocked' ? 'blocked' : status === 'failed' ? 'failed' : 'idle',
      current_task_title: backendAgent?.current_task_title,
      current_task_type:  backendAgent?.current_task_type,
      _homeGx: home.gx, _homeGy: home.gy,
      _gx: home.gx, _gy: home.gy,
      _fx: home.gx, _fy: home.gy,
      _path: [], _t: 0,
      _walking: false,
      _backendData: backendAgent,
      _isWorker: false,
    });
  }

  // SSG pipeline workers
  const ssgWorkers = ssgTeam?.workers || [];
  for (const [id, home] of Object.entries(WORKER_HOME)) {
    if (!id.startsWith('ssg-classes-')) continue;
    const w = ssgWorkers.find(w => w.id === id);
    if (!w && !home) continue;
    const status = (w?.status || 'idle').toLowerCase();
    roster.push({
      id,
      display_name: w?.display_name || id,
      initials: home.initials,
      color: home.color,
      status,
      current_article: ssgTeam?.current_article,
      current_stage:   w?.current_stage,
      _homeGx: home.gx, _homeGy: home.gy,
      _gx: home.gx, _gy: home.gy,
      _fx: home.gx, _fy: home.gy,
      _path: [], _t: 0,
      _walking: false,
      _backendData: w,
      _isWorker: true,
    });
  }

  // PFW workers
  const pfwWorkers = pfwTeam?.workers || [];
  for (const [id, home] of Object.entries(WORKER_HOME)) {
    if (!id.startsWith('pfwks-')) continue;
    const w = pfwWorkers.find(w => w.id === id);
    if (!w && !home) continue;
    const status = (w?.status || 'idle').toLowerCase();
    roster.push({
      id,
      display_name: w?.display_name || id,
      initials: home.initials,
      color: home.color,
      status: status === 'blocked' ? 'blocked' : status,
      _homeGx: home.gx, _homeGy: home.gy,
      _gx: home.gx, _gy: home.gy,
      _fx: home.gx, _fy: home.gy,
      _path: [], _t: 0,
      _walking: false,
      _backendData: w,
      _isWorker: true,
    });
  }

  return roster;
}

/** Resolve where an agent should be standing right now */
function resolveTarget(agent) {
  const target = resolveTargetStation(
    agent.id,
    agent.status,
    agent.current_stage || '',
    agent.current_task_type || ''
  );
  return target || { gx: agent._homeGx, gy: agent._homeGy };
}

export default function SimCanvas({ data, onSelectAgent, cam, setCam }) {
  const canvasRef  = useRef(null);
  const agentsRef  = useRef([]);   // mutable agent state (not React state — update per frame)
  const camRef     = useRef(cam);
  const dragRef    = useRef({ dragging: false, lx: 0, ly: 0 });
  const frameRef   = useRef(null);
  const lastTimeRef = useRef(null);

  // Keep camRef synced with prop
  useEffect(() => { camRef.current = cam; }, [cam]);

  // Rebuild roster when backend data changes
  const { primaryAgents, ssgTeam, pfwTeam, outputs } = data;
  useEffect(() => {
    const newRoster = buildAgentRoster(primaryAgents, ssgTeam, pfwTeam);
    // Preserve existing positions so agents don't teleport on data refresh
    const existing = Object.fromEntries(agentsRef.current.map(a => [a.id, a]));
    agentsRef.current = newRoster.map(agent => {
      const prev = existing[agent.id];
      if (prev) {
        return {
          ...agent,
          _gx: prev._gx, _gy: prev._gy,
          _fx: prev._fx, _fy: prev._fy,
          _path: prev._path, _t: prev._t,
          _walking: prev._walking,
        };
      }
      return agent;
    });
  }, [primaryAgents, ssgTeam, pfwTeam]);

  // Animation loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    function loop(timestamp) {
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const dt = Math.min((timestamp - lastTimeRef.current) / 1000, 0.1); // cap at 100ms
      lastTimeRef.current = timestamp;
      const t = timestamp / 1000;
      const cam = camRef.current;

      // Update agents: pathfind → walk
      for (const agent of agentsRef.current) {
        const target = resolveTarget(agent);

        // If we have no path or target changed, compute new path
        if (!agent._path.length) {
          const tGx = target.gx; const tGy = target.gy;
          if (Math.round(agent._fx) !== tGx || Math.round(agent._fy) !== tGy) {
            const path = findPath(Math.round(agent._fx), Math.round(agent._fy), tGx, tGy);
            agent._path = path;
            agent._walking = path.length > 0;
          } else {
            agent._walking = false;
          }
        }

        // Follow path
        if (agent._path.length > 0) {
          const next = agent._path[0];
          const dx = next.gx - agent._fx;
          const dy = next.gy - agent._fy;
          const dist = Math.sqrt(dx*dx + dy*dy);
          const step = WALK_SPEED * dt;
          if (step >= dist) {
            agent._fx = next.gx;
            agent._fy = next.gy;
            agent._path.shift();
            agent._walking = agent._path.length > 0;
          } else {
            agent._fx += (dx / dist) * step;
            agent._fy += (dy / dist) * step;
          }
          agent._gx = agent._fx;
          agent._gy = agent._fy;
        }
      }

      // Resize canvas to container
      const parent = canvas.parentElement;
      if (parent) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = parent.clientWidth; const h = parent.clientHeight;
        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr; canvas.height = h * dpr;
          canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
          ctx => ctx.scale(dpr, dpr);
        }
        const ctx = canvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }

      renderWorld(canvas, agentsRef.current, outputs || [], data.approvals || [], cam, t);
      frameRef.current = requestAnimationFrame(loop);
    }

    frameRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frameRef.current);
  }, [outputs]);

  // Pause when tab hidden
  useEffect(() => {
    const handle = () => {
      if (document.hidden) cancelAnimationFrame(frameRef.current);
    };
    document.addEventListener('visibilitychange', handle);
    return () => document.removeEventListener('visibilitychange', handle);
  }, []);

  // Click → select agent
  const handleClick = useCallback((e) => {
    if (dragRef.current.moved) return; // was a drag, not a click
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const cam = camRef.current;

    let closest = null; let closestDist = Infinity;
    for (const agent of agentsRef.current) {
      if (agent._gy === undefined) continue;
      const { sx, sy } = charScreenPos(agent._gx, agent._gy, cam);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < 40 * cam.zoom && d < closestDist) { closestDist = d; closest = agent; }
    }
    onSelectAgent?.(closest ? { ...closest._backendData, ...closest, _agentSim: closest } : null);
  }, [onSelectAgent]);

  // Drag to pan
  const handleMouseDown = useCallback((e) => {
    dragRef.current = { dragging: true, lx: e.clientX, ly: e.clientY, moved: false };
  }, []);

  const handleMouseMove = useCallback((e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.lx;
    const dy = e.clientY - dragRef.current.ly;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragRef.current.moved = true;
    setCam(c => ({ ...c, x: c.x + dx, y: c.y + dy }));
    dragRef.current.lx = e.clientX; dragRef.current.ly = e.clientY;
  }, [setCam]);

  const handleMouseUp = useCallback(() => { dragRef.current.dragging = false; }, []);

  // Scroll to zoom
  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.08 : 0.93;
    setCam(c => ({ ...c, zoom: Math.max(0.3, Math.min(2.5, c.zoom * factor)) }));
  }, [setCam]);

  return (
    <canvas
      ref={canvasRef}
      style={{ display: 'block', cursor: dragRef.current?.dragging ? 'grabbing' : 'grab', touchAction: 'none' }}
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
    />
  );
}
