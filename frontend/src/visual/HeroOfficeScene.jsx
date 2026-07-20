/**
 * HeroOfficeScene — premium SVG isometric-style AI operations center.
 *
 * Viewport: 1400 × 800.  One continuous floor.  12 functional zones.
 * 16 real agents placed at distinct seats.  Task cards driven by live data.
 * No placeholder data, no fake movement.
 */

import { useMemo } from 'react';
import { STATIONS, currentStationForTask } from './stations.js';
import { statusInfo } from '../lib/status.js';

const W = 1400;
const H = 800;

/* ── Color palette ──────────────────────────────────────────────────── */
const FLOOR   = '#eef1f8';
const FLOOR2  = '#e2e8f2';
const WALL    = '#d8e0ee';
const WALL2   = '#c4cedf';
const DESK_TOP   = '#f7f9fc';
const DESK_FRONT = '#dde4ef';
const MONITOR_BG = '#111827';

/* ── Shared SVG helpers ─────────────────────────────────────────────── */

/** Isometric desk: top face + front face + monitor + keyboard */
function Desk({ x, y, w = 100, h = 36, color = '#4f46e5', label = '', showLamp = false }) {
  const tw = w; const th = 10; // top thickness
  const dh = 14; // front face height
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Shadow */}
      <ellipse cx={tw / 2} cy={th + dh + 8} rx={tw / 2 + 6} ry={5} fill="rgba(15,23,42,.14)" />
      {/* Desk top */}
      <path d={`M0,${th} L${tw},0 L${tw},${th} L0,${th * 2} Z`} fill={DESK_TOP} stroke={DESK_FRONT} strokeWidth={0.5} />
      {/* Desk front face */}
      <path d={`M0,${th * 2} L${tw},${th} L${tw},${th + dh} L0,${th * 2 + dh} Z`} fill={DESK_FRONT} stroke={DESK_FRONT} strokeWidth={0.3} />
      {/* Monitor stand */}
      <rect x={tw / 2 - 3} y={-3} width={6} height={4} rx={1} fill="#64748b" />
      {/* Monitor */}
      <rect x={tw / 2 - 22} y={-26} width={44} height={28} rx={2.5} fill={MONITOR_BG} stroke="rgba(0,0,0,.3)" strokeWidth={0.6} />
      <rect x={tw / 2 - 20} y={-24} width={40} height={22} rx={1.5} fill={color} />
      <rect x={tw / 2 - 20} y={-24} width={40} height={4} fill="rgba(255,255,255,.18)" />
      {label && (
        <text x={tw / 2} y={-11} textAnchor="middle" fontSize={5} fill="rgba(255,255,255,.9)"
              fontFamily="ui-monospace,monospace" fontWeight={700} letterSpacing={0.5}>
          {label.toUpperCase().slice(0, 14)}
        </text>
      )}
      {/* Keyboard */}
      <rect x={tw / 2 - 18} y={th - 2} width={36} height={5} rx={1} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={0.3} />
      {/* Mouse */}
      <ellipse cx={tw / 2 + 24} cy={th + 1} rx={3.5} ry={2.2} fill="#e2e8f0" stroke="#94a3b8" strokeWidth={0.3} />
      {/* Lamp (optional) */}
      {showLamp && (
        <g transform={`translate(${tw - 8}, ${th - 6})`}>
          <rect x={-0.8} y={-12} width={1.6} height={12} fill="#92400e" />
          <path d="M-6,-14 L6,-14 L4,-8 L-4,-8 Z" fill="#fbbf24" />
          <ellipse cx={0} cy={-7} rx={8} ry={3} fill="#fbbf24" opacity={0.22} />
        </g>
      )}
    </g>
  );
}

/** A pair of back-to-back desks (2-person pod) */
function DeskPod({ x, y, color, label, count = 2 }) {
  const dw = 88;
  const gap = 16;
  const total = count * dw + (count - 1) * gap;
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Subtle zone accent */}
      <rect x={-8} y={-10} width={total + 16} height={70} rx={8} fill={color} opacity={0.06} />
      {Array.from({ length: count }).map((_, i) => (
        <Desk key={i} x={i * (dw + gap)} y={0} w={dw} color={color} label={i === 0 ? label : ''} />
      ))}
      {/* Pod nameplate */}
      <g transform={`translate(0, 62)`}>
        <rect width={total} height={14} rx={3} fill={color} />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">{label}</text>
      </g>
    </g>
  );
}

/** Director-style single prominent desk */
function DirectorDesk({ x, y }) {
  const color = '#2E6B30';
  return (
    <g transform={`translate(${x},${y})`}>
      <Desk x={0} y={0} w={130} color={color} label="DIRECTOR" showLamp />
      {/* Extra side table */}
      <rect x={135} y={8} width={40} height={26} rx={3} fill={DESK_TOP} stroke={DESK_FRONT} strokeWidth={0.5} />
      <rect x={140} y={4} width={30} height={5} rx={1} fill="#dcfce7" stroke="#16a34a" strokeWidth={0.4} />
      <g transform="translate(0, 52)">
        <rect width={130} height={14} rx={3} fill={color} />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">SGC DIRECTOR</text>
      </g>
    </g>
  );
}

/** Approval desk with amber lamp and paper stack */
function ApprovalDesk({ x, y }) {
  const color = '#d97706';
  return (
    <g transform={`translate(${x},${y})`}>
      <Desk x={0} y={0} w={160} color={color} label="REVIEW" showLamp />
      {/* Paper stack */}
      <g transform="translate(12, 16)">
        {[0, -3, -6].map((dy, i) => (
          <rect key={i} x={i * 1.5} y={dy} width={28} height={4} rx={0.5} fill="#fef3c7" stroke="#d97706" strokeWidth={0.3} />
        ))}
      </g>
      {/* Amber ring badge */}
      <circle cx={20} cy={-32} r={8} fill="#fef3c7" stroke={color} strokeWidth={1.5} />
      <text x={20} y={-28.5} textAnchor="middle" fontSize={7} fill={color} fontWeight={700}>!</text>
      <g transform="translate(0, 54)">
        <rect width={160} height={16} rx={3} fill={color} />
        <rect width={3} height={16} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={10} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">AWAITING APPROVAL</text>
        <text x={8} y={15} fontSize={5} fill="rgba(255,255,255,.8)" fontFamily="ui-sans-serif,system-ui">Human review required</text>
      </g>
    </g>
  );
}

/** Kanban wall — vertical task board */
function KanbanWall({ x, y }) {
  const cols = [
    { label: 'Queue', color: '#64748b' },
    { label: 'Ready', color: '#3b82f6' },
    { label: 'Running', color: '#10b981' },
    { label: 'Review', color: '#f59e0b' },
    { label: 'Done', color: '#22c55e' },
  ];
  const cw = 38, ch = 100, gap = 4;
  const total = cols.length * cw + (cols.length - 1) * gap + 12;
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={0} y={0} width={total} height={ch + 20} rx={6} fill="#fff" stroke="#e2e8f0" strokeWidth={0.8} />
      <rect x={0} y={0} width={total} height={14} rx={6} fill="#0f766e" />
      <rect x={0} y={8} width={total} height={6} fill="#0f766e" />
      <text x={total / 2} y={10} textAnchor="middle" fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">
        KANBAN · LIVE
      </text>
      {cols.map((c, i) => (
        <g key={c.label} transform={`translate(${6 + i * (cw + gap)}, 16)`}>
          <rect width={cw} height={ch} rx={2} fill="#f8fafc" stroke="#e2e8f0" strokeWidth={0.4} />
          <rect width={cw} height={7} rx={2} fill={c.color} />
          <text x={cw / 2} y={5.5} textAnchor="middle" fontSize={4} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">
            {c.label.toUpperCase()}
          </text>
          {/* Sticky notes */}
          {[0, 1, 2].map(j => (
            <rect key={j} x={3} y={10 + j * 27} width={cw - 6} height={22} rx={1.5}
              fill={['#fef9c3', '#dbeafe', '#fce7f3'][j]} stroke="rgba(0,0,0,.1)" strokeWidth={0.3}
              transform={`rotate(${[-1, 1, -0.5][j]} ${cw / 2} 21)`} />
          ))}
        </g>
      ))}
      <g transform={`translate(0, ${ch + 22})`}>
        <rect width={total} height={13} rx={3} fill="#0f766e" />
        <text x={6} y={9} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">Kanban Wall</text>
      </g>
    </g>
  );
}

/** Server rack */
function ServerRack({ x, y }) {
  const rw = 110, rh = 120;
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx={rw / 2} cy={rh + 8} rx={rw / 2 + 8} ry={6} fill="rgba(15,23,42,.12)" />
      <rect x={0} y={0} width={rw} height={rh} rx={4} fill="#1e293b" stroke="#0f172a" strokeWidth={0.8} />
      {/* Rack units */}
      {Array.from({ length: 7 }).map((_, i) => (
        <g key={i} transform={`translate(6, ${8 + i * 15})`}>
          <rect x={0} y={0} width={rw - 12} height={11} rx={1} fill="#0f172a" />
          <circle cx={5} cy={5.5} r={1.8} fill={i % 2 === 0 ? '#10b981' : '#f59e0b'}>
            {i % 2 === 0 && (
              <animate attributeName="opacity" values="0.3;1;0.3" dur={`${1.8 + i * 0.25}s`} repeatCount="indefinite" />
            )}
          </circle>
          <circle cx={12} cy={5.5} r={1.8} fill={i % 3 === 0 ? '#3b82f6' : '#1e3a5f'} />
          <rect x={20} y={2} width={rw - 36} height={7} rx={1} fill="#334155" />
          <rect x={20} y={2} width={(rw - 36) * [0.8, 0.5, 0.7, 0.3, 0.9, 0.6, 0.4][i]} height={7} rx={1} fill="#1d4ed8" opacity={0.6} />
        </g>
      ))}
      <g transform={`translate(0, ${rh + 10})`}>
        <rect width={rw} height={13} rx={3} fill="#334155" />
        <text x={6} y={9} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">Automation Rack</text>
      </g>
    </g>
  );
}

/** Round meeting table */
function MeetingTable({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <ellipse cx={55} cy={52} rx={60} ry={16} fill="rgba(15,23,42,.12)" />
      {/* Chairs */}
      {[[-30, 15], [30, 5], [55, 36], [-30, 36]].map(([cx, cy], i) => (
        <g key={i} transform={`translate(${cx + 55},${cy + 8})`}>
          <ellipse cx={0} cy={0} rx={10} ry={5.5} fill="#475569" />
          <ellipse cx={0} cy={-1} rx={9} ry={4.8} fill="#64748b" />
        </g>
      ))}
      {/* Table */}
      <ellipse cx={55} cy={26} rx={52} ry={20} fill="#fef9ee" stroke="#d4a76a" strokeWidth={1} />
      <ellipse cx={55} cy={25} rx={44} ry={16} fill="none" stroke="rgba(180,120,60,.25)" strokeWidth={0.6} />
      {/* Items on table */}
      <g transform="translate(38, 20)">
        <rect x={0} y={0} width={4} height={6} rx={1} fill="#fff" stroke="#64748b" strokeWidth={0.3} />
        <ellipse cx={2} cy={0} rx={2} ry={0.8} fill="#7c2d12" />
      </g>
      <g transform="translate(64, 18)">
        <rect x={0} y={0} width={8} height={5} rx={0.5} fill="#f1f5f9" stroke="#cbd5e1" strokeWidth={0.3} />
        <line x1={1} y1={2.5} x2={7} y2={2.5} stroke="#94a3b8" strokeWidth={0.4} />
      </g>
      <g transform="translate(0, 58)">
        <rect width={110} height={13} rx={3} fill="#475569" />
        <text x={6} y={9} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">Collaboration Table</text>
      </g>
    </g>
  );
}

/** Minimal plant */
function Plant({ x, y, scale = 1 }) {
  return (
    <g transform={`translate(${x},${y}) scale(${scale})`}>
      <ellipse cx={0} cy={2} rx={9} ry={3} fill="rgba(15,23,42,.10)" />
      <ellipse cx={0} cy={0} rx={6} ry={2} fill="#5b4332" />
      <path d="M-2.5,0 Q-6,-8 -1.5,-12 Q0,-8 -1,0 Z" fill="#16a34a" />
      <path d="M2.5,0 Q6,-8 1.5,-12 Q0,-8 1,0 Z" fill="#22c55e" />
      <path d="M0,-1 Q0,-10 3.5,-14 Q0,-8 0,-1 Z" fill="#15803d" opacity={0.7} />
    </g>
  );
}

/** Glass partition line */
function Partition({ x1, y1, x2, y2 }) {
  return (
    <line x1={x1} y1={y1} x2={x2} y2={y2}
      stroke="#b8c8e0" strokeWidth={1.2} strokeDasharray="4 5" opacity={0.5} />
  );
}

/** Brand desk row — 5 small desks in a line */
function BrandRowFurniture({ x, y }) {
  const brands = [
    { label: 'SWT', color: '#0369a1' },
    { label: 'SHI', color: '#b45309' },
    { label: 'SSG', color: '#7B4F9E' },
    { label: 'CR', color:  '#8B6914' },
    { label: 'CLS', color: '#D97706' },
  ];
  const dw = 110, gap = 20;
  const total = brands.length * dw + (brands.length - 1) * gap;
  return (
    <g transform={`translate(${x},${y})`}>
      {/* Long shared accent strip */}
      <rect x={-8} y={-8} width={total + 16} height={75} rx={10} fill="#a855f7" opacity={0.05} />
      {brands.map((b, i) => (
        <g key={b.label} transform={`translate(${i * (dw + gap)}, 0)`}>
          <Desk x={0} y={0} w={dw} color={b.color} label={b.label} />
        </g>
      ))}
      <g transform={`translate(0, 62)`}>
        <rect width={total} height={14} rx={3} fill="#7c3aed" />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">
          Brand Row · SWT · SHI · SSG · Church Restoration · Classes
        </text>
      </g>
    </g>
  );
}

/** PFW creative pod — L-shape cluster */
function PFWPod({ x, y }) {
  const color = '#be185d';
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-8} y={-8} width={280} height={140} rx={10} fill={color} opacity={0.05} />
      {/* Top row */}
      <Desk x={0}   y={0}   w={90} color={color}    label="PFW LEAD" />
      <Desk x={110} y={0}   w={90} color="#9333ea"  label="SEO" />
      <Desk x={220} y={0}   w={90} color="#ec4899"  label="HERO IMG" />
      {/* Bottom row */}
      <Desk x={0}   y={80}  w={90} color="#8b5cf6"  label="VIDEO" />
      <Desk x={110} y={80}  w={90} color="#1877f2"  label="FACEBOOK" />
      <Desk x={220} y={80}  w={90} color="#e1306c"  label="INSTAGRAM" />
      {/* Nameplate */}
      <g transform="translate(0, 152)">
        <rect width={310} height={14} rx={3} fill={color} />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">
          Picture Framing Workshop Pod
        </text>
      </g>
    </g>
  );
}

/** Publishing/social desks */
function PublishingStation({ x, y }) {
  const color = '#10b981';
  return (
    <g transform={`translate(${x},${y})`}>
      <rect x={-6} y={-6} width={290} height={68} rx={8} fill={color} opacity={0.06} />
      <Desk x={0}   y={0} w={86} color="#1877f2" label="FACEBOOK" />
      <Desk x={102} y={0} w={86} color="#e1306c" label="INSTAGRAM" />
      <Desk x={204} y={0} w={86} color="#e60023" label="PINTEREST" />
      <g transform="translate(0, 58)">
        <rect width={290} height={14} rx={3} fill={color} />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">
          Publishing · Delivery
        </text>
      </g>
    </g>
  );
}

/** Troubleshooting corner */
function TroubleshootDesk({ x, y }) {
  return (
    <g transform={`translate(${x},${y})`}>
      <Desk x={0} y={0} w={120} color="#ef4444" label="DEBUG" showLamp />
      <g transform="translate(0, 52)">
        <rect width={120} height={14} rx={3} fill="#ef4444" />
        <rect width={3} height={14} rx={1.5} fill="rgba(0,0,0,.2)" />
        <text x={8} y={9.5} fontSize={6.5} fill="#fff" fontWeight={700} fontFamily="ui-sans-serif,system-ui">Troubleshooting</text>
      </g>
    </g>
  );
}

/* ── Task card floating above working agents ────────────────────────── */

function TaskCard({ agent, x, y }) {
  if (!agent) return null;
  const s = (agent.current_status || '').toUpperCase();
  const isActive = s === 'WORKING' || s === 'BLOCKED' || s === 'NEEDS_APPROVAL' || s === 'KAREL_APPROVAL' || s === 'FAILED';
  if (!isActive) return null;

  const title = (agent.current_task_title || 'Task in progress').slice(0, 32);
  const type  = agent.current_task_type  || 'general';
  const color = agent.color || '#64748b';
  const isBlocked = s === 'BLOCKED' || s === 'FAILED';
  const isApproval = s === 'NEEDS_APPROVAL' || s === 'KAREL_APPROVAL';
  const cardColor = isBlocked ? '#ef4444' : isApproval ? '#f59e0b' : color;

  return (
    <g transform={`translate(${x},${y - 58})`} style={{ pointerEvents: 'none' }}>
      <rect x={-88} y={-16} width={176} height={32} rx={5} fill="#fff" stroke={cardColor} strokeWidth={1.4}
        filter="url(#card-shadow)" />
      <rect x={-88} y={-16} width={5} height={32} rx={2} fill={cardColor} />
      <text x={-75} y={-4} fontSize={6.5} fill="#0f172a" fontWeight={700} fontFamily="ui-sans-serif,system-ui"
        style={{ userSelect: 'none' }}>
        {title}
      </text>
      <text x={-75} y={8} fontSize={5.5} fill={cardColor} fontFamily="ui-monospace,monospace"
        style={{ userSelect: 'none' }}>
        {type} · {s.toLowerCase()}
      </text>
      {s === 'WORKING' && (
        <circle cx={74} cy={-2} r={3.5} fill={cardColor}>
          <animate attributeName="opacity" values="0.3;1;0.3" dur="1.4s" repeatCount="indefinite" />
        </circle>
      )}
      <line x1={0} y1={16} x2={0} y2={30} stroke={cardColor} strokeWidth={1.2} strokeDasharray="2 2" opacity={0.6} />
    </g>
  );
}

/* ── The agent avatar ───────────────────────────────────────────────── */

function hexShade(hex, pct) {
  const h = hex.replace('#', '');
  const num = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  let r = (num >> 16) & 0xff, g = (num >> 8) & 0xff, b = num & 0xff;
  const t = pct < 0 ? 0 : 255;
  const p = Math.abs(pct) / 100;
  return '#' + [
    Math.round((t - r) * p + r),
    Math.round((t - g) * p + g),
    Math.round((t - b) * p + b),
  ].map(v => v.toString(16).padStart(2, '0')).join('');
}

function Agent({ agent, x, y, onClick, selected }) {
  const info = statusInfo(agent.current_status);
  const color = agent.color || '#64748b';
  const statusColor = {
    ok:      '#10b981',
    warn:    '#f59e0b',
    danger:  '#ef4444',
    info:    '#3b82f6',
    neutral: '#94a3b8',
  }[info.color] || '#94a3b8';

  const isWorking = info.color === 'ok' && agent.current_status === 'WORKING';
  const isWarn    = info.color === 'warn' || info.color === 'danger';
  const gradId    = `ag-${(agent.profile_id || 'x').replace(/[^a-z0-9]/gi, '')}`;

  return (
    <g
      transform={`translate(${x},${y})`}
      style={{ cursor: 'pointer' }}
      onClick={e => { e.stopPropagation(); onClick?.(agent); }}
      role="button"
      tabIndex={0}
      aria-label={`${agent.display_name} — ${info.label}`}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick?.(agent); } }}
    >
      {/* invisible click target */}
      <circle r={32} fill="transparent" />

      {/* shadow */}
      <ellipse cx={0} cy={24} rx={14} ry={4} fill="rgba(15,23,42,.18)" />

      {/* halo for non-idle */}
      {info.color !== 'neutral' && (
        <circle r={26} fill={statusColor} opacity={0.18}
          style={{
            transformOrigin: '0 0',
            animation: isWarn
              ? 'agt-warn 1.5s ease-in-out infinite'
              : isWorking
              ? 'agt-pulse 2.8s ease-in-out infinite'
              : 'none',
          }}
        />
      )}

      {/* selection ring */}
      {selected && <circle r={28} fill="none" stroke="var(--accent,#4f46e5)" strokeWidth={2.5} />}

      <defs>
        <radialGradient id={gradId} cx="0.35" cy="0.28" r="0.85">
          <stop offset="0%" stopColor={hexShade(color, 40)} />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor={hexShade(color, -32)} />
        </radialGradient>
      </defs>

      {/* body */}
      <ellipse cx={0} cy={8} rx={14} ry={15} fill={`url(#${gradId})`} stroke="rgba(15,23,42,.22)" strokeWidth={0.6} />
      {/* arms */}
      <ellipse cx={-13} cy={8} rx={3.5} ry={6.5} fill={hexShade(color, -18)} />
      <ellipse cx={13}  cy={8} rx={3.5} ry={6.5} fill={hexShade(color, -18)} />
      {/* head */}
      <circle cx={0} cy={-13} r={10} fill="#fde7d3" stroke="rgba(15,23,42,.16)" strokeWidth={0.5} />
      {/* hair highlight */}
      <ellipse cx={-2} cy={-16} rx={3} ry={1.6} fill="rgba(255,255,255,.5)" />
      {/* eyes */}
      <circle cx={-2.8} cy={-13} r={1.1} fill="#1e293b" />
      <circle cx={2.8}  cy={-13} r={1.1} fill="#1e293b" />
      {/* smile */}
      <path d="M-2,-10 Q0,-8.5 2,-10" stroke="#0f172a" strokeWidth={0.65} fill="none" opacity={0.5} />

      {/* status dot — animates when working */}
      <g style={{ animation: isWorking ? 'agt-bob 2.4s ease-in-out infinite' : 'none' }}>
        <circle cx={0} cy={-28} r={5.5} fill={statusColor} stroke="#fff" strokeWidth={1.6} />
        <text x={0} y={-25} textAnchor="middle" fontSize={7} fill="#fff" fontWeight={700}
          fontFamily="ui-sans-serif,sans-serif" style={{ userSelect: 'none' }}>
          {info.icon}
        </text>
      </g>

      <title>{agent.display_name} · {agent.profile_id} · {info.label}</title>

      <style>{`
        @keyframes agt-pulse { 0%,100%{opacity:.15;transform:scale(1)} 50%{opacity:.32;transform:scale(1.12)} }
        @keyframes agt-warn  { 0%,100%{opacity:.22;transform:scale(1)} 50%{opacity:.50;transform:scale(1.20)} }
        @keyframes agt-bob   { 0%,100%{transform:translateY(0)}        50%{transform:translateY(-2.5px)} }
      `}</style>
    </g>
  );
}

/* ── Main scene ─────────────────────────────────────────────────────── */

export default function HeroOfficeScene({ agents, onSelect, selectedProfileId }) {
  /* Assign each agent to a seat — deterministic, no overlap */
  const placement = useMemo(() => {
    const map = new Map();        // stationId → [{agent, seatIndex}]
    const used = new Map();       // stationId → Set<seatIndex>
    for (const s of STATIONS) { map.set(s.id, []); used.set(s.id, new Set()); }

    for (const a of (agents || [])) {
      const sid = currentStationForTask(a.profile_id, a.current_status, a.current_task_type);
      const st  = STATIONS.find(s => s.id === sid);
      if (!st || !st.seats.length) continue;
      const u = used.get(sid);
      const free = st.seats.findIndex((_, i) => !u.has(i));
      if (free === -1) continue;
      u.add(free);
      map.get(sid).push({ agent: a, seatIndex: free });
    }
    return map;
  }, [agents]);

  return (
    <div style={{
      position: 'relative',
      width: '100%',
      background: 'linear-gradient(175deg, #e8edf8 0%, #d8e2f0 100%)',
      borderRadius: 'var(--radius-lg)',
      border: '1px solid var(--border)',
      overflow: 'hidden',
      boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.5), 0 6px 24px rgba(15,23,42,.08)',
    }}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        style={{ display: 'block', width: '100%', height: 'auto', aspectRatio: `${W}/${H}` }}
        role="img"
        aria-label="SGC AI Operations Center — Live Agent Workspace"
      >
        <defs>
          <linearGradient id="hq-floor" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f2f5fb" />
            <stop offset="100%" stopColor="#dde6f2" />
          </linearGradient>
          <linearGradient id="hq-wall" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#dce5f0" />
            <stop offset="100%" stopColor="#c8d4e4" />
          </linearGradient>
          <radialGradient id="hq-skylight" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0%" stopColor="rgba(255,255,255,.8)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </radialGradient>
          <filter id="card-shadow" x="-25%" y="-30%" width="150%" height="200%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="2.5" />
            <feOffset dx="0" dy="2" result="off" />
            <feComponentTransfer><feFuncA type="linear" slope="0.18" /></feComponentTransfer>
            <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <filter id="desk-glow" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="blur" />
            <feComponentTransfer><feFuncA type="linear" slope="0.22" /></feComponentTransfer>
            <feMerge><feMergeNode /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── Background ─────────────────────────────────────────────── */}

        {/* Wall / sky */}
        <rect x={0} y={0} width={W} height={130} fill="url(#hq-wall)" />

        {/* Windows */}
        {[60, 240, 440, 640, 840, 1040, 1240].map((wx, i) => (
          <g key={i}>
            <rect x={wx} y={18} width={110} height={84} rx={5} fill="#bae6fd" stroke="#94a3b8" strokeWidth={0.8} />
            <line x1={wx + 55} y1={20} x2={wx + 55} y2={100} stroke="#94a3b8" strokeWidth={0.5} />
            <line x1={wx + 2} y1={59} x2={wx + 108} y2={59} stroke="#94a3b8" strokeWidth={0.5} />
            <rect x={wx + 3} y={20} width={50} height={37} fill="rgba(255,255,255,.3)" />
          </g>
        ))}

        {/* Ceiling light halos */}
        {[200, 500, 800, 1100].map((lx, i) => (
          <ellipse key={i} cx={lx} cy={15} rx={130} ry={12} fill="url(#hq-skylight)" />
        ))}

        {/* Floor baseboard */}
        <line x1={0} y1={130} x2={W} y2={130} stroke="#8fa3bc" strokeWidth={0.8} />

        {/* Floor */}
        <rect x={0} y={130} width={W} height={H - 130} fill="url(#hq-floor)" />

        {/* Subtle floor grid */}
        <g opacity={0.08}>
          {Array.from({ length: 14 }).map((_, i) => (
            <line key={`h${i}`} x1={0} y1={130 + i * 52} x2={W} y2={130 + i * 52}
              stroke="#475569" strokeWidth={0.3} strokeDasharray="2 10" />
          ))}
          {Array.from({ length: 24 }).map((_, i) => (
            <line key={`v${i}`} x1={i * 60} y1={130} x2={i * 60} y2={H}
              stroke="#475569" strokeWidth={0.3} strokeDasharray="2 10" />
          ))}
        </g>

        {/* ── Zone separators (glass partitions, very subtle) ────────── */}
        <Partition x1={50}  y1={340} x2={1350} y2={340} />
        <Partition x1={50}  y1={540} x2={1350} y2={540} />
        <Partition x1={980} y1={130} x2={980}  y2={540} />

        {/* ── Furniture (Row A — top zone: y 150–320) ────────────────── */}

        {/* Director */}
        <DirectorDesk x={30} y={152} />

        {/* Content & SEO pod */}
        <DeskPod x={260} y={155} color="#7c3aed" label="CONTENT · SEO" count={2} />

        {/* Web Dev */}
        <DeskPod x={570} y={155} color="#1d4ed8" label="WEB DEV" count={1} />

        {/* QA */}
        <DeskPod x={760} y={155} color="#dc2626" label="QA REVIEW" count={1} />

        {/* Approval desk */}
        <ApprovalDesk x={680} y={560} />

        {/* ── Row B (mid zone: y 360–520) — Brand Row ─────────────────── */}
        <BrandRowFurniture x={30} y={365} />

        {/* ── PFW Pod (right column, y 150–480) ───────────────────────── */}
        <PFWPod x={1000} y={152} />

        {/* Publishing station (right-mid) */}
        <PublishingStation x={1000} y={360} />

        {/* ── Row C (bottom zone: y 560–730) ──────────────────────────── */}

        {/* Meeting table */}
        <MeetingTable x={200} y={580} />

        {/* Kanban wall */}
        <KanbanWall x={420} y={565} />

        {/* Server rack */}
        <ServerRack x={710} y={560} />

        {/* Troubleshoot */}
        <TroubleshootDesk x={900} y={575} />

        {/* ── Plants / decor ──────────────────────────────────────────── */}
        <Plant x={18}   y={200} scale={1.1} />
        <Plant x={18}   y={430} scale={0.9} />
        <Plant x={1382} y={200} scale={1.0} />
        <Plant x={1382} y={430} scale={0.9} />
        <Plant x={955}  y={370} scale={0.75} />
        <Plant x={380}  y={560} scale={0.7} />

        {/* ── Agents ──────────────────────────────────────────────────── */}
        {STATIONS.map(station =>
          (placement.get(station.id) || []).map(({ agent, seatIndex }) => {
            const seat = station.seats[seatIndex];
            if (!seat) return null;
            return (
              <g key={agent.profile_id}>
                <TaskCard agent={agent} x={seat.x} y={seat.y} />
                <Agent
                  agent={agent}
                  x={seat.x}
                  y={seat.y}
                  onClick={onSelect}
                  selected={selectedProfileId === agent.profile_id}
                />
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}
