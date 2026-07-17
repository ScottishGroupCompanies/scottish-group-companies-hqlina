/**
 * HeroOfficeScene — single unified miniature office.
 *
 * Design principles:
 *  - ONE continuous floor (no per-station colored pads)
 *  - ONE back wall with windows and ceiling lights
 *  - Furniture is placed ON the floor, not inside boxes
 *  - Subtle brand accent strips under each major station, not full pads
 *  - Agents sit naturally at desks; hover label, click to inspect
 *  - One strong focal point: the central meeting table
 */

import { useMemo, useState } from 'react';
import { STATIONS, agentStationId, stationById } from './stations.js';
import { statusInfo } from '../lib/status.js';

const W = 1280;
const H = 720;

/* ── Reusable furniture atoms ─────────────────────────────────────────── */

function Plant({ x, y, scale = 1 }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="11" ry="3" fill="rgba(15,23,42,.10)" />
      <ellipse cx="0" cy="-1" rx="7" ry="2.4" fill="#5b4332" />
      <path d="M -3 -1 Q -7 -10 -2 -14 Q 0 -10 -1 -3 Z" fill="#16a34a" />
      <path d="M  3 -1 Q  7 -10 2 -14 Q 0 -10 1 -3 Z" fill="#22c55e" />
      <path d="M  0 -2 Q  0 -12 4 -16 Q 0 -10 0 -2 Z" fill="#15803d" opacity=".6" />
    </g>
  );
}

function DeskSingle({ x, y, color, label, w = 120 }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx={w/2} cy="44" rx={w/2 + 4} ry="5" fill="rgba(15,23,42,.18)" />
      {/* Desk top (slight isometric tilt) */}
      <path d={`M 0 0 L ${w} -6 L ${w} 32 L 0 38 Z`} fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.7" />
      {/* Desk front */}
      <path d={`M 0 38 L ${w} 32 L ${w} 42 L 0 48 Z`} fill="#cbd5e1" />
      {/* Monitor */}
      <rect x={w/2 - 16} y="-22" width="32" height="20" rx="2" fill="#1f2937" />
      <rect x={w/2 - 14} y="-20" width="28" height="16" rx="1" fill={color} />
      <rect x={w/2 - 14} y="-20" width="28" height="3" fill="rgba(255,255,255,.25)" />
      <text x={w/2} y="-9" textAnchor="middle" fontSize="3.6" fill="rgba(255,255,255,.92)" fontFamily="ui-monospace, monospace" fontWeight="700">
        {label.toUpperCase().slice(0,12)}
      </text>
      <rect x={w/2 - 4} y="-2" width="8" height="3" fill="#475569" />
      {/* Keyboard */}
      <rect x={w/2 - 22} y="10" width="44" height="6" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.4" />
      {/* Mouse */}
      <ellipse cx={w/2 + 30} cy="13" rx="3.5" ry="2" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.3" />
      {/* Coffee mug */}
      <g transform={`translate(${w - 12}, -3)`}>
        <rect x="-3" y="-5" width="6" height="7" rx="1" fill="#fff" stroke="#64748b" strokeWidth="0.4" />
        <ellipse cx="0" cy="-5" rx="3" ry="1" fill="#7c2d12" />
      </g>
    </g>
  );
}

function DeskPod({ x, y, color, label, cols = 2 }) {
  /* 2-column × 2-row pod. Each cell is a small desk+monitor. */
  const cellW = 90;
  const cellH = 60;
  const padX = 14;
  const padY = 14;
  const w = cols * cellW + (cols - 1) * padX;
  const h = 2 * cellH + padY;
  const tiles = [];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = c * (cellW + padX);
      const cy = r * (cellH + padY);
      tiles.push({ key: `${r}-${c}`, cx, cy });
    }
  }
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Soft shadow */}
      <ellipse cx={w/2} cy={h + 6} rx={w/2 + 8} ry="6" fill="rgba(15,23,42,.16)" />
      {/* Common rug accent strip under pod (not a box, just an accent) */}
      <rect x="-6" y="-6" width={w + 12} height={h + 12} rx="8" fill={color} opacity="0.06" />
      {tiles.map(t => (
        <g key={t.key} transform={`translate(${t.cx},${t.cy})`}>
          <ellipse cx={cellW/2} cy={cellH - 2} rx={cellW/2 + 2} ry="3" fill="rgba(15,23,42,.14)" />
          <path d={`M 0 0 L ${cellW} -4 L ${cellW} ${cellH - 8} L 0 ${cellH - 4} Z`} fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" />
          <path d={`M 0 ${cellH - 4} L ${cellW} ${cellH - 8} L ${cellW} ${cellH - 2} L 0 ${cellH + 2} Z`} fill="#cbd5e1" />
          <rect x={cellW/2 - 12} y={cellH - 26} width="24" height="14" rx="1.5" fill="#1f2937" />
          <rect x={cellW/2 - 10} y={cellH - 24} width="20" height="10" rx="1" fill={color} />
          <rect x={cellW/2 - 10} y={cellH - 24} width="20" height="2" fill="rgba(255,255,255,.22)" />
          <rect x={cellW/2 - 14} y={cellH - 12} width="28" height="4" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.3" />
        </g>
      ))}
      {/* Pod name plate (small, under pod) */}
      <g transform={`translate(0, ${h + 14})`}>
        <rect width={w} height="14" rx="3" fill={color} />
        <rect width="3" height="14" fill="rgba(0,0,0,.18)" />
        <text x="8" y="9" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">{label}</text>
      </g>
    </g>
  );
}

function ApprovalDesk({ x, y }) {
  /* Larger, central, with amber desk lamp and "AWAITING APPROVAL" plinth */
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="90" cy="58" rx="96" ry="6" fill="rgba(15,23,42,.18)" />
      <path d="M 0 0 L 180 -8 L 180 50 L 0 58 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.7" />
      <path d="M 0 58 L 180 50 L 180 60 L 0 68 Z" fill="#cbd5e1" />
      {/* Monitor */}
      <rect x="74" y="-30" width="36" height="22" rx="2" fill="#1f2937" />
      <rect x="76" y="-28" width="32" height="18" rx="1" fill="#f59e0b" />
      <text x="92" y="-15" textAnchor="middle" fontSize="3.6" fill="rgba(255,255,255,.95)" fontFamily="ui-monospace, monospace" fontWeight="700">REVIEW</text>
      <rect x="88" y="-8" width="8" height="4" fill="#475569" />
      {/* Amber desk lamp */}
      <g transform="translate(36, -2)">
        <rect x="-1" y="0" width="2" height="14" fill="#92400e" />
        <path d="M -8 -2 L 8 -2 L 6 6 L -6 6 Z" fill="#fbbf24" stroke="#b45309" strokeWidth="0.5" />
        {/* Lamp glow */}
        <ellipse cx="0" cy="8" rx="14" ry="6" fill="#fbbf24" opacity="0.18" />
      </g>
      {/* Stack of papers on the desk */}
      <g transform="translate(20, 28)">
        <rect x="0" y="0" width="22" height="3" fill="#fef3c7" stroke="#d97706" strokeWidth="0.3" />
        <rect x="2" y="-3" width="22" height="3" fill="#fef3c7" stroke="#d97706" strokeWidth="0.3" />
        <rect x="-1" y="-6" width="22" height="3" fill="#fef3c7" stroke="#d97706" strokeWidth="0.3" />
      </g>
      {/* Plinth */}
      <g transform="translate(0, 78)">
        <rect width="180" height="18" rx="4" fill="#f59e0b" />
        <rect width="4" height="18" fill="rgba(0,0,0,.18)" />
        <text x="10" y="8" fontSize="7.5" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">AWAITING APPROVAL</text>
        <text x="10" y="15" fontSize="5.5" fill="rgba(255,255,255,.85)" fontFamily="ui-sans-serif, system-ui">Human review required</text>
      </g>
    </g>
  );
}

function MeetingTable({ x, y }) {
  /* Round table with 4 chairs — center of room, focal point */
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Soft shadow */}
      <ellipse cx="60" cy="60" rx="62" ry="14" fill="rgba(15,23,42,.14)" />
      {/* Chairs (4) */}
      {[0, 1, 2, 3].map(i => {
        const angle = (i * 90) - 45;
        const r = 50;
        const cx = 60 + r * Math.cos(angle * Math.PI / 180);
        const cy = 32 + r * Math.sin(angle * Math.PI / 180);
        return (
          <g key={i} transform={`translate(${cx},${cy})`}>
            <ellipse cx="0" cy="0" rx="10" ry="6" fill="#475569" />
            <ellipse cx="0" cy="-1" rx="9" ry="5" fill="#64748b" />
            <rect x="-8" y="-1" width="16" height="3" rx="1" fill="#334155" />
          </g>
        );
      })}
      {/* Table */}
      <ellipse cx="60" cy="34" rx="56" ry="22" fill="#fef3c7" stroke="#b45309" strokeWidth="0.8" />
      <ellipse cx="60" cy="32" rx="48" ry="18" fill="none" stroke="rgba(180,83,9,.4)" strokeWidth="0.6" />
      {/* Coffee cup, plant, notebook */}
      <g transform="translate(40, 26)">
        <rect x="-2" y="-3" width="4" height="6" rx="1" fill="#fff" stroke="#64748b" strokeWidth="0.3" />
        <ellipse cx="0" cy="-3" rx="2" ry="0.8" fill="#7c2d12" />
      </g>
      <g transform="translate(78, 30)">
        <rect x="-4" y="-2" width="8" height="4" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="0.3" />
        <line x1="-3" y1="0" x2="3" y2="0" stroke="#94a3b8" strokeWidth="0.3" />
      </g>
      {/* Plaque */}
      <g transform="translate(0, 80)">
        <rect width="120" height="14" rx="3" fill="#475569" />
        <rect width="3" height="14" fill="rgba(0,0,0,.25)" />
        <text x="8" y="9" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Collaboration Table</text>
      </g>
    </g>
  );
}

function KanbanWall({ x, y }) {
  const columns = [
    { label: 'Inbox',  color: '#64748b' },
    { label: 'Ready',  color: '#3b82f6' },
    { label: 'Running',color: '#10b981' },
    { label: 'Review', color: '#f59e0b' },
    { label: 'Done',   color: '#22c55e' },
  ];
  const colW = 36;
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="92" cy="120" rx="98" ry="6" fill="rgba(15,23,42,.10)" />
      <rect x="0" y="0" width="184" height="118" rx="6" fill="#fff" stroke="#cbd5e1" strokeWidth="0.8" />
      <rect x="0" y="0" width="184" height="16" fill="#0f766e" rx="6" />
      <rect x="0" y="10" width="184" height="6" fill="#0f766e" />
      <text x="92" y="11" textAnchor="middle" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">KANBAN WALL · LIVE</text>
      {columns.map((c, i) => (
        <g key={c.label} transform={`translate(${6 + i * (colW - 2)}, 22)`}>
          <rect width={colW - 4} height="92" rx="2" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="0.5" />
          <rect width={colW - 4} height="6" rx="2" fill={c.color} />
          <text x={(colW - 4)/2} y="5" textAnchor="middle" fontSize="3.6" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">{c.label.toUpperCase()}</text>
          {[0,1,2].map(j => (
            <rect key={j} x="3" y={10 + j * 26} width={colW - 10} height="22" rx="1.5"
                  fill={['#fef08a','#bae6fd','#fbcfe8','#bbf7d0','#fde68a'][j + i]}
                  stroke="rgba(0,0,0,.18)" strokeWidth="0.3"
                  transform={`rotate(${[-2, 1, -1][j]} ${(colW-4)/2} 21)`} />
          ))}
        </g>
      ))}
      <g transform="translate(0, 124)">
        <rect width="184" height="14" rx="3" fill="#0f766e" />
        <rect width="3" height="14" fill="rgba(0,0,0,.25)" />
        <text x="8" y="9" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Kanban Wall</text>
      </g>
    </g>
  );
}

function ServerRack({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="60" cy="138" rx="62" ry="6" fill="rgba(15,23,42,.10)" />
      <path d="M 0 0 L 120 -12 L 120 130 L 0 142 Z" fill="#1f2937" stroke="#0f172a" strokeWidth="0.6" />
      <path d="M 0 142 L 120 130 L 120 138 L 0 150 Z" fill="#0f172a" opacity="0.6" />
      {[0,1,2,3,4,5,6].map(i => (
        <g key={i} transform={`translate(8, ${10 + i*18})`}>
          <rect x="0" y="0" width="104" height="14" fill="#0b1220" />
          <circle cx="6" cy="7" r="1.6" fill={i % 2 === 0 ? '#10b981' : '#f59e0b'}>
            {i % 2 === 0 && <animate attributeName="opacity" values="0.4;1;0.4" dur={`${2 + i * 0.2}s`} repeatCount="indefinite" />}
          </circle>
          <circle cx="14" cy="7" r="1.6" fill={i % 3 === 0 ? '#3b82f6' : '#374151'}>
            {i % 3 === 0 && <animate attributeName="opacity" values="0.3;1;0.3" dur={`${1.6 + i * 0.15}s`} repeatCount="indefinite" />}
          </circle>
          <rect x="22" y="3" width="78" height="8" fill="#1e293b" />
          <rect x="22" y="3" width="50" height="8" fill="#334155" />
        </g>
      ))}
      <g transform="translate(0, 158)">
        <rect width="120" height="14" rx="3" fill="#475569" />
        <rect width="3" height="14" fill="rgba(0,0,0,.25)" />
        <text x="8" y="9" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Automation Rack</text>
      </g>
    </g>
  );
}

function BrandRow({ x, y }) {
  /* One back-wall row with three small sign+desk combos. */
  const items = [
    { short: 'SWT', name: 'Window Film', color: '#0369a1' },
    { short: 'SHI', name: 'Home Improvements', color: '#b45309' },
    { short: 'SSG', name: 'Stained Glass', color: '#a855f7' },
  ];
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx="240" cy="50" rx="245" ry="5" fill="rgba(15,23,42,.10)" />
      {/* Subtle shared accent strip */}
      <rect x="-6" y="-4" width="492" height="50" rx="8" fill="#a855f7" opacity="0.05" />
      {items.map((it, i) => (
        <g key={it.short} transform={`translate(${i * 164}, 0)`}>
          {/* Wall sign */}
          <g transform="translate(0, -28)">
            <rect width="150" height="22" rx="3" fill={it.color} />
            <rect width="3" height="22" fill="rgba(0,0,0,.18)" />
            <text x="10" y="9" fontSize="7.5" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">{it.short} · {it.name.toUpperCase()}</text>
            <text x="10" y="17" fontSize="5.5" fill="rgba(255,255,255,.85)" fontFamily="ui-sans-serif, system-ui">{it.short === 'SSG' ? 'Studio · Church Restoration · Classes' : 'Brand station'}</text>
          </g>
          {/* Small desk + monitor */}
          <ellipse cx="75" cy="42" rx="78" ry="4" fill="rgba(15,23,42,.14)" />
          <path d="M 0 0 L 150 -4 L 150 30 L 0 34 Z" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" />
          <path d="M 0 34 L 150 30 L 150 38 L 0 42 Z" fill="#cbd5e1" />
          <rect x="62" y="-14" width="26" height="16" rx="1.5" fill="#1f2937" />
          <rect x="64" y="-12" width="22" height="12" rx="1" fill={it.color} />
          <rect x="64" y="-12" width="22" height="2" fill="rgba(255,255,255,.25)" />
          <rect x="72" y="2" width="6" height="3" fill="#475569" />
          <rect x="58" y="12" width="34" height="5" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.3" />
        </g>
      ))}
      <g transform="translate(0, 60)">
        <rect width="490" height="14" rx="3" fill="#a855f7" />
        <rect width="3" height="14" fill="rgba(0,0,0,.18)" />
        <text x="8" y="9" fontSize="7" fill="#fff" fontWeight="700" fontFamily="ui-sans-serif, system-ui">Brand Row · 5 agents across SWT, SHI, SSG</text>
      </g>
    </g>
  );
}

/* ── The agent character (integrated into furniture) ─────────────────── */

function HeroAgent({ agent, x, y, onClick, selected }) {
  const info = statusInfo(agent.current_status);
  const color = agent.color || '#64748b';
  const c = { ok: '#10b981', warn: '#f59e0b', danger: '#ef4444', info: '#3b82f6', neutral: '#94a3b8' }[info.color] || '#94a3b8';

  const isWorking = info.color === 'ok';
  const isWarn    = info.color === 'warn' || info.color === 'danger';

  return (
    <g
      transform={`translate(${x}, ${y})`}
      style={{ cursor: 'pointer' }}
      onClick={() => onClick?.(agent)}
      role="button"
      aria-label={`${agent.display_name} — ${info.label}`}
      tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(agent); } }}
    >
      {/* Invisible hit target — guarantees click area even if user clicks whitespace inside the agent */}
      <circle r="30" fill="rgba(0,0,0,0)" />

      {/* Shadow */}
      <ellipse cx="0" cy="22" rx="13" ry="3.5" fill="rgba(15,23,42,.20)" />

      {/* Halo (non-idle only) */}
      {info.color !== 'neutral' && (
        <circle
          r="26"
          fill={c}
          opacity="0.20"
          style={{
            transformOrigin: '0px 0px',
            animation: isWarn ? 'agent-halo-warn 1.6s ease-in-out infinite' : 'agent-halo-pulse 3.2s ease-in-out infinite',
          }}
        />
      )}

      <defs>
        <radialGradient id={`grad-${agent.profile_id || 'x'}`} cx="0.35" cy="0.30" r="0.85">
          <stop offset="0%" stopColor={shade(color, 35)} />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor={shade(color, -28)} />
        </radialGradient>
      </defs>

      {/* Body — slightly larger than before (15×16) */}
      <ellipse
        cx="0" cy="6" rx="15" ry="16"
        fill={`url(#grad-${agent.profile_id || 'x'})`}
        stroke="rgba(15,23,42,.25)" strokeWidth="0.6"
      />
      {/* Head */}
      <circle cx="0" cy="-14" r="10" fill="#fde7d3" stroke="rgba(15,23,42,.18)" strokeWidth="0.5" />
      <ellipse cx="-3" cy="-17" rx="3.2" ry="1.8" fill="rgba(255,255,255,.55)" />
      {/* Eyes */}
      <circle cx="-2.8" cy="-14" r="1" fill="#0f172a" />
      <circle cx="2.8" cy="-14" r="1" fill="#0f172a" />
      {/* Subtle smile */}
      <path d="M -2 -11 Q 0 -10 2 -11" stroke="#0f172a" strokeWidth="0.6" fill="none" opacity="0.55" />
      {/* Arms */}
      <ellipse cx="-14" cy="6" rx="3.5" ry="7" fill={shade(color, -15)} />
      <ellipse cx="14" cy="6" rx="3.5" ry="7" fill={shade(color, -15)} />

      {/* Status dot above head */}
      <g style={{ animation: isWorking ? 'agent-working-bob 2.6s ease-in-out infinite' : 'none' }}>
        <circle cx="0" cy="-29" r="5" fill={c} stroke="#fff" strokeWidth="1.6" />
        <text x="0" y="-26" textAnchor="middle" fontSize="6.5" fill="#fff" fontWeight="700"
          fontFamily="ui-sans-serif, sans-serif">{info.icon}</text>
      </g>

      {/* Selection ring */}
      {selected && (
        <circle r="26" fill="none" stroke="var(--accent, #4f46e5)" strokeWidth="2.5" />
      )}

      {/* Hover tooltip (CSS title) */}
      <title>{agent.display_name} · {agent.profile_id} · {info.label}</title>

      <style>{`
        @keyframes agent-halo-pulse {
          0%, 100% { opacity: .15; transform: scale(1); }
          50%      { opacity: .35; transform: scale(1.1); }
        }
        @keyframes agent-halo-warn {
          0%, 100% { opacity: .25; transform: scale(1); }
          50%      { opacity: .55; transform: scale(1.18); }
        }
        @keyframes agent-working-bob {
          0%, 100% { transform: translateY(0); }
          50%      { transform: translateY(-2px); }
        }
      `}</style>
    </g>
  );
}

function shade(hex, percent) {
  const h = hex.replace('#', '');
  const num = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  let r = (num >> 16) & 0xff, g = (num >> 8) & 0xff, b = num & 0xff;
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent) / 100;
  r = Math.round((t - r) * p) + r;
  g = Math.round((t - g) * p) + g;
  b = Math.round((t - b) * p) + b;
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

/* ── The unified hero scene ───────────────────────────────────────────── */

export default function HeroOfficeScene({ agents, onSelect, selectedProfileId }) {
  /* Group agents by station */
  const placement = useMemo(() => {
    const map = new Map();
    for (const s of STATIONS) map.set(s.id, []);
    for (const a of (agents || [])) {
      const sid = agentStationId(a.profile_id);
      const st = STATIONS.find(x => x.id === sid);
      if (!st || !st.seats.length) continue;
      const list = map.get(sid);
      const used = new Set(list.map(x => x.seatIndex));
      const free = st.seats.findIndex((_, i) => !used.has(i));
      if (free === -1) continue;
      list.push({ agent: a, seatIndex: free });
    }
    return map;
  }, [agents]);

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      background: 'linear-gradient(180deg, #eaf0fa 0%, #dde6f2 100%)',
      borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--border)',
      overflow: 'hidden',
      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.6), 0 8px 32px rgba(15,23,42,.10)',
    }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${W} / ${H}` }}
        role="img"
        aria-label="Miniature AI operations office — unified scene"
      >
        <defs>
          <linearGradient id="floor-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f3f6fb" />
            <stop offset="100%" stopColor="#dde6f2" />
          </linearGradient>
          <linearGradient id="back-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#e0e8f4" />
            <stop offset="100%" stopColor="#cfd9e8" />
          </linearGradient>
          <radialGradient id="ceiling-light" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="rgba(255,255,255,.85)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
        </defs>

        {/* Back wall with windows */}
        <rect x="0" y="0" width={W} height="120" fill="url(#back-wall)" />
        {/* Windows along the top */}
        {[80, 280, 480, 680, 880, 1080].map((wx, i) => (
          <g key={i}>
            <rect x={wx} y="20" width="120" height="80" rx="4" fill="#bae6fd" stroke="#cbd5e1" strokeWidth="1" />
            <line x1={wx + 60} y1="22" x2={wx + 60} y2="98" stroke="#cbd5e1" strokeWidth="0.8" />
            <line x1={wx} y1="60" x2={wx + 120} y2="60" stroke="#cbd5e1" strokeWidth="0.8" />
            {/* subtle sky gradient */}
            <rect x={wx + 2} y="22" width="56" height="36" fill="rgba(255,255,255,.35)" />
          </g>
        ))}

        {/* Wall baseboard line */}
        <line x1="0" y1="120" x2={W} y2="120" stroke="#94a3b8" strokeWidth="0.8" />

        {/* Continuous floor (no per-station boxes) */}
        <rect x="0" y="120" width={W} height={H - 120} fill="url(#floor-grad)" />

        {/* Subtle isometric floor grid */}
        <g opacity="0.10">
          {Array.from({ length: 10 }, (_, i) => (
            <line key={`h-${i}`} x1="0" y1={120 + i * 60} x2={W} y2={120 + i * 60}
                  stroke="#64748b" strokeWidth="0.4" strokeDasharray="2 8" />
          ))}
          {Array.from({ length: 22 }, (_, i) => (
            <line key={`v-${i}`} x1={i * 60} y1="120" x2={i * 60} y2={H}
                  stroke="#64748b" strokeWidth="0.4" strokeDasharray="2 8" />
          ))}
        </g>

        {/* Ceiling lights */}
        <ellipse cx="240" cy="20" rx="160" ry="14" fill="url(#ceiling-light)" />
        <ellipse cx="640" cy="20" rx="160" ry="14" fill="url(#ceiling-light)" />
        <ellipse cx="1040" cy="20" rx="160" ry="14" fill="url(#ceiling-light)" />

        {/* Glass partitions between rooms (low walls) */}
        <g opacity="0.55">
          {/* left section partition (top of front room) */}
          <line x1="40" y1="350" x2="1240" y2="350" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 4" />
          {/* mid partition */}
          <line x1="40" y1="550" x2="1240" y2="550" stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 4" />
        </g>

        {/* ─── Furniture placed on the floor ─── */}

        {/* Top row: Director · Content · Web Dev · Approval Desk · QA · PFW Pod */}
        <DeskSingle x={140} y={180} color="#2E6B30" label="DIRECTOR" />
        <DeskPod x={370} y={170} color="#7c3aed" label="CONTENT · SEO" cols={2} />
        <DeskSingle x={650} y={180} color="#1d4ed8" label="WEB DEV" w={130} />
        <ApprovalDesk x={810} y={210} />
        <DeskSingle x={1010} y={195} color="#0e7490" label="QA" w={130} />
        <DeskPod x={830} y={340} color="#be185d" label="PICTURE FRAMING" cols={2} />

        {/* Middle row: Meeting Table — focal point */}
        <MeetingTable x={560} y={300} />

        {/* Bottom row: Brand Row · Kanban · Server Rack */}
        <BrandRow x={140} y={420} />
        <KanbanWall x={680} y={500} />
        <ServerRack x={920} y={500} />

        {/* Plants for life */}
        <Plant x={50} y={190} scale="0.9" />
        <Plant x={50} y={420} scale="0.85" />
        <Plant x={1230} y={200} scale="0.85" />
        <Plant x={1230} y={420} scale="0.85" />
        <Plant x={420} y={500} scale="0.7" />
        <Plant x={670} y={420} scale="0.7" />

        {/* ─── Agents ─── */}
        {STATIONS.map(station => {
          const occupants = placement.get(station.id) || [];
          return occupants.map(({ agent, seatIndex }) => {
            const seat = station.seats[seatIndex];
            if (!seat) return null;
            return (
              <HeroAgent
                key={agent.profile_id}
                agent={agent}
                x={seat.x}
                y={seat.y}
                onClick={onSelect}
                selected={selectedProfileId === agent.profile_id}
              />
            );
          });
        })}
      </svg>
    </div>
  );
}