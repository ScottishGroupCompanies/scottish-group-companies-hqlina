/**
 * WorkflowTransition.jsx — Phase E stage-change animation.
 *
 * When the active workflow stage changes:
 *  1. highlights the destination room hotspot
 *  2. pulses a progress line in the workflow strip
 *  3. fades out after DURATION ms
 *
 * Used by HQSceneView to decorate the map between stage transitions.
 * Pure visual — no side effects, no data writes.
 */
import { useEffect, useState, useRef } from 'react';
import { ROOMS, SSG_WORKFLOW } from './sceneManifest.js';

const DURATION = 2200; // ms the transition stays visible

export function useWorkflowTransition(activeRoomId) {
  const [transitioning, setTransitioning] = useState(false);
  const [fromRoom, setFromRoom]           = useState(null);
  const [toRoom, setToRoom]               = useState(null);
  const prevRoom = useRef(null);
  const timer    = useRef(null);

  useEffect(() => {
    if (!activeRoomId || activeRoomId === prevRoom.current) return;
    if (prevRoom.current) {
      setFromRoom(prevRoom.current);
      setToRoom(activeRoomId);
      setTransitioning(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        setTransitioning(false);
        setFromRoom(null);
        setToRoom(null);
      }, DURATION);
    }
    prevRoom.current = activeRoomId;
    return () => clearTimeout(timer.current);
  }, [activeRoomId]);

  return { transitioning, fromRoom, toRoom };
}

/* ── Overlay drawn on top of the HQ map during a transition ───────────── */
export function TransitionOverlay({ fromRoom, toRoom, visible }) {
  if (!visible || !fromRoom || !toRoom) return null;

  const from = ROOMS[fromRoom];
  const to   = ROOMS[toRoom];
  if (!from || !to) return null;

  const fromHs = from.hotspot;
  const toHs   = to.hotspot;

  // SVG line from center of source hotspot to center of dest hotspot
  const x1 = fromHs.x + fromHs.w / 2;
  const y1 = fromHs.y + fromHs.h / 2;
  const x2 = toHs.x  + toHs.w  / 2;
  const y2 = toHs.y  + toHs.h  / 2;

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      style={{
        position: 'absolute', inset: 0,
        width: '100%', height: '100%',
        pointerEvents: 'none', zIndex: 20,
      }}
    >
      <defs>
        <marker id="arrowhead" markerWidth="6" markerHeight="4" refX="5" refY="2" orient="auto">
          <polygon points="0 0, 6 2, 0 4" fill={to.color} />
        </marker>
        <filter id="glow">
          <feGaussianBlur stdDeviation="0.8" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* Animated transition line */}
      <line
        x1={`${x1}%`} y1={`${y1}%`}
        x2={`${x2}%`} y2={`${y2}%`}
        stroke={to.color}
        strokeWidth="0.4"
        strokeDasharray="3 1.5"
        markerEnd="url(#arrowhead)"
        filter="url(#glow)"
        opacity="0.9"
        style={{
          animation: `dash-march 0.6s linear infinite`,
        }}
      />

      {/* Destination highlight */}
      <rect
        x={`${toHs.x}%`} y={`${toHs.y}%`}
        width={`${toHs.w}%`} height={`${toHs.h}%`}
        fill={`${to.color}22`}
        stroke={to.color}
        strokeWidth="0.5"
        rx="0.8"
        style={{ animation: 'pulse-ring 0.7s ease-in-out infinite alternate' }}
      />

      <style>{`
        @keyframes dash-march {
          to { stroke-dashoffset: -9; }
        }
        @keyframes pulse-ring {
          from { opacity: 0.6; }
          to   { opacity: 1;   }
        }
      `}</style>
    </svg>
  );
}
