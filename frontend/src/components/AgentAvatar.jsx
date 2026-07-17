import { initialsOf } from '../lib/format.js';
import { statusInfo, STATUS_COLORS_CSS } from '../lib/status.js';

/**
 * Modern rounded agent avatar — pure CSS, no images, no SVG pixel art.
 * Color comes from the agent's brand color (agent.color hex).
 */
export default function AgentAvatar({ agent, size = 48, status }) {
  const color = agent?.color || '#64748b';
  const st = statusInfo(status || agent?.current_status);
  const ring = STATUS_COLORS_CSS[st.color]?.ring || 'transparent';

  return (
    <div style={{
      position: 'relative',
      width: size, height: size,
      flexShrink: 0,
    }}>
      {/* Soft glow ring for status */}
      {st.color !== 'neutral' && (
        <span style={{
          position: 'absolute', inset: -4,
          borderRadius: '50%',
          background: `radial-gradient(circle, ${ring} 0%, transparent 70%)`,
          pointerEvents: 'none',
        }} />
      )}
      {/* Avatar */}
      <div style={{
        width: size, height: size,
        borderRadius: '50%',
        background: `linear-gradient(135deg, ${color} 0%, ${shade(color, -20)} 100%)`,
        color: '#fff',
        fontFamily: 'var(--font-display)',
        fontWeight: 600,
        fontSize: Math.round(size * 0.36),
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        letterSpacing: '0.02em',
        boxShadow: 'inset 0 -2px 4px rgba(0,0,0,.12), 0 1px 2px rgba(15,23,42,.08)',
      }}>
        {initialsOf(agent?.display_name || agent?.profile_id)}
      </div>
      {/* Status dot */}
      <span style={{
        position: 'absolute', right: 0, bottom: 0,
        width: Math.max(8, size * 0.22),
        height: Math.max(8, size * 0.22),
        borderRadius: '50%',
        background: STATUS_COLORS_CSS[st.color]?.fg || 'var(--neutral)',
        border: '2px solid var(--bg-elevated)',
      }} />
    </div>
  );
}

/* Darken/lighten a hex color by percent */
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