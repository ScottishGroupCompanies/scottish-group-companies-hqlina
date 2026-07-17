/**
 * MiniatureOffice — bright isometric miniature office drawn entirely in
 * inline SVG. No images, no canvas, no 3D libs. Agents are React-overlaid
 * as <StationAgent> components inside the SVG viewport.
 *
 * Design: axonometric (top-down at ~30°). Soft shadows under every piece
 * of furniture. Brand-tinted floor pads. Subtle plants. Working servers
 * have a 2.5s breathing LED.
 */
import { useMemo } from 'react';
import { STATIONS } from './stations.js';
import StationAgent from './StationAgent.jsx';
import { agentStationId } from './stations.js';

const SCENE_W = 1280;
const SCENE_H = 720;

/* Soft plant (drawn inline) */
function Plant({ x, y, scale = 1 }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="11" ry="3" fill="rgba(15,23,42,.10)" />
      <ellipse cx="0" cy="-1" rx="7" ry="2.4" fill="#5b4332" />
      <path d="M -3 -1 Q -7 -10 -2 -14 Q 0 -10 -1 -3 Z" fill="#16a34a" />
      <path d="M  3 -1 Q  7 -10 2 -14 Q 0 -10 1 -3 Z" fill="#22c55e" />
      <path d="M  0 -2 Q  0 -12 4 -16 Q 0 -10 0 -2 Z" fill="#15803d" opacity=".6" />
    </g>
  );
}

/* Single desk with monitor, keyboard and plant */
function Desk({ x, y, w = 110, h = 50, color = '#1D4ED8', label, sublabel, agentName }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Shadow under desk */}
      <ellipse cx={w/2} cy={h + 6} rx={w/2 - 5} ry="6" fill="rgba(15,23,42,.10)" />
      {/* Desk top — isometric plate (parallelogram) */}
      <path
        d={`M 0 0 L ${w} -10 L ${w} ${h - 10} L 0 ${h} Z`}
        fill="#f8fafc"
        stroke="#cbd5e1"
        strokeWidth="0.8"
      />
      {/* Desk front face (slight gradient) */}
      <path
        d={`M 0 ${h} L ${w} ${h - 10} L ${w} ${h + 8} L 0 ${h + 18} Z`}
        fill="url(#desk-front-grad)"
        opacity="0.6"
      />
      {/* Monitor stand */}
      <rect x={w/2 - 4} y={-8} width="8" height="8" fill="#475569" rx="1" />
      <rect x={w/2 - 12} y={-22} width="24" height="14" rx="1.5" fill="#1f2937" />
      <rect x={w/2 - 10} y={-20} width="20" height="10" rx="1" fill={color} />
      <rect x={w/2 - 10} y={-20} width="20" height="2" fill="rgba(255,255,255,.25)" />
      {/* Tiny screen label */}
      <text x={w/2} y={-13} textAnchor="middle" fontSize="3.4" fill="rgba(255,255,255,.9)" fontFamily="ui-monospace, monospace" fontWeight="700">
        {label.slice(0, 10).toUpperCase()}
      </text>
      {/* Keyboard */}
      <rect x={w/2 - 18} y={2} width="36" height="6" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.4" />
      <rect x={w/2 - 14} y={4} width="28" height="2" fill="#cbd5e1" />
      {/* Mouse */}
      <ellipse cx={w/2 + 22} cy={5} rx="3" ry="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.3" />
      {/* Coffee mug */}
      <g transform={`translate(${w - 14}, -4)`}>
        <rect x="-3" y="-5" width="6" height="7" rx="1" fill="#fff" stroke="#64748b" strokeWidth="0.4" />
        <ellipse cx="0" cy="-5" rx="3" ry="1" fill="#7c2d12" />
      </g>
      {/* Station label plaque */}
      <g transform={`translate(0, ${h + 20})`}>
        <rect x="0" y="0" width={w} height="22" rx="4" fill={color} />
        <rect x="0" y="0" width="4" height="22" fill="rgba(0,0,0,.18)" />
        <text x="10" y="9" fontSize="8.5" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">{label}</text>
        {sublabel && (
          <text x="10" y="18" fontSize="6.5" fill="rgba(255,255,255,.78)" fontFamily="ui-sans-serif, system-ui">{sublabel}</text>
        )}
      </g>
      {/* agentName plaque (if assigned) */}
      {agentName && (
        <g transform={`translate(${w + 6}, ${h + 4})`}>
          <rect x="0" y="0" width="78" height="14" rx="3" fill="#fff" stroke="#cbd5e1" strokeWidth="0.6" />
          <text x="6" y="9" fontSize="6.5" fill="#0f172a" fontWeight="600" fontFamily="ui-sans-serif, system-ui">{agentName}</text>
        </g>
      )}
    </g>
  );
}

/* Server rack — for the Automation station */
function ServerRack({ x, y }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="65" cy="100" rx="68" ry="6" fill="rgba(15,23,42,.10)" />
      {/* Cabinet */}
      <path d="M 0 0 L 130 -14 L 130 90 L 0 104 Z" fill="#1f2937" stroke="#0f172a" strokeWidth="0.6" />
      <path d="M 0 104 L 130 90 L 130 100 L 0 114 Z" fill="#0f172a" opacity="0.6" />
      {/* Server units */}
      {[0,1,2,3,4,5].map(i => (
        <g key={i} transform={`translate(8, ${10 + i*13})`}>
          <rect x="0" y="0" width="110" height="9" fill="#0b1220" />
          {/* LED indicators */}
          <circle cx="6" cy="4.5" r="1.5" fill={i % 2 === 0 ? '#10b981' : '#f59e0b'}>
            {i % 2 === 0 && (
              <animate attributeName="opacity" values="0.4;1;0.4" dur={`${2 + i * 0.2}s`} repeatCount="indefinite" />
            )}
          </circle>
          <circle cx="14" cy="4.5" r="1.5" fill={i % 3 === 0 ? '#3b82f6' : '#374151'}>
            {i % 3 === 0 && (
              <animate attributeName="opacity" values="0.3;1;0.3" dur={`${1.6 + i * 0.15}s`} repeatCount="indefinite" />
            )}
          </circle>
          <rect x="22" y="2" width="80" height="5" fill="#1e293b" />
          <rect x="22" y="2" width="55" height="5" fill="#334155" />
        </g>
      ))}
      {/* Label */}
      <g transform="translate(0, 122)">
        <rect width="130" height="22" rx="4" fill="#475569" />
        <rect width="4" height="22" fill="rgba(0,0,0,.25)" />
        <text x="10" y="9" fontSize="8.5" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Automation Rack</text>
        <text x="10" y="18" fontSize="6.5" fill="rgba(255,255,255,.78)" fontFamily="ui-sans-serif, system-ui">Cron jobs · agents</text>
      </g>
    </g>
  );
}

/* Kanban wall — colored sticky notes */
function KanbanWall({ x, y }) {
  const columns = [
    { label: 'Inbox',  color: '#64748b' },
    { label: 'Ready',  color: '#3b82f6' },
    { label: 'Running',color: '#10b981' },
    { label: 'Review', color: '#f59e0b' },
    { label: 'Done',   color: '#22c55e' },
  ];
  return (
    <g transform={`translate(${x}, ${y})`}>
      <ellipse cx="60" cy="105" rx="65" ry="5" fill="rgba(15,23,42,.10)" />
      {/* Board */}
      <rect x="0" y="0" width="120" height="100" rx="6" fill="#fff" stroke="#cbd5e1" strokeWidth="0.8" />
      <rect x="0" y="0" width="120" height="14" fill="#0f766e" rx="6" />
      <rect x="0" y="8" width="120" height="6" fill="#0f766e" />
      <text x="60" y="10" textAnchor="middle" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">KANBAN WALL · LIVE</text>
      {/* Columns */}
      {columns.map((c, i) => (
        <g key={c.label} transform={`translate(${6 + i * 23}, 20)`}>
          <rect width="20" height="76" rx="3" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="0.6" />
          <rect width="20" height="6" rx="3" fill={c.color} />
          <text x="10" y="5" textAnchor="middle" fontSize="3.6" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">{c.label.toUpperCase()}</text>
          {/* 3 stickies */}
          {[0,1,2].map(j => (
            <rect key={j} x="2" y={10 + j * 22} width="16" height="18" rx="1.5"
                  fill={['#fef08a','#bae6fd','#fbcfe8','#bbf7d0','#fde68a'][j + i]}
                  stroke="rgba(0,0,0,.18)" strokeWidth="0.4"
                  transform={`rotate(${[-2, 1, -1][j]} 10 19)`} />
          ))}
        </g>
      ))}
      {/* Plaque */}
      <g transform="translate(0, 110)">
        <rect width="120" height="22" rx="4" fill="#0f766e" />
        <rect width="4" height="22" fill="rgba(0,0,0,.25)" />
        <text x="10" y="9" fontSize="8.5" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Kanban Wall</text>
        <text x="10" y="18" fontSize="6.5" fill="rgba(255,255,255,.78)" fontFamily="ui-sans-serif, system-ui">Status board · live</text>
      </g>
    </g>
  );
}

/* Floor pad — colored zone for each station cluster */
function FloorPad({ x, y, w, h, color, opacity = 0.07 }) {
  return (
    <g>
      <rect
        x={x} y={y} width={w} height={h}
        rx="14"
        fill={color}
        opacity={opacity}
      />
      <rect
        x={x} y={y} width={w} height={h}
        rx="14"
        fill="none"
        stroke={color}
        strokeOpacity="0.25"
        strokeWidth="1"
      />
    </g>
  );
}

export default function MiniatureOffice({ agents, onSelectAgent, selectedProfileId }) {
  /* Group agents by station + seat assignment */
  const placement = useMemo(() => {
    const map = new Map(); // station_id -> [{ agent, seat }]
    for (const station of STATIONS) map.set(station.id, []);
    for (const a of (agents || [])) {
      const sid = agentStationId(a.profile_id);
      const station = STATIONS.find(s => s.id === sid);
      if (!station || !station.seats.length) continue;
      const list = map.get(sid);
      // First free seat
      const used = new Set(list.map(x => x.seatIndex));
      const free = station.seats.findIndex((_, i) => !used.has(i));
      if (free === -1) continue;
      list.push({ agent: a, seatIndex: free });
    }
    return map;
  }, [agents]);

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      background: 'linear-gradient(180deg, #f0f4fa 0%, #e7eef8 100%)',
      borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--border)',
      overflow: 'hidden',
      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.6), 0 4px 24px rgba(15,23,42,.08)',
    }}>
      <svg
        viewBox={`0 0 ${SCENE_W} ${SCENE_H}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${SCENE_W} / ${SCENE_H}` }}
        role="img"
        aria-label="Miniature AI office workspace"
      >
        <defs>
          <linearGradient id="floor-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f7f9fc" />
            <stop offset="100%" stopColor="#e6ecf4" />
          </linearGradient>
          <linearGradient id="desk-front-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <radialGradient id="ceiling-light" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="rgba(255,255,255,.95)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <filter id="soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="3" />
            <feOffset dx="0" dy="3" result="off" />
            <feComponentTransfer><feFuncA type="linear" slope="0.18" /></feComponentTransfer>
            <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="screen-glow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(255,255,255,.35)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>

        {/* Floor */}
        <rect width={SCENE_W} height={SCENE_H} fill="url(#floor-grad)" />
        {/* Floor grid (subtle) */}
        <g opacity="0.18">
          {Array.from({ length: 12 }, (_, i) => (
            <line key={`h-${i}`} x1="0" y1={i * 60 + 30} x2={SCENE_W} y2={i * 60 + 30}
                  stroke="#94a3b8" strokeWidth="0.4" strokeDasharray="2 6" />
          ))}
          {Array.from({ length: 22 }, (_, i) => (
            <line key={`v-${i}`} x1={i * 60 + 30} y1="0" x2={i * 60 + 30} y2={SCENE_H}
                  stroke="#94a3b8" strokeWidth="0.4" strokeDasharray="2 6" />
          ))}
        </g>

        {/* Background wall (back) */}
        <rect x="0" y="0" width={SCENE_W} height="80" fill="#eaf0f8" />
        <rect x="0" y="78" width={SCENE_W} height="2" fill="#cbd5e1" />

        {/* Ceiling lights (soft pools of brightness) */}
        <ellipse cx="280" cy="20" rx="120" ry="14" fill="url(#ceiling-light)" />
        <ellipse cx="650" cy="20" rx="140" ry="14" fill="url(#ceiling-light)" />
        <ellipse cx="1030" cy="20" rx="120" ry="14" fill="url(#ceiling-light)" />

        {/* Glass partition walls between rows */}
        <g opacity="0.45">
          <line x1="40" y1="340" x2={SCENE_W - 40} y2="340" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="3 4" />
          <line x1="40" y1="540" x2={SCENE_W - 40} y2="540" stroke="#94a3b8" strokeWidth="0.8" strokeDasharray="3 4" />
        </g>

        {/* Floor pads (subtle brand tints under each station) */}
        <FloorPad x={50}  y={120}  w={420} h={210} color="#2E6B30" />
        <FloorPad x={380} y={120}  w={300} h={210} color="#7c3aed" />
        <FloorPad x={630} y={120}  w={300} h={210} color="#1d4ed8" />
        <FloorPad x={880} y={120}  w={300} h={210} color="#f59e0b" />
        <FloorPad x={50}  y={360}  w={420} h={210} color="#0e7490" />
        <FloorPad x={380} y={360}  w={420} h={210} color="#10b981" />
        <FloorPad x={760} y={360}  w={420} h={210} color="#be185d" />
        <FloorPad x={50}  y={580}  w={350} h={130} color="#a855f7" />
        <FloorPad x={380} y={580}  w={300} h={130} color="#0369a1" />
        <FloorPad x={630} y={580}  w={300} h={130} color="#475569" />
        <FloorPad x={900} y={580}  w={300} h={130} color="#0f766e" />

        {/* === Stations === */}

        {/* Director */}
        <Desk x={80} y={130} w={160} h={56} color="#2E6B30" label="DIRECTOR" sublabel="Orchestrator" />

        {/* Content & SEO */}
        <Desk x={420} y={130} w={160} h={56} color="#7c3aed" label="CONTENT · SEO" sublabel="Brand team" />

        {/* Web Dev */}
        <Desk x={670} y={130} w={160} h={56} color="#1d4ed8" label="WEB DEV" sublabel="Implementation" />

        {/* Approval Desk */}
        <Desk x={920} y={130} w={170} h={56} color="#f59e0b" label="APPROVAL DESK" sublabel="Human review" />

        {/* QA Review */}
        <Desk x={100} y={390} w={170} h={56} color="#0e7490" label="QA REVIEW" sublabel="Verification" />

        {/* Publishing & Delivery */}
        <Desk x={420} y={390} w={160} h={56} color="#10b981" label="PUBLISHING" sublabel="Delivery & print" />

        {/* PFW pod — 4 desks in a row */}
        <Desk x={780} y={370} w={130} h={50} color="#be185d" label="PFW · A" sublabel="SEO" />
        <Desk x={930} y={370} w={130} h={50} color="#be185d" label="PFW · B" sublabel="Hero images" />
        <Desk x={780} y={450} w={130} h={50} color="#be185d" label="PFW · C" sublabel="FB · IG" />
        <Desk x={930} y={450} w={130} h={50} color="#be185d" label="PFW · D" sublabel="Video · Pin" />

        {/* Window Film + Home Improvements */}
        <Desk x={100} y={600} w={120} h={48} color="#0369a1" label="WINDOW FILM" sublabel="SWT" />
        <Desk x={250} y={600} w={120} h={48} color="#b45309" label="HOME IMPROV." sublabel="SHI" />

        {/* SSG Studio */}
        <Desk x={420} y={600} w={220} h={50} color="#a855f7" label="STAINED GLASS STUDIO" sublabel="SSG · Church · Classes" />

        {/* Server rack + Kanban */}
        <ServerRack x={680} y={590} />
        <KanbanWall x={900} y={600} />

        {/* Plants for life */}
        <Plant x={50} y={370} scale="0.9" />
        <Plant x={415} y={370} scale="0.85" />
        <Plant x={665} y={370} scale="0.85" />
        <Plant x={915} y={370} scale="0.85" />
        <Plant x={50} y={580} scale="0.8" />
        <Plant x={380} y={580} scale="0.8" />
        <Plant x={655} y={580} scale="0.85" />
        <Plant x={880} y={580} scale="0.85" />
        <Plant x={1210} y={580} scale="0.85" />

        {/* === Agents === */}
        {STATIONS.map(station => {
          const occupants = placement.get(station.id) || [];
          return occupants.map(({ agent, seatIndex }) => {
            const seat = station.seats[seatIndex];
            if (!seat) return null;
            return (
              <StationAgent
                key={agent.profile_id}
                agent={agent}
                x={seat.x}
                y={seat.y}
                facing={seat.facing}
                onClick={onSelectAgent}
                selected={selectedProfileId === agent.profile_id}
              />
            );
          });
        })}
      </svg>
    </div>
  );
}