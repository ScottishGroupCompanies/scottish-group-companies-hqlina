/**
 * IsoRenderer.js — Phase 3: High-fidelity Canvas2D isometric renderer.
 *
 * Replaces Phase 2 placeholder geometry with:
 *  - Rich architectural zones (warm floors, partial walls, glass dividers,
 *    windows, furniture, monitor glow, planted decor)
 *  - Premium soft-3D character sprites (SVG-quality Canvas paths)
 *  - Task-state lighting (amber approval, purple image studio, green publish)
 *  - Progressive label disclosure (names on hover/active only)
 *
 * Engine (SimCanvas.jsx) is UNCHANGED — this file only draws pixels.
 * All asset swaps happen here without touching simulation logic.
 *
 * Visual target:
 *   ENV1 (research + writing): dark walnut desks, slate rug, city windows, pendant lights
 *   ENV2 (approval + publishing): amber glass room, marble floor, green publishing desk
 *   CHAR1 (director): adult proportions, role clothing, identity halo, transparent bg
 */

import { TILE_W, TILE_H, worldToScreen, charScreenPos } from './isoMath.js';
import { GRID, GRID_H, getZone, ZONES } from './floorPlan.js';

/* ── Palette — matches approved style frames ─────────────────────── */
const P = {
  // Floors
  floor_concrete:   '#c8bfb4',
  floor_wood:       '#b8916a',
  floor_slate:      '#8a9baa',
  floor_marble:     '#d8d0c8',
  floor_dark:       '#2a2030',
  floor_approval:   '#c4a870',
  floor_publish:    '#d0d8d0',
  floor_collab:     '#b4b4c8',

  // Walls
  wall_cream:       '#f0ece4',
  wall_walnut:      '#5c3d2e',
  wall_glass:       'rgba(180,210,240,0.22)',
  wall_dark:        '#1a1428',

  // Zone accent lighting
  glow_research:    'rgba(20,180,180,0.18)',
  glow_writing:     'rgba(100,100,220,0.18)',
  glow_image:       'rgba(160,80,220,0.28)',
  glow_qa:          'rgba(200,140,20,0.15)',
  glow_approval:    'rgba(245,158,11,0.35)',
  glow_publish:     'rgba(16,185,129,0.20)',
  glow_dev:         'rgba(20,160,80,0.15)',
  glow_director:    'rgba(180,140,40,0.12)',

  // Furniture
  desk_walnut:      '#7c5a3a',
  desk_light:       '#c8bfb4',
  desk_white:       '#eaebe8',
  desk_dark:        '#2a2030',
  chair_dark:       '#363636',
  chair_leather:    '#5c3a28',
  monitor_bg:       '#0a0e18',
  monitor_rim:      '#303040',
  server_dark:      '#1a2030',
  rug_slate:        '#5a6f82',
  rug_warm:         '#8a7060',
  table_glass:      'rgba(160,220,255,0.35)',

  // Lighting
  window_sky:       '#b8d4f0',
  window_city:      '#7090b8',
  pendant_warm:     '#f0c060',
  shadow:           'rgba(0,0,0,0.18)',
};

/* ── Zone floor/wall mapping ─────────────────────────────────────── */
const ZONE_STYLE = {
  director:     { floor: P.floor_wood,     wall: P.wall_walnut,  rug: P.rug_warm,    glow: P.glow_director  },
  research:     { floor: P.floor_concrete, wall: P.wall_cream,   rug: P.rug_slate,   glow: P.glow_research  },
  writing:      { floor: P.floor_concrete, wall: P.wall_cream,   rug: P.rug_slate,   glow: P.glow_writing   },
  image:        { floor: P.floor_dark,     wall: P.wall_dark,    rug: null,          glow: P.glow_image     },
  dev:          { floor: P.floor_dark,     wall: P.wall_dark,    rug: null,          glow: P.glow_dev       },
  qa:           { floor: P.floor_concrete, wall: P.wall_cream,   rug: P.rug_warm,    glow: P.glow_qa        },
  approval:     { floor: P.floor_approval, wall: '#c4a044',      rug: null,          glow: P.glow_approval  },
  publishing:   { floor: P.floor_publish,  wall: P.wall_cream,   rug: null,          glow: P.glow_publish   },
  collab:       { floor: P.floor_collab,   wall: P.wall_cream,   rug: P.rug_slate,   glow: 'rgba(0,0,0,0)'  },
  deliverables: { floor: P.floor_wood,     wall: P.wall_walnut,  rug: null,          glow: 'rgba(0,0,0,0)'  },
  corridor:     { floor: P.floor_concrete, wall: P.wall_cream,   rug: null,          glow: 'rgba(0,0,0,0)'  },
  empty:        { floor: null,             wall: null,           rug: null,          glow: null             },
};

/* ── Geometry helpers ────────────────────────────────────────────── */
function isoTop(ctx, sx, sy, tw, th, color, alpha = 1) {
  if (!color) return;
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

function isoWallLeft(ctx, sx, sy, tw, th, wallH, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx,        sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx + tw/2, sy + th + wallH);
  ctx.lineTo(sx,        sy + th/2 + wallH);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function isoWallRight(ctx, sx, sy, tw, th, wallH, color, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx + tw,   sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx + tw/2, sy + th + wallH);
  ctx.lineTo(sx + tw,   sy + th/2 + wallH);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

function darken(hex, amt) {
  if (!hex || hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const c = hex.replace('#','');
  const r = Math.max(0, parseInt(c.slice(0,2),16) + amt);
  const g = Math.max(0, parseInt(c.slice(2,4),16) + amt);
  const b = Math.max(0, parseInt(c.slice(4,6),16) + amt);
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

/* ── Furniture drawing ───────────────────────────────────────────── */
function drawDesk(ctx, sx, sy, tw, th, cam, color = P.desk_walnut, w = 0.7) {
  const z = cam.zoom;
  const fw = tw * w; const fh = th * w;
  const ox = (tw - fw) / 2; const oy = th * 0.15;
  const wallH = 14 * z;

  // Desktop
  isoTop(ctx, sx + ox, sy + oy, fw, fh, color);
  // Legs / front face
  isoWallLeft(ctx,  sx + ox, sy + oy, fw, fh, wallH, darken(color, -30));
  isoWallRight(ctx, sx + ox, sy + oy, fw, fh, wallH, darken(color, -50));

  // Monitor
  const mx = sx + ox + fw * 0.35; const my = sy + oy - 22 * z;
  const mw = fw * 0.38; const mh = 20 * z;
  ctx.fillStyle = P.monitor_rim;
  ctx.beginPath(); ctx.roundRect(mx - mw/2, my - mh, mw, mh, 3 * z); ctx.fill();
  ctx.fillStyle = P.monitor_bg;
  ctx.beginPath(); ctx.roundRect(mx - mw/2 + 2*z, my - mh + 2*z, mw - 4*z, mh - 4*z, 2*z); ctx.fill();
}

function drawChair(ctx, sx, sy, tw, th, cam, color = P.chair_dark) {
  const z = cam.zoom;
  const cx = sx + tw * 0.55; const cy = sy + th * 0.65;
  const r = 8 * z;
  // Seat
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, r, r * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Back
  ctx.fillStyle = darken(color, -20);
  ctx.fillRect(cx - r * 0.6, cy - r * 1.4, r * 1.2, r * 1.0);
}

function drawPlant(ctx, sx, sy, tw, th, cam, side = 'left') {
  const z = cam.zoom;
  const px = sx + (side === 'left' ? tw * 0.15 : tw * 0.85);
  const py = sy + th * 0.6;
  // Pot
  ctx.fillStyle = '#c8a870';
  ctx.beginPath(); ctx.roundRect(px - 6*z, py, 12*z, 10*z, 2*z); ctx.fill();
  // Leaves
  ctx.fillStyle = '#4a8a4a';
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 - Math.PI/4;
    ctx.beginPath();
    ctx.ellipse(px + Math.cos(angle)*7*z, py - 4*z + Math.sin(angle)*4*z, 6*z, 4*z, angle, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPendantLight(ctx, sx, sy, tw, th, cam, color = P.pendant_warm) {
  const z = cam.zoom;
  const lx = sx + tw * 0.5; const ly = sy + th * 0.15;
  // Shade
  ctx.fillStyle = '#8a7030';
  ctx.beginPath();
  ctx.moveTo(lx, ly - 2*z);
  ctx.lineTo(lx - 8*z, ly + 10*z);
  ctx.lineTo(lx + 8*z, ly + 10*z);
  ctx.closePath(); ctx.fill();
  // Glow
  const grad = ctx.createRadialGradient(lx, ly + 10*z, 0, lx, ly + 10*z, 28*z);
  grad.addColorStop(0, `${color}60`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.ellipse(lx, ly + 20*z, 28*z, 16*z, 0, 0, Math.PI * 2); ctx.fill();
}

function drawWindow(ctx, sx, sy, tw, th, cam, side = 'right') {
  const z = cam.zoom;
  const wallH = 50 * z;
  // Window frame on the right wall
  if (side === 'right') {
    ctx.fillStyle = '#8aa8c0';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.moveTo(sx + tw,     sy + th/2);
    ctx.lineTo(sx + tw/2,   sy + th);
    ctx.lineTo(sx + tw/2,   sy + th - wallH * 0.6);
    ctx.lineTo(sx + tw,     sy + th/2 - wallH * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    // City silhouette
    ctx.fillStyle = '#7090b8';
    ctx.globalAlpha = 0.3;
    for (let i = 0; i < 3; i++) {
      const bx = sx + tw * (0.65 + i * 0.12);
      const by = sy + th * (0.6 - i * 0.05);
      const bh = (10 + i * 8) * z;
      const bw = 6 * z;
      ctx.fillRect(bx, by - bh, bw, bh);
    }
    ctx.globalAlpha = 1;
  }
}

function drawGlassPartition(ctx, sx, sy, tw, th, cam) {
  const z = cam.zoom;
  const wallH = 40 * z;
  ctx.fillStyle = 'rgba(180,220,255,0.15)';
  ctx.strokeStyle = 'rgba(180,220,255,0.45)';
  ctx.lineWidth = 1.5 * z;
  // Left partition face
  ctx.beginPath();
  ctx.moveTo(sx,        sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx + tw/2, sy + th - wallH);
  ctx.lineTo(sx,        sy + th/2 - wallH);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
}

function drawServerRack(ctx, sx, sy, tw, th, cam) {
  const z = cam.zoom;
  const rx = sx + tw * 0.35; const ry = sy + th * 0.1;
  const rw = tw * 0.3; const rh = 46 * z;
  ctx.fillStyle = '#1a2030';
  ctx.beginPath(); ctx.roundRect(rx, ry - rh, rw, rh, 3*z); ctx.fill();
  // LED strips
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#00ff88' : '#0088ff';
    ctx.globalAlpha = 0.7;
    ctx.fillRect(rx + 4*z, ry - rh + 6*z + i * 8*z, rw - 8*z, 3*z);
  }
  ctx.globalAlpha = 1;
}

function drawRoundTable(ctx, sx, sy, tw, th, cam, color = P.table_glass) {
  const z = cam.zoom;
  const cx = sx + tw * 0.5; const cy = sy + th * 0.55;
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(180,220,255,0.6)';
  ctx.lineWidth = 2 * z;
  ctx.beginPath();
  ctx.ellipse(cx, cy, tw * 0.3, th * 0.25, 0, 0, Math.PI * 2);
  ctx.fill(); ctx.stroke();
}

function drawApprovalCard(ctx, cx, cy, cam) {
  const z = cam.zoom;
  const w = 60 * z; const h = 38 * z;
  ctx.fillStyle = 'rgba(255,240,200,0.92)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1.5 * z;
  ctx.beginPath(); ctx.roundRect(cx - w/2, cy - h - 10*z, w, h, 4*z); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#92400e';
  ctx.font = `bold ${9*z}px Inter,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('APPROVAL', cx, cy - h/2 - 10*z);
  ctx.fillStyle = '#1e3a1e';
  ctx.font = `${7*z}px Inter,sans-serif`;
  ctx.fillText('WF-2026-001', cx, cy - h/2 - 10*z + 12*z);
}

function drawDeliverablePin(ctx, cx, cy, label, cam) {
  const z = cam.zoom;
  const w = 72 * z; const h = 44 * z;
  ctx.fillStyle = 'rgba(255,252,240,0.93)';
  ctx.strokeStyle = '#c2a060';
  ctx.lineWidth = 1.5 * z;
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 4 * z;
  ctx.beginPath(); ctx.roundRect(cx - w/2, cy - h - 4*z, w, h, 4*z); ctx.fill(); ctx.stroke();
  ctx.shadowBlur = 0;
  // Push pin
  ctx.fillStyle = '#e04040';
  ctx.beginPath(); ctx.arc(cx, cy - h - 4*z, 4*z, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = '#5a3a10';
  ctx.font = `bold ${8*z}px Inter,sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText((label || 'Output').slice(0,12), cx, cy - h/2 - 4*z + 4*z);
}

/* ── Background plane (sky / city view behind grid) ─────────────── */
function drawBackground(ctx, W, H, cam) {
  // Warm cream architectural background — not black void
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#b8cce0');
  grad.addColorStop(0.4, '#d8e4f0');
  grad.addColorStop(1, '#e8e0d8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
}

/* ── Floor tile rendering ────────────────────────────────────────── */
function drawFloorTile(ctx, gx, gy, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(gx, gy, cam);
  const zone = getZone(gx, gy);
  const zs = ZONE_STYLE[zone];
  if (!zs || !zs.floor) return;

  // Floor face
  isoTop(ctx, sx, sy, tw, th, zs.floor);

  // Subtle tile edge
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = '#000';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(sx + tw/2, sy);
  ctx.lineTo(sx + tw,   sy + th/2);
  ctx.lineTo(sx + tw/2, sy + th);
  ctx.lineTo(sx,        sy + th/2);
  ctx.closePath(); ctx.stroke();
  ctx.globalAlpha = 1;

  // Zone glow overlay
  if (zs.glow && zs.glow !== 'rgba(0,0,0,0)') {
    isoTop(ctx, sx, sy, tw, th, zs.glow, 1);
  }
}

/* ── Zone rug decoration ─────────────────────────────────────────── */
function drawRug(ctx, gx, gy, cam, color) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(gx, gy, cam);
  const pad = tw * 0.12;
  isoTop(ctx, sx + pad, sy + th * 0.06, tw - pad*2, th * 0.88, color, 0.55);
}

/* ── Wall segment rendering ──────────────────────────────────────── */
function drawWallSegment(ctx, gx, gy, cam, which) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(gx, gy, cam);
  const wallH = 38 * cam.zoom;
  const zone = getZone(gx, gy);
  const zs = ZONE_STYLE[zone];
  const wallCol = zs?.wall || P.wall_cream;

  if (which === 'left')  isoWallLeft(ctx,  sx, sy, tw, th, wallH, darken(wallCol, -20), 0.9);
  if (which === 'right') isoWallRight(ctx, sx, sy, tw, th, wallH, darken(wallCol, -40), 0.9);
}

/* ── Furniture layout map ────────────────────────────────────────── */
// [ gx, gy, type, params ]
const FURNITURE_MAP = [
  // Director desk
  [1, 1, 'desk', { color: P.desk_walnut, w: 0.8 }],
  [1, 1, 'chair', {}],
  [0, 0, 'plant', { side: 'right' }],
  [1, 0, 'pendant', {}],

  // Research desks
  [5, 0, 'desk', { color: P.desk_walnut, w: 0.75 }],
  [5, 0, 'chair', {}],
  [6, 1, 'desk', { color: P.desk_walnut, w: 0.75 }],
  [6, 1, 'chair', {}],
  [7, 0, 'desk', { color: P.desk_walnut, w: 0.75 }],
  [7, 0, 'chair', {}],
  [5, 0, 'pendant', {}],
  [8, 1, 'pendant', {}],
  [9, 0, 'plant', {}],

  // Writing desks
  [11, 0, 'desk', { color: P.desk_walnut, w: 0.8 }],
  [11, 0, 'chair', {}],
  [12, 1, 'desk', { color: P.desk_walnut, w: 0.8 }],
  [12, 1, 'chair', {}],
  [11, 0, 'pendant', {}],
  [13, 1, 'plant', {}],

  // Image studio — dark desk + large display
  [15, 2, 'server', {}], // render station
  [16, 2, 'desk', { color: P.desk_dark, w: 0.7 }],

  // Dev / automation
  [17, 5, 'server', {}],
  [6,  5, 'desk', { color: P.desk_dark, w: 0.7 }],
  [6,  5, 'chair', {}],

  // QA desks
  [9,  5, 'desk', { color: P.desk_walnut, w: 0.75 }],
  [9,  5, 'chair', {}],
  [10, 5, 'desk', { color: P.desk_walnut, w: 0.75 }],
  [10, 5, 'chair', {}],
  [10, 5, 'pendant', {}],

  // Collab round table
  [6, 4, 'roundtable', {}],
  [5, 4, 'plant', {}],
  [7, 4, 'plant', { side:'right' }],

  // Approval room
  [2, 8, 'roundtable', {}],
  [1, 8, 'chair', {}],
  [3, 8, 'chair', {}],
  [2, 8, 'pendant', {}],

  // Publishing
  [7, 8, 'desk', { color: P.desk_white, w: 0.8 }],
  [7, 8, 'chair', {}],
  [8, 9, 'desk', { color: P.desk_white, w: 0.8 }],
  [8, 9, 'chair', {}],
  [8, 9, 'plant', {}],

  // Deliverables wall
  [12, 8, 'plant', { side: 'left' }],
  [12, 9, 'plant', { side: 'right' }],
];

/* ── Furniture drawing dispatch ──────────────────────────────────── */
function drawFurnitureItem(ctx, gx, gy, type, params, cam) {
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  const { sx, sy } = worldToScreen(gx, gy, cam);

  switch (type) {
    case 'desk':      drawDesk(ctx, sx, sy, tw, th, cam, params.color, params.w); break;
    case 'chair':     drawChair(ctx, sx, sy, tw, th, cam); break;
    case 'plant':     drawPlant(ctx, sx, sy, tw, th, cam, params.side); break;
    case 'pendant':   drawPendantLight(ctx, sx, sy, tw, th, cam); break;
    case 'roundtable':drawRoundTable(ctx, sx, sy, tw, th, cam); break;
    case 'server':    drawServerRack(ctx, sx, sy, tw, th, cam); break;
    case 'window':    drawWindow(ctx, sx, sy, tw, th, cam); break;
    case 'glass':     drawGlassPartition(ctx, sx, sy, tw, th, cam); break;
  }
}

/* ── Character rendering — Phase 3 premium SVG-quality ───────────── */
// Status colors for halo + aura
const HALO_COLOR = {
  working:          '#3b82f6',
  waiting_approval: '#f59e0b',
  blocked:          '#ef4444',
  failed:           '#ef4444',
  idle:             '#64748b',
  scheduled:        '#6366f1',
  WORKING:          '#3b82f6',
  IDLE:             '#64748b',
  NEEDS_APPROVAL:   '#f59e0b',
  BLOCKED:          '#ef4444',
  FAILED:           '#ef4444',
};

// Role clothing colors (outer suit)
const ROLE_COLOR = {
  'sgc-director':              ['#1e3a6e', '#2a4a8e'],  // navy suit
  'ssg-brand-lead':            ['#1a5070', '#24678a'],  // teal suit
  'ssg-classes':               ['#3d2a7a', '#5040a0'],  // indigo
  'ssg-church-restoration':    ['#2d4a20', '#3d6030'],  // forest green
  'swt-brand-lead':            ['#0a4060', '#1060a0'],  // cyan-dark
  'shi-brand-lead':            ['#4a2070', '#6030a0'],  // violet
  'picture-framing-brand-lead':['#6020a0', '#8030c0'],  // purple
  'web-builder':               ['#1a5045', '#246860'],  // teal-dark
  'content-seo':               ['#5a4010', '#786020'],  // amber-dark
  'qa-controller':             ['#6a1515', '#901e1e'],  // red-dark
  // Workers
  'ssg-classes-keyword-research':   ['#1a3568', '#2a4888'],
  'ssg-classes-content-strategist': ['#3a2078', '#4a3090'],
  'ssg-classes-blog-writer':        ['#1e2870', '#2e3888'],
  'ssg-classes-hero-image':         ['#4a1a7a', '#6020a0'],
  'ssg-classes-seo-qa':             ['#5a3800', '#7a5000'],
  'ssg-classes-editorial-qa':       ['#5a3000', '#7a4000'],
  'ssg-classes-blog-publisher':     ['#0a4020', '#126030'],
  'ssg-classes-reporting':          ['#2a3040', '#3a4050'],
  'pfwks-seo-creator':              ['#502a70', '#683890'],
  'pfwks-hero-generator':           ['#6a1850', '#8a2060'],
  'pfwks-fb-poster':                ['#0a3080', '#1040a0'],
  'pfwks-ig-poster':                ['#6a1240', '#901650'],
  'pfwks-pin-poster':               ['#6a0c10', '#901010'],
  'pfwks-video-producer':           ['#3a1878', '#5020a0'],
};

function getClothingColor(agentId) {
  return ROLE_COLOR[agentId] || ['#2a3a5a', '#3a4a7a'];
}

/** Draw one Phase 3 character — premium soft-3D style */
function drawCharacter(ctx, cx, cy, agent, cam, t) {
  const z = cam.zoom;
  const status  = (agent.status || agent.current_status || 'idle').toLowerCase();
  const haloCol = HALO_COLOR[agent.status || agent.current_status] || HALO_COLOR.idle;
  const [suit1, suit2] = getClothingColor(agent.id);
  const isWorking  = status === 'working';
  const isApproval = status === 'waiting_approval';
  const isBlocked  = status === 'blocked' || status === 'failed';
  const isWalking  = agent._walking;

  // Animation
  const pulse  = Math.sin(t * 2.5) * 0.5 + 0.5;          // 0-1, slow
  const breathe = Math.sin(t * 1.2) * 1.2 * z;            // subtle body sway
  const walkBob = isWalking ? Math.sin(t * 7.5) * 3.5 * z : 0;
  const bob = breathe + walkBob;
  const lean = isWorking ? -4 * z : 0;                     // forward working lean

  // Scale body to be prominently visible
  const hs = 1.0; // horizontal scale multiplier
  const BodyW = 22 * z * hs;
  const BodyH = 44 * z;
  const HeadR = 12 * z;
  const LegH  = 18 * z;

  const bx = cx + lean;
  const by = cy + bob;

  // 1. Task aura glow
  if (isWorking || isApproval || isBlocked) {
    const auraColor = isBlocked ? 'rgba(239,68,68,0.22)' : isApproval ? 'rgba(245,158,11,0.28)' : 'rgba(59,130,246,0.24)';
    const ar = 38 * z * (1 + pulse * 0.12);
    const grad = ctx.createRadialGradient(bx, by, 0, bx, by, ar);
    grad.addColorStop(0, auraColor); grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.ellipse(bx, by, ar, ar * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 2. Legs
  const legSplit = isWalking ? Math.sin(t * 7.5) * 5 * z : 0;
  ctx.fillStyle = darken(suit1, -25);
  // Left leg
  ctx.beginPath(); ctx.roundRect(bx - BodyW/2 + 2*z, by + BodyH/2, BodyW/2 - 3*z, LegH - legSplit, 3*z); ctx.fill();
  // Right leg
  ctx.beginPath(); ctx.roundRect(bx + 2*z, by + BodyH/2, BodyW/2 - 3*z, LegH + legSplit, 3*z); ctx.fill();

  // Shoes
  ctx.fillStyle = '#222';
  ctx.beginPath(); ctx.roundRect(bx - BodyW/2 + 1*z, by + BodyH/2 + LegH - legSplit - 4*z, BodyW/2 - 1*z, 5*z, 2*z); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx + 2*z, by + BodyH/2 + LegH + legSplit - 4*z, BodyW/2 - 1*z, 5*z, 2*z); ctx.fill();

  // 3. Torso — suit jacket
  ctx.fillStyle = suit1;
  ctx.beginPath(); ctx.roundRect(bx - BodyW/2, by - BodyH/4, BodyW, BodyH * 0.75, 6*z); ctx.fill();

  // Shirt / tie visible center strip
  ctx.fillStyle = '#e8e8ee';
  ctx.beginPath(); ctx.roundRect(bx - 4*z, by - BodyH/4 + 4*z, 8*z, BodyH * 0.45, 2*z); ctx.fill();
  // Tie
  ctx.fillStyle = '#8a1020';
  ctx.beginPath(); ctx.moveTo(bx - 2*z, by - BodyH/4 + 6*z); ctx.lineTo(bx + 2*z, by - BodyH/4 + 6*z);
  ctx.lineTo(bx + 3*z, by - BodyH/4 + BodyH * 0.38); ctx.lineTo(bx - 3*z, by - BodyH/4 + BodyH * 0.38);
  ctx.closePath(); ctx.fill();

  // Lapels
  ctx.fillStyle = suit2;
  ctx.beginPath(); ctx.moveTo(bx - BodyW/2, by - BodyH/4); ctx.lineTo(bx - 4*z, by - BodyH/4 + 12*z);
  ctx.lineTo(bx - 4*z, by - BodyH/4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(bx + BodyW/2, by - BodyH/4); ctx.lineTo(bx + 4*z, by - BodyH/4 + 12*z);
  ctx.lineTo(bx + 4*z, by - BodyH/4); ctx.closePath(); ctx.fill();

  // 4. Arms
  ctx.strokeStyle = '#d4a57a'; ctx.lineWidth = 7 * z; ctx.lineCap = 'round';
  if (isWorking) {
    // Both arms forward to keyboard
    ctx.beginPath(); ctx.moveTo(bx - BodyW/2, by + 2*z); ctx.lineTo(bx - BodyW/2 - 10*z, by + 16*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + BodyW/2, by + 2*z); ctx.lineTo(bx + BodyW/2 + 10*z, by + 16*z); ctx.stroke();
  } else if (isApproval) {
    // Arms slightly raised / open
    ctx.beginPath(); ctx.moveTo(bx - BodyW/2, by);       ctx.lineTo(bx - BodyW/2 - 12*z, by - 8*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + BodyW/2, by);       ctx.lineTo(bx + BodyW/2 + 12*z, by - 8*z); ctx.stroke();
  } else {
    // Relaxed at sides
    ctx.beginPath(); ctx.moveTo(bx - BodyW/2, by + 2*z); ctx.lineTo(bx - BodyW/2 - 6*z, by + 14*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + BodyW/2, by + 2*z); ctx.lineTo(bx + BodyW/2 + 6*z, by + 14*z); ctx.stroke();
  }

  // 5. Head
  const hx = bx; const hy = by - BodyH/4 - HeadR - 2*z;
  // Hair
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.arc(hx, hy, HeadR, -Math.PI * 0.9, 0.1); ctx.fill();
  // Skin
  ctx.fillStyle = '#d4a57a';
  ctx.beginPath(); ctx.arc(hx, hy, HeadR, 0, Math.PI * 2); ctx.fill();
  // Hair top (overlay)
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.arc(hx, hy, HeadR, -Math.PI * 1.05, -Math.PI * 0.05); ctx.fill();
  // Eyes
  ctx.fillStyle = '#1a1a2a';
  ctx.beginPath(); ctx.arc(hx - 4*z, hy - 1*z, 2*z, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + 4*z, hy - 1*z, 2*z, 0, Math.PI * 2); ctx.fill();
  // Smile (idle) / focused (working)
  ctx.strokeStyle = '#7a4a2a'; ctx.lineWidth = 1.5 * z;
  if (isWorking) {
    // Straight focused line
    ctx.beginPath(); ctx.moveTo(hx - 4*z, hy + 5*z); ctx.lineTo(hx + 4*z, hy + 5*z); ctx.stroke();
  } else {
    // Smile
    ctx.beginPath(); ctx.arc(hx, hy + 3*z, 4*z, 0.1, Math.PI - 0.1); ctx.stroke();
  }

  // 6. Identity halo ring
  const haloY = hy - HeadR - 8*z;
  const haloR = HeadR * 1.5;
  const haloAlpha = isWorking || isApproval ? 0.85 + pulse * 0.15 : 0.45 + pulse * 0.1;
  ctx.strokeStyle = haloCol;
  ctx.lineWidth = 3 * z;
  ctx.globalAlpha = haloAlpha;
  ctx.beginPath(); ctx.ellipse(hx, haloY, haloR, haloR * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
  // Halo glow
  ctx.strokeStyle = haloCol;
  ctx.lineWidth = 8 * z;
  ctx.globalAlpha = (isWorking || isApproval ? 0.22 : 0.08) * pulse;
  ctx.beginPath(); ctx.ellipse(hx, haloY, haloR, haloR * 0.32, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.globalAlpha = 1;

  // 7. Blocked / failed indicator
  if (isBlocked) {
    ctx.fillStyle = '#ef4444';
    ctx.font = `bold ${14 * z}px Inter,sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('⚠', hx, haloY - 12*z);
  }
}

/* ── Deliverables wall ───────────────────────────────────────────── */
function drawDeliverablesWall(ctx, deliverables, cam) {
  const items = (deliverables || []).slice(-4);
  items.forEach((d, i) => {
    const gx = 12 + Math.floor(i / 2) * 0.5;
    const gy = 8 + (i % 2) * 0.5;
    const { sx, sy } = worldToScreen(gx, gy, cam);
    const tw = TILE_W * cam.zoom;
    const th = TILE_H * cam.zoom;
    drawDeliverablePin(ctx, sx + tw/2, sy + th/4 - 20 * cam.zoom, d.title || d.filename, cam);
  });
}

/* ── Approval card overlay ───────────────────────────────────────── */
function drawApprovalOverlay(ctx, approvals, cam) {
  if (!approvals || approvals.length === 0) return;
  const { sx, sy } = worldToScreen(2, 8, cam);
  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;
  drawApprovalCard(ctx, sx + tw/2, sy + th/2, cam);
}

/* ── Zone boundary walls ─────────────────────────────────────────── */
// Simplified: draw walls on zone borders only
const WALL_LEFT_ROWS  = new Set(['0,0','1,0','2,0','0,1','1,1','2,1','4,8','4,9','3,8','3,9']);
const WALL_RIGHT_COLS = new Set(['4,0','4,1','10,0','10,1','14,2','14,3','20,5','20,6']);

/* ── Main render entry ───────────────────────────────────────────── */
export function renderWorld(canvas, agents, deliverables, approvals, cam, t) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width / (window.devicePixelRatio || 1);
  const H = canvas.height / (window.devicePixelRatio || 1);

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Sky / city background (warm, not black)
  drawBackground(ctx, canvas.width, canvas.height, cam);

  const tw = TILE_W * cam.zoom;
  const th = TILE_H * cam.zoom;

  // PASS 1: Floors + rug zone tints (back-to-front)
  for (let gy = 0; gy < GRID_H; gy++) {
    for (let gx = 0; gx < 24; gx++) {
      const row = GRID[gy];
      if (!row || !row[gx] || row[gx] === '_') continue;
      drawFloorTile(ctx, gx, gy, cam);
      const zone = getZone(gx, gy);
      const zs = ZONE_STYLE[zone];
      if (zs?.rug) {
        // Draw rug on specific center tiles of each zone
        if ((gx === 6 || gx === 7) && (gy === 0 || gy === 1)) drawRug(ctx, gx, gy, cam, zs.rug);
        if ((gx === 11 || gx === 12) && gy === 1) drawRug(ctx, gx, gy, cam, zs.rug);
        if (gx === 9 && gy === 4) drawRug(ctx, gx, gy, cam, zs.rug);
        if (gx === 10 && gy === 5) drawRug(ctx, gx, gy, cam, zs.rug);
      }
    }
  }

  // PASS 2: Furniture (desks, chairs, plants, lights)
  const FURN_BY_ROW = {};
  for (const [gx, gy, type, params] of FURNITURE_MAP) {
    if (!FURN_BY_ROW[gy]) FURN_BY_ROW[gy] = [];
    FURN_BY_ROW[gy].push({ gx, gy, type, params });
  }
  const rows = Object.keys(FURN_BY_ROW).map(Number).sort((a, b) => a - b);
  for (const gy of rows) {
    for (const f of FURN_BY_ROW[gy]) {
      drawFurnitureItem(ctx, f.gx, f.gy, f.type, f.params, cam);
    }
  }

  // PASS 3: Glass partitions between zones
  const GLASS_TILES = [[4,0],[4,1],[4,2],[10,0],[10,1],[14,5],[14,6]];
  for (const [gx, gy] of GLASS_TILES) {
    const { sx, sy } = worldToScreen(gx, gy, cam);
    drawGlassPartition(ctx, sx, sy, tw, th, cam);
  }

  // PASS 4: City windows on outer edge tiles
  const WINDOW_TILES = [[0,0],[0,1],[0,2],[3,2],[3,3]];
  for (const [gx, gy] of WINDOW_TILES) {
    const { sx, sy } = worldToScreen(gx, gy, cam);
    drawWindow(ctx, sx, sy, tw, th, cam, 'right');
  }

  // PASS 5: Deliverables wall cards
  drawDeliverablesWall(ctx, deliverables, cam);

  // PASS 6: Approval card (when approval pending)
  drawApprovalOverlay(ctx, approvals, cam);

  // PASS 7: Characters (painter order: lowest gy+gx first = furthest back)
  const sortedAgents = [...agents]
    .filter(a => a._gy !== undefined)
    .sort((a, b) => (a._gy + a._gx * 0.01) - (b._gy + b._gx * 0.01));

  for (const agent of sortedAgents) {
    // Global view: skip idle pipeline workers (show as station glow instead)
    if (cam.zoom < 0.65 && agent._isWorker && agent.status === 'idle' && !agent._walking) continue;

    const { sx: acx, sy: acy } = charScreenPos(agent._gx, agent._gy, cam);
    // Clip to canvas
    if (acx < -80*cam.zoom || acx > canvas.width/(window.devicePixelRatio||1) + 80*cam.zoom) continue;
    if (acy < -120*cam.zoom || acy > canvas.height/(window.devicePixelRatio||1) + 60*cam.zoom) continue;
    drawCharacter(ctx, acx, acy, agent, cam, t);
  }
}
