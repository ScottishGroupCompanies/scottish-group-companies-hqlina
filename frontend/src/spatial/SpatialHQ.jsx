/**
 * Modern isometric office floor — pure CSS 3D, no images, no canvas, no SVG.
 * Uses a single transform on the floor to create the isometric tilt, then
 * each zone is a flat panel with its own colour and depth.
 */
import { useMemo, useRef, useState } from 'react';
import { ZONES, agentZoneId, zoneById } from './zones.js';
import AgentFigure from './AgentFigure.jsx';

export default function SpatialHQ({ agents, onSelect, selectedProfileId, companyFilter }) {
  const containerRef = useRef(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragging = useRef(false);
  const dragStart = useRef({ x: 0, y: 0, ox: 0, oy: 0 });

  /* Group agents by zone */
  const grouped = useMemo(() => {
    const map = new Map();
    for (const a of (agents || [])) {
      if (companyFilter && !matchesCompanyAgent(a, companyFilter)) continue;
      const zid = agentZoneId(a.profile_id);
      if (!map.has(zid)) map.set(zid, []);
      map.get(zid).push(a);
    }
    return map;
  }, [agents, companyFilter]);

  function onMouseDown(e) {
    if (e.button !== 0) return;
    dragging.current = true;
    dragStart.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  }
  function onMouseMove(e) {
    if (!dragging.current) return;
    setOffset({
      x: dragStart.current.ox + (e.clientX - dragStart.current.x),
      y: dragStart.current.oy + (e.clientY - dragStart.current.y),
    });
  }
  function onMouseUp() { dragging.current = false; }

  return (
    <div
      ref={containerRef}
      style={{
        position: 'relative',
        width: '100%', height: '100%',
        minHeight: 540,
        overflow: 'hidden',
        background: `
          radial-gradient(ellipse at center top, #f0f4fb 0%, #e6ecf6 60%, #dde4ef 100%)
        `,
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border)',
        cursor: dragging.current ? 'grabbing' : 'grab',
      }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
    >
      {/* Toolbar */}
      <div style={{
        position: 'absolute', top: 12, left: 12, zIndex: 5,
        display: 'flex', gap: 6, alignItems: 'center',
        background: 'var(--glass)',
        backdropFilter: 'blur(10px)',
        border: '1px solid var(--border)',
        borderRadius: 999, padding: '4px 6px',
      }}>
        <button type="button" onClick={() => setZoom(z => Math.min(2, z + 0.1))} style={{ width: 28, height: 28, padding: 0, borderRadius: 999, border: 'none' }}>+</button>
        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', minWidth: 36, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
        <button type="button" onClick={() => setZoom(z => Math.max(0.5, z - 0.1))} style={{ width: 28, height: 28, padding: 0, borderRadius: 999, border: 'none' }}>−</button>
        <button type="button" onClick={() => { setZoom(1); setOffset({ x: 0, y: 0 }); }} style={{ height: 28, padding: '0 10px', borderRadius: 999, border: 'none', fontSize: 11 }}>Reset</button>
      </div>

      {/* Floor */}
      <div style={{
        position: 'absolute', top: '50%', left: '50%',
        width: 1100, height: 720,
        transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotateX(58deg) rotateZ(-45deg) scale(${zoom})`,
        transformStyle: 'preserve-3d',
        transformOrigin: 'center',
        transition: dragging.current ? 'none' : 'transform .25s ease',
      }}>
        {/* Floor tile */}
        <div style={{
          position: 'absolute', inset: 0,
          background: 'linear-gradient(135deg, #fafbfd 0%, #eef2f7 100%)',
          border: '1px solid #d6deeb',
          borderRadius: 18,
          boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.7), 0 40px 80px rgba(15,23,42,.12)',
        }}>
          {/* Floor grid */}
          <div style={{
            position: 'absolute', inset: 0, borderRadius: 18, overflow: 'hidden',
            backgroundImage: `
              linear-gradient(to right, rgba(99,116,139,.06) 1px, transparent 1px),
              linear-gradient(to bottom, rgba(99,116,139,.06) 1px, transparent 1px)
            `,
            backgroundSize: '40px 40px',
          }} />
        </div>

        {/* Zones */}
        {ZONES.map(z => {
          const occupants = grouped.get(z.id) || [];
          const style = {
            position: 'absolute',
            left:   `${(z.cx - z.w / 2) * 100}%`,
            top:    `${(z.cy - z.h / 2) * 100}%`,
            width:  `${z.w * 100}%`,
            height: `${z.h * 100}%`,
            background: `linear-gradient(160deg, ${hexA(z.color, 0.10)} 0%, ${hexA(z.color, 0.04)} 100%)`,
            border: `1.5px solid ${hexA(z.color, 0.35)}`,
            borderRadius: 14,
            padding: '10px 12px',
            boxShadow: '0 6px 18px rgba(15,23,42,.08)',
            display: 'flex', flexDirection: 'column', gap: 4,
            transform: 'translateZ(8px)',
          };
          return (
            <div key={z.id} style={style}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{
                  fontSize: 11, fontWeight: 700,
                  color: z.color, textTransform: 'uppercase', letterSpacing: '0.06em',
                }}>{z.label}</span>
                <span style={{
                  fontSize: 10, color: 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                }}>{occupants.length}</span>
              </div>
              <div style={{
                flex: 1, display: 'flex', flexWrap: 'wrap', gap: 4,
                alignItems: 'flex-end', justifyContent: 'flex-start',
                paddingTop: 4,
              }}>
                {occupants.map(a => (
                  <AgentFigure
                    key={a.profile_id}
                    agent={a}
                    status={a.current_status}
                    scale={0.7}
                    selected={a.profile_id === selectedProfileId}
                    onClick={onSelect}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Legend */}
      <div style={{
        position: 'absolute', bottom: 12, left: 12,
        display: 'flex', gap: 12, flexWrap: 'wrap',
        background: 'var(--glass)',
        backdropFilter: 'blur(10px)',
        border: '1px solid var(--border)',
        borderRadius: 999, padding: '6px 14px',
        fontSize: 11, color: 'var(--text-muted)',
      }}>
        <Legend color="var(--ok)">Working</Legend>
        <Legend color="var(--neutral)">Idle</Legend>
        <Legend color="var(--warn)">Needs approval</Legend>
        <Legend color="var(--danger)">Blocked / failed</Legend>
      </div>
    </div>
  );
}

function Legend({ color, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
      <span style={{ width: 8, height: 8, borderRadius: 999, background: color }} />
      {children}
    </span>
  );
}

function matchesCompanyAgent(a, filterValue) {
  const brand = (a.brand || '').toLowerCase();
  const division = (a.division || '').toLowerCase();
  const f = filterValue.toLowerCase();
  return brand.includes(f) || division.includes(f);
}

function hexA(hex, alpha) {
  const h = hex.replace('#', '');
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}