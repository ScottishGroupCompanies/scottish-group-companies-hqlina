/**
 * HQMapView.jsx — Phase E Full HQ interactive map.
 *
 * Renders the pre-rendered headquarters image with clickable zone hotspots.
 * Each hotspot reflects real backend state (active glow, agent/task counters).
 * No procedural characters drawn here — only overlay UI elements.
 */
import { useState } from 'react';
import { ROOMS, SSG_WORKFLOW } from './sceneManifest.js';

/* ── State → visual config ───────────────────────────────────────────── */
const STATE_STYLE = {
  idle:      { glow: 'rgba(100,116,139,.35)',  pulse: false, ring: '#334155' },
  working:   { glow: 'rgba(34,197,94,.45)',    pulse: true,  ring: '#22c55e' },
  success:   { glow: 'rgba(251,191,36,.40)',   pulse: false, ring: '#fbbf24' },
  attention: { glow: 'rgba(239,68,68,.40)',    pulse: true,  ring: '#ef4444' },
  waiting:   { glow: 'rgba(245,158,11,.40)',   pulse: true,  ring: '#f59e0b' },
  approved:  { glow: 'rgba(34,197,94,.35)',    pulse: false, ring: '#22c55e' },
  rejected:  { glow: 'rgba(239,68,68,.35)',    pulse: false, ring: '#ef4444' },
};

function getStateStyle(state) {
  return STATE_STYLE[state] || STATE_STYLE.idle;
}

/* ── Workflow pipeline strip ─────────────────────────────────────────── */
function WorkflowStrip({ roomStates, onSelectRoom, activeRoomId }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 0,
      background: 'rgba(5,11,24,.88)', backdropFilter: 'blur(8px)',
      borderRadius: 10, border: '1px solid rgba(255,255,255,.07)',
      padding: '8px 12px', overflow: 'hidden',
    }}>
      {SSG_WORKFLOW.map((rid, i) => {
        const room  = ROOMS[rid];
        const state = roomStates[rid] || 'idle';
        const ss    = getStateStyle(state);
        const isActive = rid === activeRoomId;
        return (
          <div key={rid} style={{ display: 'flex', alignItems: 'center' }}>
            <button
              onClick={() => onSelectRoom(rid)}
              style={{
                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3,
                padding: '6px 10px', borderRadius: 8, cursor: 'pointer',
                background: isActive ? `${room.color}22` : 'transparent',
                border: `1px solid ${isActive ? room.color : 'transparent'}`,
                transition: 'all .2s',
              }}
            >
              <span style={{ fontSize: 16 }}>{room.icon}</span>
              <span style={{ fontSize: 9, color: isActive ? room.color : '#475569',
                letterSpacing: '.06em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>
                {room.label}
              </span>
              <span style={{
                width: 6, height: 6, borderRadius: '50%',
                background: ss.ring,
                boxShadow: ss.pulse ? `0 0 6px ${ss.ring}` : 'none',
              }} />
            </button>
            {i < SSG_WORKFLOW.length - 1 && (
              <div style={{ width: 16, height: 1, background: '#1e3a5f', flexShrink: 0 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ── Hotspot button ──────────────────────────────────────────────────── */
function Hotspot({ room, state, counts, hovered, onHover, onClick }) {
  const ss     = getStateStyle(state);
  const { x, y, w, h } = room.hotspot;
  const isActive = state !== 'idle';

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => onHover(room.id)}
      onMouseLeave={() => onHover(null)}
      style={{
        position: 'absolute',
        left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`,
        cursor: 'pointer',
        borderRadius: 8,
        border: `2px solid ${hovered ? room.color : isActive ? ss.ring + '99' : 'transparent'}`,
        background: hovered ? `${room.color}22` : isActive ? ss.glow : 'transparent',
        transition: 'all .18s',
        boxShadow: (ss.pulse || hovered) ? `0 0 18px ${ss.ring}66` : 'none',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 3,
      }}
    >
      {/* Zone label — only on hover or when active */}
      {(hovered || isActive) && (
        <div style={{
          position: 'absolute', top: -28,
          background: 'rgba(5,11,24,.92)', backdropFilter: 'blur(6px)',
          border: `1px solid ${room.color}44`,
          borderRadius: 6, padding: '3px 9px', pointerEvents: 'none',
          whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 5,
        }}>
          <span style={{ fontSize: 12 }}>{room.icon}</span>
          <span style={{ fontSize: 10, fontWeight: 600, color: room.color }}>{room.label}</span>
          {isActive && counts?.active > 0 && (
            <span style={{
              fontSize: 9, background: room.color, color: '#000',
              borderRadius: 4, padding: '0 4px', fontWeight: 700,
            }}>
              {counts.active} working
            </span>
          )}
        </div>
      )}

      {/* Active pulse dot */}
      {isActive && (
        <div style={{
          width: 10, height: 10, borderRadius: '50%',
          background: ss.ring,
          boxShadow: `0 0 8px ${ss.ring}`,
        }} />
      )}
    </div>
  );
}

/* ── Stats bar ───────────────────────────────────────────────────────── */
function StatsBar({ summary }) {
  // Phase G.4: distinguish Total Primary / Active Primary / Nested Workers
  // "Agents" was ambiguous — 0 Active agents ≠ 0 Total agents
  const pills = [
    { label: 'Working',  value: summary?.working         ?? 0, color: '#22c55e' },
    { label: 'Approval', value: summary?.needsApproval   ?? 0, color: '#f59e0b' },
    { label: 'Blocked',  value: summary?.blocked         ?? 0, color: '#ef4444' },
    {
      label: 'Active',
      value: summary?.active_primary_agents
        ?? (summary?.working ?? 0),          // fallback: working = active proxy
      color: '#3b82f6',
      title: `${summary?.primary_agents ?? 0} total primary · ${summary?.nested_team_workers ?? 0} team workers`,
    },
  ];
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {pills.map(p => (
        <div key={p.label} style={{
          display: 'flex', alignItems: 'center', gap: 5,
          padding: '4px 10px', borderRadius: 6,
          background: 'rgba(5,11,24,.85)', border: `1px solid ${p.color}33`,
        }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: p.color }}>{p.value}</span>
          <span style={{ fontSize: 10, color: '#475569' }}>{p.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Main HQMapView ──────────────────────────────────────────────────── */
export default function HQMapView({ roomStates = {}, agentCounts = {}, summary = {}, onSelectRoom, activeRoomId }) {
  const [hovered, setHovered] = useState(null);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* Top bar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, flexShrink: 0,
        padding: '10px 16px',
        background: 'rgba(5,11,24,.95)', borderBottom: '1px solid rgba(255,255,255,.06)',
      }}>
        <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: '.14em',
          textTransform: 'uppercase', color: '#475569' }}>
          SGC HQ — Live Operations
        </div>
        <div style={{ flex: 1 }} />
        <StatsBar summary={summary} />
      </div>

      {/* Map + hotspot layer */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden', background: '#050b18' }}>
        {/* Background — real image or styled placeholder */}
        <MapBackground />

        {/* Hotspot overlays */}
        {Object.values(ROOMS).map(room => (
          <Hotspot
            key={room.id}
            room={room}
            state={roomStates[room.id] || 'idle'}
            counts={agentCounts[room.id]}
            hovered={hovered === room.id}
            onHover={setHovered}
            onClick={() => onSelectRoom(room.id)}
          />
        ))}
      </div>

      {/* Bottom workflow strip */}
      <div style={{
        display: 'flex', justifyContent: 'center', padding: '10px 16px', flexShrink: 0,
        background: 'rgba(5,11,24,.95)', borderTop: '1px solid rgba(255,255,255,.06)',
      }}>
        <WorkflowStrip roomStates={roomStates} onSelectRoom={onSelectRoom} activeRoomId={activeRoomId} />
      </div>
    </div>
  );
}

/* ── Map background (placeholder until real HQ image is dropped in) ──── */
function MapBackground() {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      {/* Styled isometric grid placeholder — replaced by real image */}
      {(errored || !loaded) && <IsometricPlaceholder />}
      <img
        src="/hq-scenes/full-hq/default.webp"
        alt="SGC Headquarters"
        onLoad={() => setLoaded(true)}
        onError={() => setErrored(true)}
        style={{
          position: 'absolute', inset: 0,
          width: '100%', height: '100%',
          objectFit: 'cover',
          opacity: loaded && !errored ? 1 : 0,
          transition: 'opacity .4s',
        }}
      />
    </div>
  );
}

/* ── Isometric grid placeholder (no assets needed) ──────────────────── */
function IsometricPlaceholder() {
  // Rooms laid out in a rough isometric grid for the placeholder
  const layout = [
    { id: 'director',        gx: 1, gy: 1 },
    { id: 'research',        gx: 3, gy: 1 },
    { id: 'writing',         gx: 5, gy: 1 },
    { id: 'image_studio',    gx: 7, gy: 1 },
    { id: 'qa',              gx: 9, gy: 1 },
    { id: 'approval',        gx: 11, gy: 1 },
    { id: 'publishing',      gx: 13, gy: 1 },
    { id: 'automation',      gx: 1,  gy: 4 },
    { id: 'troubleshooting', gx: 7,  gy: 4 },
  ];

  const TW = 96, TH = 54, COLS = 15, ROWS = 6;
  const W = COLS * TW * 0.5 + TW;
  const H = ROWS * TH + TH * 2;

  function isoXY(gx, gy) {
    const sx = (gx - gy) * TW * 0.5 + W * 0.5;
    const sy = (gx + gy) * TH * 0.5 + 40;
    return { sx, sy };
  }

  return (
    <div style={{
      position: 'absolute', inset: 0,
      background: 'radial-gradient(ellipse at 30% 20%, #0d1f3c 0%, #050b18 70%)',
      overflow: 'hidden',
    }}>
      <svg
        width="100%" height="100%"
        viewBox={`0 0 ${W} ${H}`}
        style={{ position: 'absolute', inset: 0 }}
      >
        {/* Floor tiles */}
        {Array.from({ length: ROWS }, (_, gy) =>
          Array.from({ length: COLS }, (_, gx) => {
            const { sx, sy } = isoXY(gx, gy);
            const pts = [
              `${sx},${sy - TH * 0.5}`,
              `${sx + TW * 0.5},${sy}`,
              `${sx},${sy + TH * 0.5}`,
              `${sx - TW * 0.5},${sy}`,
            ].join(' ');
            return (
              <polygon key={`${gx}-${gy}`} points={pts}
                fill="#0d1f3c" stroke="#1e3a5f" strokeWidth="0.5" />
            );
          })
        )}

        {/* Room blocks */}
        {layout.map(({ id, gx, gy }) => {
          const room = ROOMS[id];
          if (!room) return null;
          const { sx, sy } = isoXY(gx, gy);
          const pts = [
            `${sx},${sy - TH * 0.5 - 28}`,
            `${sx + TW * 0.5},${sy - 28}`,
            `${sx + TW * 0.5},${sy}`,
            `${sx},${sy + TH * 0.5}`,
            `${sx - TW * 0.5},${sy}`,
            `${sx - TW * 0.5},${sy - 28}`,
          ].join(' ');
          const wallR = [
            `${sx},${sy - TH * 0.5 - 28}`,
            `${sx + TW * 0.5},${sy - 28}`,
            `${sx + TW * 0.5},${sy}`,
            `${sx},${sy + TH * 0.5}`,
          ].join(' ');
          const wallL = [
            `${sx},${sy - TH * 0.5 - 28}`,
            `${sx - TW * 0.5},${sy - 28}`,
            `${sx - TW * 0.5},${sy}`,
            `${sx},${sy + TH * 0.5}`,
          ].join(' ');
          return (
            <g key={id}>
              <polygon points={wallL} fill={room.color + '18'} stroke={room.color + '44'} strokeWidth="1" />
              <polygon points={wallR} fill={room.color + '10'} stroke={room.color + '33'} strokeWidth="1" />
              <polygon points={pts}   fill={room.color + '08'} />
              <text x={sx} y={sy - 34} textAnchor="middle"
                fill={room.color} fontSize="14" style={{ userSelect: 'none' }}>
                {room.icon}
              </text>
              <text x={sx} y={sy - 14} textAnchor="middle"
                fill={room.color} fontSize="7" fontWeight="600"
                style={{ userSelect: 'none', letterSpacing: '.06em' }}>
                {room.label.toUpperCase()}
              </text>
            </g>
          );
        })}

        {/* Workflow arrows */}
        {SSG_WORKFLOW.slice(0, -1).map((rid, i) => {
          const curr = layout.find(l => l.id === rid);
          const next = layout.find(l => l.id === SSG_WORKFLOW[i + 1]);
          if (!curr || !next) return null;
          const a = isoXY(curr.gx, curr.gy);
          const b = isoXY(next.gx, next.gy);
          return (
            <line key={rid} x1={a.sx + TW * 0.5} y1={a.sy} x2={b.sx - TW * 0.5} y2={b.sy}
              stroke="#1e3a5f" strokeWidth="1.5" strokeDasharray="4 3" />
          );
        })}
      </svg>
    </div>
  );
}
