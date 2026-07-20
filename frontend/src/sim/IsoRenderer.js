/**
 * IsoRenderer.js — Canvas2D isometric world renderer.
 *
 * Draws:  floor tiles → zone tint → furniture placeholders → characters → overlays.
 *
 * Characters are rendered as colored rounded rectangles with initials
 * (Phase 2 stand-in; Phase 3 = pre-rendered sprite sheets).
 * Identity halo ring drawn above each character.
 * Task glow drawn behind character body.
 *
 * Called from SimCanvas.jsx via requestAnimationFrame.
 */
import { TILE_W, TILE_H, worldToScreen, charScreenPos } from './isoMath.js';
import { GRID, GRID_W, GRID_H, getZone, ZONES } from './floorPlan.js';
import { NAMED_STATIONS } from './stationMap.js';

/* ── Palette ─────────────────────────────────────────────────────── */
const WALL_H = 28;  // isometric wall height in pixels at zoom=1

/* ── Zone floor tints ──────────────────────────────────────────── */
const FLOOR_TINT = {
  director:     '#3d2a1a',
  research:     '#1a2535',
  writing:      '#1a1a35',
  image:        '#12091a',
  dev:          '#0f1a0f',
  qa:           '#1a1500',
  approval:     '#2a1a00',
  publishing:   '#0f1a10',
  collab:       '#1a1a22',
  deliverables: '#1a1008',
  corridor:     '#1a1a1a',
  empty:        '#0a0a0a',
};

const ZONE_ACCENT = {
  director:     '#8B6914',
  research:     '#1e40af',
  writing:      '#4f46e5',
  image:        '#7c3aed',
  dev:          '#166534',
  qa:           '#92400e',
  approval:     '#b45309',
  publishing:   '#065f46',
  collab:       '#374151',
  deliverables: '#78350f',
  corridor:     '#374151',
  empty:        '#111111',
};

/* ── Furniture stubs (Phase 2 placeholders) ─────────────────────── */
const FURNITURE = [
  // Director office
  { gx:1, gy:1, type:'desk_executive', w:1.2, h:0.6, color:'#5c3d2e' },
  // Research desks
  { gx:5, gy:0, type:'desk', w:1,   h:0.5, color:'#2a3f55' },
  { gx:6, gy:1, type:'desk', w:1,   h:0.5, color:'#2a3f55' },
  { gx:7, gy:0, type:'desk', w:1,   h:0.5, color:'#2a3f55' },
  { gx:8, gy:1, type:'desk', w:1,   h:0.5, color:'#2a3f55' },
  // Monitor wall (research)
  { gx:5, gy:0, type:'monitor_wall', w:0.2, h:1.5, color:'#1e40af' },
  // Writing desks
  { gx:11, gy:0, type:'desk', w:1.2, h:0.5, color:'#3a3060' },
  { gx:12, gy:1, type:'desk', w:1.2, h:0.5, color:'#3a3060' },
  { gx:13, gy:0, type:'desk', w:1.2, h:0.5, color:'#3a3060' },
  // Image studio display
  { gx:15, gy:2, type:'display_large', w:0.3, h:1.8, color:'#7c3aed' },
  // Dev / server racks
  { gx:17, gy:5, type:'server_rack', w:0.3, h:2,   color:'#166534' },
  // QA desks
  { gx:9,  gy:5, type:'desk_dual', w:1.4, h:0.5, color:'#6b5300' },
  { gx:10, gy:5, type:'desk_dual', w:1.4, h:0.5, color:'#6b5300' },
  // Collab table (round)
  { gx:6, gy:4, type:'table_round', w:1.5, h:1.5, color:'#303045' },
  // Approval table
  { gx:2, gy:8, type:'table_glass', w:2.0, h:1.5, color:'#8B6332' },
  // Publishing desks
  { gx:7, gy:8, type:'desk_white', w:1.2, h:0.5, color:'#2d5a3d' },
  { gx:8, gy:9, type:'desk_white', w:1.2, h:0.5, color:'#2d5a3d' },
  // Deliverables pinboard
  { gx:12, gy:8, type:'wall_board', w:0.2, h:2, color:'#78350f' },
];

/** Draw a filled isometric top-face parallelogram */
function drawIsoTop(ctx, sx, sy, tw, th, color, alpha=1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx + tw/2, sy);
  ctx.lineTo(sx + tw,   sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx,        sy + th/2);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** Draw the left and right walls of a tile (for raised objects) */
function drawIsoWalls(ctx, sx, sy, tw, th, wallH, colorLeft, colorRight) {
  // Left wall
  ctx.fillStyle = colorLeft;
  ctx.beginPath();
  ctx.moveTo(sx,        sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx + tw/2, sy + th + wallH);
  ctx.lineTo(sx,        sy + th/2 + wallH);
  ctx.closePath();
  ctx.fill();
  // Right wall
  ctx.fillStyle = colorRight;
  ctx.beginPath();
  ctx.moveTo(sx + tw/2, sy + th);
  ctx.lineTo(sx + tw,   sy + th/2);
  ctx.lineTo(sx + tw,   sy + th/2 + wallH);
  ctx.lineTo(sx + tw/2, sy + th + wallH);
  ctx.closePath();
  ctx.fill();
}

/** Draw one zone tile */
function drawTile(ctx, gx, gy, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(gx, gy, cam);
  const zone = getZone(gx, gy);
  const floorColor = FLOOR_TINT[zone] || '#111';

  drawIsoTop(ctx, sx, sy, tw, th, floorColor);

  // Subtle grid lines
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(sx + tw/2, sy);
  ctx.lineTo(sx + tw,   sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx,        sy + th/2);
  ctx.closePath();
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Draw a furniture stub */
function drawFurniture(ctx, f, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(f.gx, f.gy, cam);
  const wH = WALL_H * cam.zoom * (f.h || 1) * 0.5;

  // Desk-top face
  const fw = tw * (f.w || 1) * 0.7;
  const fh = th * (f.w || 1) * 0.7;
  const ox = (tw - fw) / 2;
  const oy = (th - fh) / 2 + th * 0.1;
  drawIsoTop(ctx, sx + ox, sy + oy, fw, fh, f.color, 0.85);
  drawIsoWalls(ctx, sx + ox, sy + oy, fw, fh, wH,
    lighten(f.color, -20), lighten(f.color, -40));

  // Emissive glow for screens
  if (f.type === 'monitor_wall' || f.type === 'display_large' || f.type === 'server_rack') {
    ctx.globalAlpha = 0.25 + 0.1 * Math.sin(Date.now() * 0.003);
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(sx + tw/2, sy + oy - wH/2, tw * 0.3 * cam.zoom, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function lighten(hex, amount) {
  const r = Math.max(0, Math.min(255, parseInt(hex.slice(1,3),16) + amount));
  const g = Math.max(0, Math.min(255, parseInt(hex.slice(3,5),16) + amount));
  const b = Math.max(0, Math.min(255, parseInt(hex.slice(5,7),16) + amount));
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

/* ── Character rendering ─────────────────────────────────────────── */
const STATUS_GLOW = {
  working:          'rgba(59,130,246,0.45)',
  waiting_approval: 'rgba(245,158,11,0.45)',
  blocked:          'rgba(239,68,68,0.45)',
  failed:           'rgba(239,68,68,0.45)',
  idle:             'rgba(0,0,0,0)',
  scheduled:        'rgba(99,102,241,0.2)',
};

const STATUS_RING = {
  working:          '#3b82f6',
  waiting_approval: '#f59e0b',
  blocked:          '#ef4444',
  failed:           '#ef4444',
  idle:             '#374151',
  scheduled:        '#6366f1',
};

/** Draw one character at screen position */
function drawCharacter(ctx, cx, cy, agent, cam, t) {
  const z = cam.zoom;
  const bodyW = 28 * z;
  const bodyH = 52 * z;
  const headR = 14 * z;
  const status = (agent.status || agent.current_status || 'idle').toLowerCase();
  const color  = agent.color || '#4f46e5';
  const ring   = STATUS_RING[status] || '#374151';
  const glow   = STATUS_GLOW[status] || 'rgba(0,0,0,0)';
  const isWorking = status === 'working';
  const isWalking = agent._walking;

  // Subtle walking bob
  const bob = isWalking ? Math.sin(t * 8) * 3 * z : (isWorking ? Math.sin(t * 3) * 1.5 * z : 0);
  const lean = isWorking ? -3 * z : 0; // lean forward when working

  // Glow aura
  if (glow !== 'rgba(0,0,0,0)') {
    const grad = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, bodyH * 0.9);
    grad.addColorStop(0, glow);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + bob, bodyH * 0.75, bodyH * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Body — rounded rectangle (torso)
  ctx.fillStyle = lighten(color, -30);
  ctx.beginPath();
  ctx.roundRect(cx - bodyW/2 + lean, cy - bodyH/2 + bob, bodyW, bodyH, 7 * z);
  ctx.fill();

  // Shirt/clothing layer
  ctx.fillStyle = lighten(color, 10);
  ctx.beginPath();
  ctx.roundRect(cx - bodyW/2 + 2*z + lean, cy - bodyH/4 + bob, bodyW - 4*z, bodyH*0.55, 5*z);
  ctx.fill();

  // Head
  ctx.fillStyle = '#d4a57a';
  ctx.beginPath();
  ctx.arc(cx + lean, cy - bodyH/2 - headR*0.4 + bob, headR, 0, Math.PI*2);
  ctx.fill();

  // Hair
  ctx.fillStyle = lighten(color, -60);
  ctx.beginPath();
  ctx.arc(cx + lean, cy - bodyH/2 - headR*0.4 + bob, headR, -Math.PI, 0.1);
  ctx.fill();

  // Arms — working pose
  if (isWorking) {
    ctx.strokeStyle = '#d4a57a';
    ctx.lineWidth = 6 * z;
    ctx.lineCap = 'round';
    // Left arm forward (typing)
    ctx.beginPath();
    ctx.moveTo(cx - bodyW/2 + lean, cy + bob);
    ctx.lineTo(cx - bodyW/2 - 8*z + lean, cy + bodyH*0.2 + bob);
    ctx.stroke();
    // Right arm forward
    ctx.beginPath();
    ctx.moveTo(cx + bodyW/2 + lean, cy + bob);
    ctx.lineTo(cx + bodyW/2 + 8*z + lean, cy + bodyH*0.2 + bob);
    ctx.stroke();
  }

  // Legs
  ctx.fillStyle = lighten(color, -50);
  const legOff = isWalking ? Math.sin(t * 8) * 5 * z : 0;
  ctx.beginPath();
  ctx.roundRect(cx - bodyW/3 + lean, cy + bodyH/2 - 4*z + bob - legOff, bodyW/3 - 2*z, 18*z, 4*z);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(cx + 2*z + lean, cy + bodyH/2 - 4*z + bob + legOff, bodyW/3 - 2*z, 18*z, 4*z);
  ctx.fill();

  // Identity halo ring
  const ringY = cy - bodyH/2 - headR*2.2 + bob;
  const ringR = headR * 1.4;
  ctx.strokeStyle = ring;
  ctx.lineWidth = 3 * z;
  ctx.globalAlpha = 0.7 + 0.3 * Math.abs(Math.sin(t * 2));
  ctx.beginPath();
  ctx.ellipse(cx, ringY, ringR, ringR * 0.35, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Initials on body
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.max(10, 11 * z)}px Inter,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const initials = agent.initials || agent.display_name?.slice(0,2)?.toUpperCase() || '??';
  ctx.fillText(initials, cx + lean, cy + bob + 4 * z);
}

/* ── Deliverables Wall cards ─────────────────────────────────────── */
function drawDeliverableCard(ctx, idx, cam, text) {
  const base = worldToScreen(12 + idx * 0.3, 8 + idx * 0.2, cam);
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const cx = base.sx + tw * 0.5;
  const cy = base.sy - 30 * cam.zoom * idx;
  const w = 80 * cam.zoom; const h = 50 * cam.zoom;

  ctx.fillStyle = 'rgba(255,240,210,0.9)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(cx - w/2, cy - h, w, h, 5 * cam.zoom);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#1a1008';
  ctx.font = `bold ${8 * cam.zoom}px Inter,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (text || 'Output').slice(0, 14);
  ctx.fillText(label, cx, cy - h/2);
}

/* ── Zone label ─────────────────────────────────────────────────── */
function drawZoneLabel(ctx, zone, gx, gy, cam) {
  if (!ZONES[zone]?.label) return;
  const { sx, sy } = worldToScreen(gx, gy, cam);
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.font = `${Math.max(8, 9 * cam.zoom)}px Inter,sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ZONES[zone].label, sx + tw/2, sy + th/2);
}

/* ── Main render function ────────────────────────────────────────── */
const LABELED_ZONES = new Set();

export function renderWorld(canvas, agents, deliverables, cam, t) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width; const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // Background
  ctx.fillStyle = '#0a0a12';
  ctx.fillRect(0, 0, W, H);

  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;

  // Draw tiles back-to-front (painter's algorithm: low gy first, then low gx)
  LABELED_ZONES.clear();
  for (let gy = 0; gy < GRID.length; gy++) {
    for (let gx = 0; gx < 24; gx++) {
      const zone = GRID[gy]?.[gx];
      if (!zone || zone === '_') continue;
      drawTile(ctx, gx, gy, cam);

      // Zone label once per zone (center tile only)
      if (!LABELED_ZONES.has(zone) && cam.zoom > 0.55) {
        LABELED_ZONES.add(zone);
        // drawZoneLabel(ctx, zone, gx, gy, cam);
      }
    }
  }

  // Draw furniture
  for (const f of FURNITURE) {
    drawFurniture(ctx, f, cam);
  }

  // Draw deliverable cards on wall
  deliverables.slice(-5).forEach((d, i) => {
    drawDeliverableCard(ctx, i, cam, d.title || d.filename);
  });

  // Sort agents by gy + gx for correct overlap (back-to-front)
  const sorted = [...agents].sort((a, b) =>
    (a._gy + a._gx * 0.01) - (b._gy + b._gx * 0.01)
  );

  // Draw characters
  for (const agent of sorted) {
    if (agent._gy === undefined) continue;
    const { sx: cx, sy: cy } = charScreenPos(agent._gx, agent._gy, cam);
    drawCharacter(ctx, cx, cy, agent, cam, t);
  }
}
