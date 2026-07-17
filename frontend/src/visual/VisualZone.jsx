import { statusInfo } from '../lib/status.js';

/**
 * VisualZone — represents a single zone tile in the spatial view.
 * Used inside VisualHQ.jsx (the Overview module) for the summary version.
 * The full isometric scene lives in spatial/SpatialHQ.jsx — VisualZone
 * is a flatter summary suitable for a featured-section panel.
 */

export default function VisualZone({ zone, occupants, onSelect, selectedId }) {
  const visible = occupants || [];
  return (
    <button
      type="button"
      onClick={() => visible[0] && onSelect?.(visible[0])}
      title={`${zone.label} · ${visible.length} agent${visible.length === 1 ? '' : 's'}`}
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 4,
        padding: '12px 8px',
        borderRadius: 14,
        border: `1.5px solid ${hexA(zone.color, 0.35)}`,
        background: `linear-gradient(160deg, ${hexA(zone.color, 0.10)} 0%, ${hexA(zone.color, 0.04)} 100%)`,
        boxShadow: '0 6px 18px rgba(15,23,42,.06)',
        cursor: 'pointer',
        minHeight: 96,
      }}
    >
      <span style={{
        fontSize: 10, fontWeight: 700, color: zone.color,
        textTransform: 'uppercase', letterSpacing: '.06em',
      }}>{zone.label}</span>
      <div style={{
        flex: 1, display: 'flex', flexWrap: 'wrap', gap: 4,
        alignItems: 'flex-end', justifyContent: 'center',
        marginTop: 4,
      }}>
        {visible.length === 0 ? (
          <span style={{ fontSize: 11, color: 'var(--text-faint)' }}>—</span>
        ) : visible.slice(0, 4).map(a => {
          const info = statusInfo(a.current_status);
          return (
            <div key={a.profile_id} style={{ position: 'relative', display: 'inline-block' }}>
              <span className={`fw-halo ${info.color}`} />
              <div style={{
                width: 22, height: 22,
                borderRadius: '50%',
                background: a.color || zone.color,
                color: '#fff',
                fontSize: 10, fontWeight: 700,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: 'inset 0 -1px 2px rgba(0,0,0,.18)',
              }}>{(a.display_name || a.profile_id)[0]}</div>
            </div>
          );
        })}
        {visible.length > 4 && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>+{visible.length - 4}</span>
        )}
      </div>
      <span style={{
        fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)',
      }}>{visible.length}</span>
    </button>
  );
}

function hexA(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}