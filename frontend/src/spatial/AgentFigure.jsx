/**
 * AgentFigure — rounded 3D character made of pure CSS.
 * No images, no SVG pixel art, no canvas.
 */
import { STATUS_COLORS_CSS, statusInfo } from '../lib/status.js';

export default function AgentFigure({ agent, status, scale = 1, onClick, selected }) {
  const st = statusInfo(status || agent?.current_status);
  const c = STATUS_COLORS_CSS[st.color] || STATUS_COLORS_CSS.neutral;
  const brandColor = agent?.color || '#64748b';

  const isWorking = st.color === 'ok';
  const isWarn    = st.color === 'warn' || st.color === 'danger';

  return (
    <button
      type="button"
      onClick={() => onClick?.(agent)}
      style={{
        all: 'unset',
        cursor: 'pointer',
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: '4px',
        borderRadius: 10,
        background: selected ? 'rgba(79,70,229,.10)' : 'transparent',
        boxShadow: selected ? '0 0 0 2px var(--accent)' : 'none',
        transition: 'transform .2s, background .15s',
      }}
      onMouseEnter={(e) => e.currentTarget.style.transform = 'translateY(-2px)'}
      onMouseLeave={(e) => e.currentTarget.style.transform = 'translateY(0)'}
      title={`${agent?.display_name} — ${st.label}`}
    >
      <div style={{
        position: 'relative',
        width: 36 * scale, height: 56 * scale,
        animation: isWorking ? 'fig-bob 2.6s ease-in-out infinite' : 'none',
      }}>
        {/* Shadow on floor */}
        <div style={{
          position: 'absolute', bottom: -2, left: '50%',
          transform: 'translateX(-50%)',
          width: 28 * scale, height: 6 * scale,
          borderRadius: '50%',
          background: 'radial-gradient(ellipse, rgba(15,23,42,.22) 0%, transparent 70%)',
          filter: 'blur(1px)',
        }} />
        {/* Body */}
        <div style={{
          position: 'absolute', bottom: 6, left: '50%',
          transform: 'translateX(-50%)',
          width: 22 * scale, height: 28 * scale,
          borderRadius: `${10*scale}px ${10*scale}px ${6*scale}px ${6*scale}px`,
          background: `linear-gradient(160deg, ${shade(brandColor, 25)} 0%, ${brandColor} 60%, ${shade(brandColor, -20)} 100%)`,
          boxShadow: 'inset 0 -3px 4px rgba(0,0,0,.18), 0 2px 4px rgba(15,23,42,.15)',
        }} />
        {/* Head */}
        <div style={{
          position: 'absolute', top: 0, left: '50%',
          transform: 'translateX(-50%)',
          width: 22 * scale, height: 22 * scale,
          borderRadius: '50%',
          background: `linear-gradient(160deg, #fde7d3 0%, #f5cfa6 100%)`,
          boxShadow: 'inset 0 -2px 4px rgba(0,0,0,.12), 0 1px 2px rgba(15,23,42,.15)',
        }}>
          {/* Eyes */}
          <div style={{
            position: 'absolute', top: '42%', left: '24%',
            width: 3 * scale, height: 3 * scale,
            borderRadius: '50%', background: '#0f172a',
          }} />
          <div style={{
            position: 'absolute', top: '42%', right: '24%',
            width: 3 * scale, height: 3 * scale,
            borderRadius: '50%', background: '#0f172a',
          }} />
        </div>
        {/* Status indicator floating above */}
        <div style={{
          position: 'absolute', top: -6, right: -2,
          width: 12 * scale, height: 12 * scale,
          borderRadius: '50%',
          background: c.fg,
          border: '2px solid #fff',
          boxShadow: `0 0 0 3px ${c.ring}`,
          animation: isWarn ? 'fig-warn 1.5s ease-in-out infinite' : 'none',
        }} />
      </div>
      <span style={{
        fontSize: 10 * scale, fontWeight: 600, color: 'var(--text)',
        maxWidth: 80 * scale, textAlign: 'center',
        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
      }}>{agent?.display_name?.split(' ')[0] || agent?.profile_id}</span>
      <style>{`
        @keyframes fig-bob {
          0%,100% { transform: translateY(0); }
          50%     { transform: translateY(-3px); }
        }
        @keyframes fig-warn {
          0%,100% { transform: scale(1); }
          50%     { transform: scale(1.18); }
        }
      `}</style>
    </button>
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