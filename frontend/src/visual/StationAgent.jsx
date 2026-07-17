/**
 * StationAgent — abstract rounded 3D agent character drawn in SVG.
 * Sits on top of a station desk. Status-driven visual state.
 */
import { statusInfo, STATUS_COLORS_CSS } from '../lib/status.js';

const FACING_ROTATION = { N: 0, E: 90, S: 180, W: 270 };

export default function StationAgent({ agent, x, y, facing = 'N', onClick, selected }) {
  const info = statusInfo(agent?.current_status);
  const color = agent?.color || '#64748b';
  const c = STATUS_COLORS_CSS[info.color] || STATUS_COLORS_CSS.neutral;
  const haloColor = c.fg;

  const isWorking = info.color === 'ok';
  const isWarn    = info.color === 'warn' || info.color === 'danger';

  // Drop shadow
  // Body (sphere-ish blob)
  // Head (circle)
  // Status dot floating above

  return (
    <g
      transform={`translate(${x}, ${y})`}
      style={{ cursor: 'pointer' }}
      onClick={() => onClick?.(agent)}
      role="button"
      aria-label={`${agent?.display_name} — ${info.label}`}
    >
      {/* Soft shadow */}
      <ellipse cx="0" cy="22" rx="11" ry="3.5" fill="rgba(15,23,42,.18)" />

      {/* Halo (when non-idle) */}
      {info.color !== 'neutral' && (
        <circle
          r="22"
          fill={haloColor}
          opacity="0.18"
          style={{
            transformOrigin: '0px 0px',
            animation: isWarn ? 'agent-halo-warn 1.6s ease-in-out infinite' : 'agent-halo-pulse 3.2s ease-in-out infinite',
          }}
        />
      )}

      {/* Body — rounded 3D shape via radial gradient */}
      <defs>
        <radialGradient id={`grad-${agent?.profile_id || 'x'}`} cx="0.35" cy="0.30" r="0.85">
          <stop offset="0%" stopColor={shade(color, 35)} />
          <stop offset="55%" stopColor={color} />
          <stop offset="100%" stopColor={shade(color, -28)} />
        </radialGradient>
      </defs>

      {/* Body — egg shape */}
      <ellipse
        cx="0"
        cy="6"
        rx="13"
        ry="14"
        fill={`url(#grad-${agent?.profile_id || 'x'})`}
        stroke="rgba(15,23,42,.25)"
        strokeWidth="0.6"
      />

      {/* Head */}
      <circle
        cx="0"
        cy="-12"
        r="8.5"
        fill="#fde7d3"
        stroke="rgba(15,23,42,.18)"
        strokeWidth="0.5"
      />
      {/* Head highlight */}
      <ellipse cx="-2.5" cy="-15" rx="2.8" ry="1.6" fill="rgba(255,255,255,.55)" />

      {/* Eyes — two black dots */}
      <circle cx="-2.4" cy="-12" r="0.9" fill="#0f172a" />
      <circle cx="2.4"  cy="-12" r="0.9" fill="#0f172a" />

      {/* Tiny mouth (subtle smile) */}
      <path
        d="M -1.8 -9.4 Q 0 -8.4 1.8 -9.4"
        stroke="#0f172a" strokeWidth="0.5" fill="none" opacity="0.55"
      />

      {/* Arms — small rounded rectangles on the sides */}
      <ellipse cx="-12" cy="6" rx="3" ry="6" fill={shade(color, -15)} />
      <ellipse cx="12"  cy="6" rx="3" ry="6" fill={shade(color, -15)} />

      {/* Status floating dot above head */}
      <g style={{
        animation: isWorking ? 'agent-working-bob 2.6s ease-in-out infinite' : 'none',
      }}>
        <circle cx="0" cy="-25" r="4.5" fill={haloColor} stroke="#fff" strokeWidth="1.4" />
        <text
          x="0" y="-23"
          textAnchor="middle"
          fontSize="6"
          fontFamily="ui-sans-serif, sans-serif"
          fill="#fff"
          fontWeight="700"
        >
          {info.icon}
        </text>
      </g>

      {/* Selected ring */}
      {selected && (
        <circle r="22" fill="none" stroke="var(--accent, #4f46e5)" strokeWidth="2" />
      )}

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
  let r = (num >> 16) & 0xff;
  let g = (num >> 8) & 0xff;
  let b = num & 0xff;
  const t = percent < 0 ? 0 : 255;
  const p = Math.abs(percent) / 100;
  r = Math.round((t - r) * p) + r;
  g = Math.round((t - g) * p) + g;
  b = Math.round((t - b) * p) + b;
  return `#${[r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')}`;
}