/**
 * IsoRenderer.js — Phase A: Illustrated isometric office matching reference style.
 *
 * Visual target: Reference 4 (illustrated isometric HQ with walls, detail characters).
 * Style: warm illustrated, not photorealistic. Gold-frame glass walls, walnut desks,
 *   concrete floors, large windows, hanging pendants, glowing workflow arrows.
 *
 * Architecture: pure Canvas2D painter — draw back walls → floors → walls → furniture
 *   → workflow arrows → agents. Everything in painter's order for correct overlap.
 *
 * Engine (SimCanvas, pathfinding, stationMap, floorPlan) completely untouched.
 */

import { TILE_W, TILE_H, worldToScreen, charScreenPos } from './isoMath.js';
import { GRID, GRID_H, GRID_W, getZone, ZONES, ZONE_CENTERS } from './floorPlan.js';

/* ── Design tokens ─────────────────────────────────────────────── */
const C = {
  // Floor materials
  flr_concrete:  '#d4cec6', flr_wood:      '#c8a870', flr_marble:    '#ddd8d0',
  flr_dark:      '#2a2030', flr_amber:     '#d4a84a', flr_slate:     '#9aacb8',
  flr_publish:   '#d0ddd0', flr_collab:    '#c8c8dc',

  // Back walls
  wall_cream:    '#f4f0e8', wall_warm:     '#ede0cc', wall_dark:     '#1e1a2e',
  wall_glass:    '#e8f4fc', wall_amber:    '#fdf0d0', wall_green:    '#e8f4ec',

  // Glass partition framing (gold, per reference)
  glass_frame:   '#c8a030', glass_fill:    'rgba(200,240,255,0.18)', glass_stroke: 'rgba(200,240,255,0.55)',

  // Furniture
  desk_walnut:   '#8B6440', desk_white:    '#e8e8e4', desk_dark:     '#2a2030',
  desk_top:      '#a07850', desk_drawer:   '#7a5030',
  chair_dark:    '#3a3a3a', chair_blue:    '#2a4a7a', chair_leather: '#5a3820',
  monitor_dark:  '#18181e', monitor_glow:  '#0a1428',
  laptop_body:   '#d0d0d0', laptop_screen: '#c8e4ff',

  // Zone accent lighting
  glow_research: 'rgba(40,160,255,0.13)',  glow_writing:  'rgba(120,100,230,0.12)',
  glow_image:    'rgba(160,60,240,0.22)',  glow_approval: 'rgba(240,160,20,0.30)',
  glow_publish:  'rgba(30,200,120,0.15)', glow_pfw:      'rgba(160,40,220,0.14)',
  glow_server:   'rgba(40,200,80,0.12)',

  // Workflow arrows
  arrow_rsch:   '#22d3ee', arrow_write:   '#4ade80', arrow_image:   '#c084fc',
  arrow_qa:     '#f59e0b', arrow_approve: '#f97316', arrow_pub:     '#34d399',

  // Status halos
  halo_working:  '#22c55e', halo_approval: '#f59e0b', halo_blocked:  '#ef4444',
  halo_idle:     '#64748b', halo_sched:    '#6366f1',

  // Character skin tones (varied)
  skin: ['#d4a070','#c08858','#e8c090','#b07848','#ddc098'],
  hair: ['#1a0e08','#2a1a10','#4a3020','#0a0808','#3a2a18'],
};

/* ── Geometry primitives ────────────────────────────────────────── */
const isoTop=(ctx,sx,sy,tw,th,fill,alpha=1)=>{
  if(!fill)return; ctx.globalAlpha=alpha; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw/2,sy+th); ctx.lineTo(sx,sy+th/2); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
};
const isoL=(ctx,sx,sy,tw,th,h,fill,alpha=1)=>{
  if(!fill)return; ctx.globalAlpha=alpha; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
  ctx.lineTo(sx+tw/2,sy+th+h); ctx.lineTo(sx,sy+th/2+h); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
};
const isoR=(ctx,sx,sy,tw,th,h,fill,alpha=1)=>{
  if(!fill)return; ctx.globalAlpha=alpha; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
  ctx.lineTo(sx+tw/2,sy+th+h); ctx.lineTo(sx+tw,sy+th/2+h); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
};
const dk=(h,a)=>{if(!h||!h.startsWith('#'))return h;const n=parseInt(h.slice(1),16);return`#${[n>>16,n>>8&255,n&255].map(c=>Math.max(0,Math.min(255,c+a)).toString(16).padStart(2,'0')).join('')}`;};

/* ── Floor tile ─────────────────────────────────────────────────── */
const FLOOR_COLOR = {
  director:'#c8a870',research:'#ccd4da',writing:'#ccc8dc',image:'#20181e',
  dev:'#c0ccc4',qa:'#d0c890',approval:'#dab84a',publishing:'#c8d8c0',
  deliverables:'#c8b870',collab:'#c4c4d4',pfw:'#c8aad4',troubleshoot:'#dca0a0',
  server:'#2a3a4a',corridor:'#c8c4bc',
};
const ZONE_GLOW_MAP = {
  research:C.glow_research,writing:C.glow_writing,image:C.glow_image,
  approval:C.glow_approval,publishing:C.glow_publish,pfw:C.glow_pfw,server:C.glow_server,
};

function drawFloor(ctx,gx,gy,cam){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  const zone=getZone(gx,gy);
  const fc=FLOOR_COLOR[zone]||'#c0c0b8';
  isoTop(ctx,sx,sy,tw,th,fc);
  const glow=ZONE_GLOW_MAP[zone];
  if(glow) isoTop(ctx,sx,sy,tw,th,glow);
  // Subtle grout line
  ctx.globalAlpha=0.05; ctx.strokeStyle='#000'; ctx.lineWidth=0.5;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw/2,sy+th); ctx.lineTo(sx,sy+th/2); ctx.closePath(); ctx.stroke(); ctx.globalAlpha=1;
}

/* ── Back wall (drawn at row 0 tiles to define zone depth) ─────── */
const WALL_H=28; // px at zoom=1 — shorter walls show interior, not a block fortress

function drawBackWall(ctx,gx,gy,cam,zone){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom,wh=WALL_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  const wc={
    director:C.wall_warm,research:C.wall_cream,writing:C.wall_cream,
    image:C.wall_dark,dev:C.wall_dark,qa:C.wall_cream,
    approval:C.wall_amber,publishing:C.wall_green,pfw:C.wall_cream,
    deliverables:C.wall_warm,collab:C.wall_cream,server:C.wall_dark,
    corridor:C.wall_cream,
  }[zone]||C.wall_cream;

  // Back-left wall face
  ctx.fillStyle=dk(wc,-10); ctx.globalAlpha=0.92;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy);
  ctx.lineTo(sx+tw/2,sy-wh); ctx.lineTo(sx,sy+th/2-wh); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
  // Back-right wall face
  ctx.fillStyle=dk(wc,-24); ctx.globalAlpha=0.92;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy-wh); ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
  // Wall top edge highlight
  ctx.strokeStyle='rgba(255,255,255,0.35)'; ctx.lineWidth=1*cam.zoom;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy-wh); ctx.lineTo(sx+tw,sy+th/2-wh); ctx.stroke();
}

/* ── Windows (back-left wall of outer tiles) ────────────────────── */
function drawWindow(ctx, sx, sy, tw, th, cam) {
  const z = cam.zoom, wh = WALL_H * z;
  if (!isFinite(sx) || !isFinite(sy) || !isFinite(wh) || wh <= 0) return;
  // City sky through window
  const g = ctx.createLinearGradient(sx, sy - wh, sx + tw/2, sy);
  g.addColorStop(0, 'rgba(180,210,255,0.85)'); g.addColorStop(1, 'rgba(200,225,255,0.5)');
  ctx.fillStyle = g; ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(sx + tw*0.1, sy + th/2 - wh*0.9); ctx.lineTo(sx + tw/2, sy - wh*0.9);
  ctx.lineTo(sx + tw/2,   sy - wh*0.1);          ctx.lineTo(sx + tw*0.1, sy + th/2 - wh*0.1);
  ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
  // Frame mid-rail
  ctx.strokeStyle = 'rgba(180,190,200,0.7)'; ctx.lineWidth = 1.5 * z;
  const my = sy + th/2 - wh * 0.5;
  ctx.beginPath(); ctx.moveTo(sx + tw*0.1, my); ctx.lineTo(sx + tw/2, my); ctx.stroke();
  // City silhouette
  ctx.fillStyle = 'rgba(100,130,180,0.3)';
  for (let i = 0; i < 4; i++) {
    const bx = sx + tw * (0.12 + i * 0.1), bh = (12 + i%2*8) * z;
    ctx.fillRect(bx, sy - wh*0.85, 5*z, bh);
  }
}

/* ── Glass partition ─────────────────────────────────────────────── */
function drawGlass(ctx,sx,sy,tw,th,cam,side='left'){
  const z=cam.zoom, wh=WALL_H*0.85*z, fw=C.glass_frame;
  if(side==='left'){
    // Fill
    ctx.fillStyle=C.glass_fill;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx,sy+th/2-wh); ctx.closePath(); ctx.fill();
    // Frame edges
    ctx.strokeStyle=fw; ctx.lineWidth=2.5*z;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx,sy+th/2-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw/2,sy+th); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    // Horizontal mid-rail
    ctx.lineWidth=1.5*z;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh*0.5); ctx.lineTo(sx+tw/2,sy+th-wh*0.5); ctx.stroke();
  } else {
    ctx.fillStyle=C.glass_fill;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx+tw,sy+th/2-wh); ctx.closePath(); ctx.fill();
    ctx.strokeStyle=fw; ctx.lineWidth=2.5*z;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw,sy+th/2-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw/2,sy+th); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.lineWidth=1.5*z;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2-wh*0.5); ctx.lineTo(sx+tw/2,sy+th-wh*0.5); ctx.stroke();
  }
}

/* ── Furniture ───────────────────────────────────────────────────── */
function drawDesk(ctx,sx,sy,tw,th,cam,col=C.desk_walnut,scale=0.76){
  const z=cam.zoom,wh=14*z,fw=tw*scale,fh=th*scale,ox=(tw-fw)/2,oy=th*0.1;
  isoTop(ctx,sx+ox,sy+oy,fw,fh,col);
  isoL(ctx,sx+ox,sy+oy,fw,fh,wh,dk(col,-28));
  isoR(ctx,sx+ox,sy+oy,fw,fh,wh,dk(col,-44));
  // Drawer unit right
  const dw=fw*0.22, dh=fh*0.4;
  isoTop(ctx,sx+ox+fw*0.68,sy+oy+fh*0.5,dw,dh,dk(col,-15));
  isoL(ctx,sx+ox+fw*0.68,sy+oy+fh*0.5,dw,dh,wh*0.8,dk(col,-38));
  // Monitor
  const mw=fw*0.38, mx=sx+ox+fw*0.28, my=sy+oy-20*z;
  ctx.fillStyle=C.monitor_dark; ctx.beginPath(); ctx.roundRect(mx,my-18*z,mw,18*z,2*z); ctx.fill();
  ctx.fillStyle='#1a2a4a'; ctx.beginPath(); ctx.roundRect(mx+1.5*z,my-16.5*z,mw-3*z,15*z,1.5*z); ctx.fill();
  // Screen content glow
  const sg=ctx.createLinearGradient(mx,my-16*z,mx,my-3*z);
  sg.addColorStop(0,'rgba(100,180,255,0.6)'); sg.addColorStop(1,'rgba(50,100,200,0.2)');
  ctx.fillStyle=sg; ctx.beginPath(); ctx.roundRect(mx+1.5*z,my-16.5*z,mw-3*z,15*z,1.5*z); ctx.fill();
  // Base
  ctx.fillStyle=dk(C.monitor_dark,10); ctx.beginPath();
  ctx.roundRect(mx+mw*0.3,my-2*z,mw*0.4,4*z,1*z); ctx.fill();
}

function drawLaptop(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,ox=tw*0.35,oy=th*0.3;
  ctx.fillStyle=C.laptop_body; ctx.beginPath();
  ctx.roundRect(sx+ox,sy+oy,tw*0.32,th*0.26,2*z); ctx.fill();
  ctx.fillStyle=C.laptop_screen; ctx.globalAlpha=0.85;
  ctx.beginPath(); ctx.roundRect(sx+ox+2*z,sy+oy-14*z,tw*0.30,14*z,2*z); ctx.fill(); ctx.globalAlpha=1;
  ctx.fillStyle='rgba(100,160,255,0.4)'; ctx.beginPath();
  ctx.roundRect(sx+ox+2*z,sy+oy-14*z,tw*0.30,14*z,2*z); ctx.fill();
}

function drawChair(ctx,sx,sy,tw,th,cam,col=C.chair_dark){
  const z=cam.zoom,cx=sx+tw*0.6,cy=sy+th*0.7,r=8*z;
  // Seat cushion
  ctx.fillStyle=col; ctx.beginPath(); ctx.ellipse(cx,cy,r,r*0.48,0,0,Math.PI*2); ctx.fill();
  // Backrest
  ctx.fillStyle=dk(col,-15);
  ctx.beginPath(); ctx.roundRect(cx-r*0.6,cy-r*1.5,r*1.2,r*1.1,2*z); ctx.fill();
  // Wheels
  ctx.fillStyle='#222'; ctx.lineWidth=1.5*z; ctx.strokeStyle='#444';
  for(let a=0;a<5;a++){
    const ang=(a/5)*Math.PI*2, wx=cx+Math.cos(ang)*r*0.8, wy=cy+Math.sin(ang)*r*0.35;
    ctx.beginPath(); ctx.arc(wx,wy,1.8*z,0,Math.PI*2); ctx.fill();
  }
}

function drawPlant(ctx,sx,sy,tw,th,cam,size=1){
  const z=cam.zoom*size,px=sx+tw*0.15,py=sy+th*0.62;
  // White pot
  ctx.fillStyle='#e8e8e0';
  ctx.beginPath(); ctx.roundRect(px-5.5*z,py,11*z,9*z,3*z); ctx.fill();
  ctx.fillStyle='#d0d0c8';
  ctx.beginPath(); ctx.ellipse(px,py,5.5*z,2.5*z,0,0,Math.PI*2); ctx.fill();
  // Leaves — layered for depth
  const leafColors=['#3a7a3a','#4a9a4a','#2d6a2d'];
  for(let i=0;i<6;i++){
    ctx.fillStyle=leafColors[i%3];
    const ang=(i/6)*Math.PI*2-0.4, lx=px+Math.cos(ang)*8*z, ly=py-4*z+Math.sin(ang)*5*z;
    ctx.beginPath(); ctx.ellipse(lx,ly,7*z,4.5*z,ang,0,Math.PI*2); ctx.fill();
  }
}

function drawPendant(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,lx=sx+tw*0.5,ly=sy+th*0.12;
  // Drop wire
  ctx.strokeStyle='#aaa'; ctx.lineWidth=z*0.8;
  ctx.beginPath(); ctx.moveTo(lx,ly-8*z); ctx.lineTo(lx,ly); ctx.stroke();
  // Shade
  ctx.fillStyle='#b89050';
  ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(lx-9*z,ly+11*z); ctx.lineTo(lx+9*z,ly+11*z); ctx.closePath(); ctx.fill();
  ctx.fillStyle='rgba(255,240,180,0.08)';
  ctx.beginPath(); ctx.ellipse(lx,ly+11*z,9*z,4*z,0,0,Math.PI*2); ctx.fill();
  // Warm light pool on floor
  const g=ctx.createRadialGradient(lx,sy+th*0.55,0,lx,sy+th*0.55,30*z);
  g.addColorStop(0,'rgba(255,220,120,0.18)'); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(lx,sy+th*0.55,30*z,16*z,0,0,Math.PI*2); ctx.fill();
}

function drawServerRack(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,rx=sx+tw*0.28,ry=sy+th*0.06,rw=tw*0.44,rh=50*z;
  isoTop(ctx,rx,ry-rh*0.4,rw,th*0.3,'#1a2030');
  isoL(ctx,rx,ry-rh*0.4,rw,th*0.3,rh,'#131820');
  isoR(ctx,rx,ry-rh*0.4,rw,th*0.3,rh,dk('#131820',-15));
  for(let i=0;i<7;i++){
    ctx.fillStyle=i%3===0?'#00ff80':i%3===1?'#0080ff':'#ff4040';
    ctx.globalAlpha=0.7+0.2*Math.sin(Date.now()*0.004+i);
    ctx.fillRect(rx+3*z,ry-rh*0.4+rh*0.05+i*rh*0.13,rw-6*z,2.5*z);
  }
  ctx.globalAlpha=1;
}

function drawRoundTable(ctx,sx,sy,tw,th,cam,amber=false){
  const z=cam.zoom,cx=sx+tw*0.5,cy=sy+th*0.58;
  // Table top — glass
  const c=amber?'rgba(220,180,80,0.45)':'rgba(180,230,255,0.45)';
  const sc=amber?'rgba(220,180,20,0.8)':'rgba(160,210,255,0.8)';
  ctx.fillStyle=c; ctx.strokeStyle=sc; ctx.lineWidth=2*z;
  ctx.beginPath(); ctx.ellipse(cx,cy,tw*0.27,th*0.21,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  // Leg
  ctx.strokeStyle=amber?'#c8a030':'#aaa'; ctx.lineWidth=3*z;
  ctx.beginPath(); ctx.moveTo(cx,cy+th*0.12); ctx.lineTo(cx,cy+th*0.22); ctx.stroke();
}

function drawPinBoard(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom;
  // Cork board on back wall
  ctx.fillStyle='#c8a860'; ctx.strokeStyle='#8a6030'; ctx.lineWidth=2*z;
  const bx=sx+tw*0.1, by=sy-WALL_H*cam.zoom*0.82, bw=tw*0.8, bh=WALL_H*cam.zoom*0.55;
  ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,4*z); ctx.fill(); ctx.stroke();
  // Pinned cards
  [[0.2,0.3,'#fff8e8'],[0.45,0.5,'#e8f8ff'],[0.68,0.35,'#f0ffe8']].forEach(([rx,ry,cc])=>{
    ctx.fillStyle=cc; ctx.strokeStyle='#aaa'; ctx.lineWidth=z;
    ctx.beginPath(); ctx.roundRect(bx+bw*rx,by+bh*ry,bw*0.22,bh*0.35,2*z); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#e04040'; ctx.beginPath(); ctx.arc(bx+bw*rx+bw*0.11,by+bh*ry,3*z,0,Math.PI*2); ctx.fill();
  });
}

/* ── Workflow floor arrows (per Reference 1) ────────────────────── */
const ARROWS = [
  // Research → Writing
  { from:{gx:2,gy:1}, to:{gx:5,gy:1}, color:C.arrow_rsch },
  // Writing → Image
  { from:{gx:6,gy:1}, to:{gx:7,gy:1}, color:C.arrow_write },
  // Image → QA
  { from:{gx:8,gy:1}, to:{gx:11,gy:1}, color:C.arrow_image },
  // QA → Approval
  { from:{gx:12,gy:1}, to:{gx:12,gy:4}, color:C.arrow_qa },
  // Approval → Publishing
  { from:{gx:13,gy:5}, to:{gx:14,gy:2}, color:C.arrow_approve },
  // Publishing → Deliverables
  { from:{gx:14,gy:1}, to:{gx:15,gy:1}, color:C.arrow_pub },
];

function drawWorkflowArrows(ctx, cam, t) {
  for(const {from, to, color} of ARROWS){
    const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
    const a=worldToScreen(from.gx,from.gy,cam), b=worldToScreen(to.gx,to.gy,cam);
    const ax=a.sx+tw/2, ay=a.sy+th*0.75;
    const bx=b.sx+tw/2, by=b.sy+th*0.75;

    // Animated dashed glow line
    const pulse=0.6+0.4*Math.abs(Math.sin(t*1.5));
    ctx.strokeStyle=color; ctx.lineWidth=3*cam.zoom;
    ctx.globalAlpha=pulse*0.7;
    ctx.setLineDash([8*cam.zoom,6*cam.zoom]);
    ctx.lineDashOffset=-(t*40*cam.zoom)%((8+6)*cam.zoom);
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.setLineDash([]);

    // Arrow glow
    ctx.shadowColor=color; ctx.shadowBlur=8*cam.zoom;
    ctx.lineWidth=1.5*cam.zoom; ctx.globalAlpha=pulse*0.4;
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.shadowBlur=0; ctx.globalAlpha=1;

    // Arrowhead at destination
    const dx=bx-ax, dy=by-ay, len=Math.hypot(dx,dy);
    const ux=dx/len, uy=dy/len, sz=8*cam.zoom;
    ctx.fillStyle=color; ctx.globalAlpha=pulse;
    ctx.beginPath();
    ctx.moveTo(bx,by);
    ctx.lineTo(bx-ux*sz-uy*sz*0.5,by-uy*sz+ux*sz*0.5);
    ctx.lineTo(bx-ux*sz+uy*sz*0.5,by-uy*sz-ux*sz*0.5);
    ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
  }
}

/* ── Furniture layout ────────────────────────────────────────────── */
const FMAP=[
  // Director (0-1,0-2) — walnut desk, window
  [0,0,'window',{}],[0,1,'window',{}],
  [1,1,'desk',{col:C.desk_walnut,s:0.82}],[1,1,'chair',{col:C.chair_leather}],
  [0,1,'pendant',{}],[0,2,'plant',{sz:1.3}],[1,0,'plant',{sz:0.9}],
  // Research (2-4) — desks with monitors
  [2,0,'desk',{col:C.desk_walnut}],[2,0,'chair',{}],[2,0,'pendant',{}],
  [3,0,'desk',{col:C.desk_walnut}],[3,0,'chair',{}],
  [2,1,'desk',{col:C.desk_walnut}],[2,1,'chair',{}],[3,1,'plant',{sz:1.1}],
  [3,1,'desk',{col:C.desk_walnut}],[3,1,'chair',{}],[4,0,'plant',{sz:0.9}],
  // Writing (5-6)
  [5,0,'desk',{col:'#9a7450'}],[5,0,'laptop',{}],[5,0,'chair',{col:C.chair_blue}],[5,0,'pendant',{}],
  [6,0,'desk',{col:'#9a7450'}],[6,0,'chair',{col:C.chair_blue}],
  [5,1,'desk',{col:'#9a7450'}],[5,1,'laptop',{}],[5,1,'chair',{col:C.chair_blue}],
  [6,1,'plant',{sz:1.1}],
  // Image studio (7-8) — dark, server
  [7,0,'desk',{col:C.desk_dark}],[7,0,'chair',{col:'#202028'}],[7,0,'pendant',{}],
  [8,0,'server',{}],[7,1,'plant',{sz:0.9}],
  // Dev/Automation (9-10)
  [9,0,'server',{}],[10,0,'server',{}],[9,0,'pendant',{}],[10,1,'plant',{sz:0.9}],
  [9,1,'desk',{col:C.desk_dark}],[9,1,'chair',{col:'#1a2a3a'}],
  // QA (11-12)
  [11,0,'desk',{col:'#906a30'}],[11,0,'chair',{}],[11,0,'pendant',{}],
  [12,0,'desk',{col:'#906a30'}],[12,0,'chair',{}],[12,1,'plant',{sz:1.0}],
  [11,1,'desk',{col:'#906a30'}],[11,1,'chair',{}],
  // Glass partitions between zones
  [4,0,'glass',{side:'left'}],[4,1,'glass',{side:'left'}],
  [8,0,'glass',{side:'left'}],[8,1,'glass',{side:'left'}],
  [10,0,'glass',{side:'left'}],[10,1,'glass',{side:'left'}],
  [13,0,'glass',{side:'right'}],[13,1,'glass',{side:'right'}],
  // Collab (0-7,4)
  [3,4,'roundtable',{amber:false}],[1,4,'plant',{sz:1.2}],[6,4,'plant',{sz:1.0}],
  [4,4,'chair',{col:C.chair_dark}],[2,4,'chair',{col:C.chair_dark}],
  // Approval (10-13,4-6) — amber glass room
  [11,4,'roundtable',{amber:true}],[10,4,'plant',{sz:1.0}],[12,5,'plant',{sz:0.9}],
  [10,5,'chair',{col:'#5a4010'}],[12,4,'chair',{col:'#5a4010'}],[11,4,'pendant',{}],
  // Glass walls of approval room
  [13,4,'glass',{side:'left'}],[13,5,'glass',{side:'left'}],[13,6,'glass',{side:'left'}],
  // Publishing (14,0-6)
  [14,0,'desk',{col:C.desk_white,s:0.78}],[14,0,'chair',{col:'#2a4a3a'}],[14,0,'pendant',{}],
  [14,1,'desk',{col:C.desk_white,s:0.78}],[14,1,'chair',{col:'#2a4a3a'}],
  [14,4,'desk',{col:C.desk_white,s:0.78}],[14,4,'chair',{col:'#2a4a3a'}],[14,3,'plant',{sz:1.1}],
  // Deliverables pinboard (15)
  [15,1,'pinboard',{}],[15,4,'plant',{sz:1.2}],
  // PFW (0-5,5-6)
  [0,5,'desk',{col:'#7a4a90'}],[0,5,'chair',{col:'#3a1a50'}],[0,5,'pendant',{}],
  [1,5,'desk',{col:'#7a4a90'}],[1,5,'chair',{col:'#3a1a50'}],
  [2,5,'desk',{col:'#7a4a90'}],[2,5,'chair',{col:'#3a1a50'}],
  [3,5,'desk',{col:'#7a4a90'}],[3,5,'chair',{col:'#3a1a50'}],[4,5,'plant',{sz:1.0}],
  [5,5,'desk',{col:'#7a4a90'}],[5,5,'chair',{col:'#3a1a50'}],
  // Server room (0-4, 8-9)
  [0,8,'server',{}],[1,8,'server',{}],[3,8,'server',{}],[4,8,'server',{}],
  [0,9,'server',{}],[3,9,'server',{}],[2,8,'plant',{sz:0.7}],
];

function drawFurnitureItem(ctx,gx,gy,type,params,cam){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  // Guard: skip items with non-finite coordinates (would crash gradient/ellipse calls)
  if(!isFinite(sx)||!isFinite(sy)||!isFinite(tw)||!isFinite(th)) return;
  switch(type){
    case 'desk':      drawDesk(ctx,sx,sy,tw,th,cam,params.col||C.desk_walnut,params.s); break;
    case 'laptop':    drawLaptop(ctx,sx,sy,tw,th,cam); break;
    case 'chair':     drawChair(ctx,sx,sy,tw,th,cam,params.col||C.chair_dark); break;
    case 'plant':     drawPlant(ctx,sx,sy,tw,th,cam,params.sz||1); break;
    case 'pendant':   drawPendant(ctx,sx,sy,tw,th,cam); break;
    case 'server':    drawServerRack(ctx,sx,sy,tw,th,cam); break;
    case 'roundtable':drawRoundTable(ctx,sx,sy,tw,th,cam,params.amber); break;
    case 'glass':     drawGlass(ctx,sx,sy,tw,th,cam,params.side||'left'); break;
    case 'window':    drawWindow(ctx,sx,sy,tw,th,cam); break;
    case 'pinboard':  drawPinBoard(ctx,sx,sy,tw,th,cam); break;
  }
}

/* ── Zone labels ─────────────────────────────────────────────────── */
function drawZoneLabels(ctx,cam){
  if(cam.zoom<0.48) return;
  for(const [zone,center] of Object.entries(ZONE_CENTERS)){
    const info=ZONES[zone]; if(!info?.label) continue;
    const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
    const {sx,sy}=worldToScreen(center.gx,center.gy,cam);
    const lx=sx+tw/2, ly=sy+th*0.45;
    const fs=Math.max(7.5,9.5*cam.zoom);
    ctx.font=`600 ${fs}px Inter,system-ui,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const mw=ctx.measureText(info.label).width;
    ctx.fillStyle='rgba(0,0,0,0.52)';
    ctx.beginPath(); ctx.roundRect(lx-mw/2-5*cam.zoom,ly-fs*0.72,mw+10*cam.zoom,fs*1.44,3*cam.zoom); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.92)'; ctx.fillText(info.label,lx,ly);
  }
}

/* ── Approval card ───────────────────────────────────────────────── */
function drawApprovalCard(ctx,approvals,cam,t){
  if(!approvals?.length) return;
  const {sx,sy}=worldToScreen(12,5,cam);
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const cx=sx+tw*0.5,cy=sy-10*cam.zoom;
  const w=74*cam.zoom,h=46*cam.zoom,p=0.7+0.3*Math.abs(Math.sin(t*2));
  ctx.fillStyle=`rgba(245,158,11,${0.18*p})`;
  ctx.beginPath(); ctx.ellipse(cx,cy-h/2,w*0.8,h*0.7,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='rgba(255,248,220,0.97)'; ctx.strokeStyle='#f59e0b'; ctx.lineWidth=2*cam.zoom;
  ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,5*cam.zoom); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#92400e'; ctx.font=`700 ${9*cam.zoom}px Inter,sans-serif`;
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('⏳ NEEDS APPROVAL',cx,cy-h*0.66);
  ctx.fillStyle='#1c1800'; ctx.font=`${7.5*cam.zoom}px Inter,sans-serif`;
  const lbl=(approvals[0]?.article||approvals[0]?.title||'WF-2026-001').slice(0,16);
  ctx.fillText(lbl,cx,cy-h*0.28);
}

/* ── Deliverable pins ────────────────────────────────────────────── */
function drawDeliverables(ctx,items,cam){
  (items||[]).slice(-4).forEach((d,i)=>{
    const {sx,sy}=worldToScreen(15,1+i*0.45,cam);
    const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
    const cx=sx+tw*0.45,cy=sy-20*cam.zoom-i*12*cam.zoom;
    const w=66*cam.zoom,h=40*cam.zoom;
    ctx.fillStyle='rgba(255,252,230,0.95)'; ctx.strokeStyle='#c2a040'; ctx.lineWidth=1.5*cam.zoom;
    ctx.shadowColor='rgba(0,0,0,0.12)'; ctx.shadowBlur=4*cam.zoom;
    ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,4*cam.zoom); ctx.fill(); ctx.stroke(); ctx.shadowBlur=0;
    ctx.fillStyle='#e04040'; ctx.beginPath(); ctx.arc(cx,cy-h,4*cam.zoom,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#4a2800'; ctx.font=`600 ${7.5*cam.zoom}px Inter,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText((d.title||d.filename||'Output').slice(0,12),cx,cy-h/2+2*cam.zoom);
  });
}

/* ── Character ───────────────────────────────────────────────────── */
const SUIT_COLOR={
  'sgc-director':'#1e3a6e','ssg-brand-lead':'#1a5070','ssg-classes':'#3d2a7a',
  'ssg-church-restoration':'#2d4a20','swt-brand-lead':'#0a4060','shi-brand-lead':'#4a2070',
  'picture-framing-brand-lead':'#601a90','web-builder':'#1a5045','content-seo':'#5a4010',
  'qa-controller':'#6a1515',
  'ssg-classes-keyword-research':'#1a3568','ssg-classes-content-strategist':'#3a2078',
  'ssg-classes-blog-writer':'#1e2870','ssg-classes-hero-image':'#4a1a7a',
  'ssg-classes-seo-qa':'#5a3800','ssg-classes-editorial-qa':'#5a3000',
  'ssg-classes-blog-publisher':'#0a4020','ssg-classes-reporting':'#2a3040',
  'pfwks-seo-creator':'#502a70','pfwks-hero-generator':'#6a1850',
  'pfwks-fb-poster':'#0a3080','pfwks-ig-poster':'#6a1240',
  'pfwks-pin-poster':'#6a0c10','pfwks-video-producer':'#3a1878',
};
const SKIN_IDX=(id)=>Math.abs(id.split('').reduce((a,c)=>a+c.charCodeAt(0),0))%C.skin.length;

function drawAgent(ctx,cx,cy,agent,cam,t){
  const z=cam.zoom;
  const rawStatus=agent.status||agent.current_status||'idle';
  const st=rawStatus.toLowerCase().replace(/ /g,'_');
  const isWork=st==='working'||rawStatus==='WORKING';
  const isAppr=st==='waiting_approval'||rawStatus==='NEEDS_APPROVAL';
  const isBlk =st==='blocked'||st==='failed'||rawStatus==='BLOCKED'||rawStatus==='FAILED';
  const isWalk=agent._walking;
  const haloC=isWork?C.halo_working:isAppr?C.halo_approval:isBlk?C.halo_blocked:
               st==='scheduled'?C.halo_sched:C.halo_idle;
  const suit =SUIT_COLOR[agent.id]||'#2a3a5a';
  const skinI=SKIN_IDX(agent.id||'');

  // Animation
  const pulse=Math.sin(t*2.8)*0.5+0.5;
  const breathe=Math.sin(t*1.1)*1.1*z;
  const walkBob=isWalk?Math.sin(t*7.2)*3.2*z:0;
  const bob=breathe+walkBob;
  const lean=isWork?-3.5*z:0;
  const bx=cx+lean,by=cy+bob;

  // Sizing — larger than Phase 2, matching reference scale
  const BW=24*z,BH=48*z,HR=12.5*z,LH=19*z;

  // 1. Aura glow
  if(isWork||isAppr||isBlk){
    const ac=isBlk?'rgba(239,68,68,0.2)':isAppr?'rgba(245,158,11,0.25)':'rgba(34,197,94,0.22)';
    const ar=(isWork?46:38)*z;
    const g=ctx.createRadialGradient(bx,by,0,bx,by,ar);
    g.addColorStop(0,ac); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(bx,by,ar,ar*0.52,0,0,Math.PI*2); ctx.fill();
  }

  // 2. Legs with depth
  const ls=isWalk?Math.sin(t*7.2)*5.5*z:0;
  ctx.fillStyle=dk(suit,-22);
  ctx.beginPath(); ctx.roundRect(bx-BW/2+2*z,by+BH/2,BW/2-2*z,LH-ls,3*z); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2,BW/2-2*z,LH+ls,3*z); ctx.fill();
  // Shoes
  ctx.fillStyle='#181818';
  ctx.beginPath(); ctx.roundRect(bx-BW/2+1*z,by+BH/2+LH-ls-4*z,BW/2+1*z,5*z,2*z); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx+1*z,by+BH/2+LH+ls-4*z,BW/2+1*z,5*z,2*z); ctx.fill();

  // 3. Jacket body
  ctx.fillStyle=suit;
  ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.74,6*z); ctx.fill();
  // Shirt strip + tie
  ctx.fillStyle='#eceef4';
  ctx.beginPath(); ctx.roundRect(bx-3*z,by-BH/4+4*z,6*z,BH*0.43,2*z); ctx.fill();
  ctx.fillStyle='#8a1020';
  ctx.beginPath();
  ctx.moveTo(bx-2*z,by-BH/4+5*z); ctx.lineTo(bx+2*z,by-BH/4+5*z);
  ctx.lineTo(bx+2.5*z,by-BH/4+BH*0.34); ctx.lineTo(bx-2.5*z,by-BH/4+BH*0.34);
  ctx.closePath(); ctx.fill();
  // Lapels
  ctx.fillStyle=dk(suit,18);
  ctx.beginPath(); ctx.moveTo(bx-BW/2,by-BH/4); ctx.lineTo(bx-3*z,by-BH/4+10*z);
  ctx.lineTo(bx-3*z,by-BH/4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(bx+BW/2,by-BH/4); ctx.lineTo(bx+3*z,by-BH/4+10*z);
  ctx.lineTo(bx+3*z,by-BH/4); ctx.closePath(); ctx.fill();

  // 4. Arms
  ctx.strokeStyle=C.skin[skinI]; ctx.lineWidth=7*z; ctx.lineCap='round';
  if(isWork){
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-10*z,by+16*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+10*z,by+16*z); ctx.stroke();
  } else if(isAppr){
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by); ctx.lineTo(bx-BW/2-11*z,by-7*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by); ctx.lineTo(bx+BW/2+11*z,by-7*z); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-5*z,by+13*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+5*z,by+13*z); ctx.stroke();
  }

  // 5. Head — skin + hair + face (Reference 3 quality)
  const hx=bx,hy=by-BH/4-HR-1*z;
  // Hair back
  ctx.fillStyle=C.hair[skinI%C.hair.length];
  ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.9,0.1); ctx.fill();
  // Skin
  ctx.fillStyle=C.skin[skinI];
  ctx.beginPath(); ctx.arc(hx,hy,HR,0,Math.PI*2); ctx.fill();
  // Hair top overlay
  ctx.fillStyle=C.hair[skinI%C.hair.length];
  ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.05); ctx.fill();
  // Ear
  ctx.fillStyle=dk(C.skin[skinI],-10);
  ctx.beginPath(); ctx.ellipse(hx+HR*0.88,hy,3*z,4*z,0.2,0,Math.PI*2); ctx.fill();
  // Eyes
  ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.ellipse(hx-4*z,hy-0.5*z,2.5*z,2*z,0,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(hx+4*z,hy-0.5*z,2.5*z,2*z,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#1a1a2a';
  ctx.beginPath(); ctx.arc(hx-4*z,hy-0.5*z,1.6*z,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx+4*z,hy-0.5*z,1.6*z,0,Math.PI*2); ctx.fill();
  // Eye glint
  ctx.fillStyle='#fff'; ctx.globalAlpha=0.7;
  ctx.beginPath(); ctx.arc(hx-3.3*z,hy-1*z,0.7*z,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx+4.7*z,hy-1*z,0.7*z,0,Math.PI*2); ctx.fill();
  ctx.globalAlpha=1;
  // Eyebrows
  ctx.strokeStyle=C.hair[skinI%C.hair.length]; ctx.lineWidth=1.5*z; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(hx-5.5*z,hy-4.5*z); ctx.lineTo(hx-2*z,hy-5*z); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx+2*z,hy-5*z); ctx.lineTo(hx+5.5*z,hy-4.5*z); ctx.stroke();
  // Mouth
  ctx.strokeStyle='#7a4a28'; ctx.lineWidth=1.4*z;
  if(isWork){ ctx.beginPath(); ctx.moveTo(hx-3.5*z,hy+5*z); ctx.lineTo(hx+3.5*z,hy+5*z); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(hx,hy+3.5*z,3.5*z,0.2,Math.PI-0.2); ctx.stroke(); }
  // Nose
  ctx.strokeStyle=dk(C.skin[skinI],-25); ctx.lineWidth=z;
  ctx.beginPath(); ctx.arc(hx+1.5*z,hy+1.5*z,1.5*z,0.5,Math.PI+0.2); ctx.stroke();

  // 6. Halo ring — floating above head (Reference 3 style)
  const haloY=hy-HR-7*z, haloRx=HR*1.55;
  const ha=isWork||isAppr?0.9+pulse*0.1:0.5+pulse*0.08;
  ctx.strokeStyle=haloC; ctx.lineWidth=3.5*z; ctx.globalAlpha=ha;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRx*0.28,0,0,Math.PI*2); ctx.stroke();
  ctx.lineWidth=9*z; ctx.globalAlpha=(isWork||isAppr?0.22:0.07)*pulse;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRx*0.28,0,0,Math.PI*2); ctx.stroke();
  ctx.globalAlpha=1;

  // 7. Status icons
  if(isBlk){ ctx.font=`bold ${12*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#ef4444'; ctx.fillText('⚠',hx,haloY-10*z); }
  if(isAppr){ ctx.font=`bold ${11*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#f59e0b'; ctx.fillText('⏳',hx,haloY-10*z); }
  if(isWork){
    // Animated green pulse dot (Reference 3 style)
    ctx.fillStyle=`rgba(34,197,94,${0.7+pulse*0.3})`;
    ctx.beginPath(); ctx.arc(hx+haloRx+3*z,haloY,3.5*z,0,Math.PI*2); ctx.fill();
  }
}

/* ── Background ─────────────────────────────────────────────────── */
function drawBackground(ctx,W,H){
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#b8cce0'); g.addColorStop(0.45,'#d4e4f0'); g.addColorStop(1,'#e4dcd4');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
}

/* ── Main render ─────────────────────────────────────────────────── */
export function renderWorld(canvas, agents, deliverables, approvals, cam, t) {
  // Guard: never render with invalid camera — NaN/Infinity kills gradients
  if (!cam || !isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.zoom) || cam.zoom <= 0) return;

  const ctx = canvas.getContext('2d');
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const W=canvas.width/dpr,H=canvas.height/dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);
  drawBackground(ctx,W,H);

  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;

  // PASS 1 — floors
  for(let gy=0;gy<GRID_H;gy++)
    for(let gx=0;gx<GRID_W;gx++)
      if(GRID[gy]?.[gx]) drawFloor(ctx,gx,gy,cam);

  // PASS 2 — back walls only on northernmost tile of each zone group
  // (the tile at minimum gy for each zone, not every tile in the row)
  const zoneMinGy = {};
  for(let gy=0;gy<GRID_H;gy++)
    for(let gx=0;gx<GRID_W;gx++){
      const z=getZone(gx,gy);
      if(z==='corridor'||!GRID[gy]?.[gx]) continue;
      const key=`${z}_${gx}`;
      if(zoneMinGy[key]===undefined||gy<zoneMinGy[key]) zoneMinGy[key]=gy;
    }
  for(const [key,gy] of Object.entries(zoneMinGy)){
    const gx=parseInt(key.split('_').pop()); // rightmost segment after zone name
    const zone=key.slice(0,key.lastIndexOf('_'));
    if(zone!=='corridor') drawBackWall(ctx,gx,gy,cam,zone);
  }

  // PASS 3 — workflow arrows on floor
  if(cam.zoom>0.5) drawWorkflowArrows(ctx,cam,t);

  // PASS 4 — furniture (sorted by gy for painter overlap)
  const byRow = {};
  for (const item of FMAP) {
    const gy = item[1];
    (byRow[gy] || (byRow[gy] = [])).push(item);
  }
  for (const gy of Object.keys(byRow).map(Number).sort((a, b) => a - b)) {
    for (const [gx, gy2, type, params] of byRow[gy]) {
      try {
        drawFurnitureItem(ctx, gx, gy2, type, params || {}, cam);
      } catch (e) {
        // Never let a single furniture item crash the whole render pass
        if (typeof __DEV__ !== 'undefined') console.warn('furniture err', type, gx, gy2, e.message);
      }
    }
  }

  // PASS 5 — zone labels
  drawZoneLabels(ctx,cam);

  // PASS 6 — approval card + deliverables
  drawApprovalCard(ctx,approvals,cam,t);
  drawDeliverables(ctx,deliverables,cam);

  // PASS 7 — agents (painter sorted by iso depth)
  const sorted = [...agents]
    .filter(a => a._gy != null && a._gx != null)
    .sort((a, b) => (a._gy + a._gx * 0.01) - (b._gy + b._gx * 0.01));

  for (const agent of sorted) {
    if (cam.zoom < 0.65 && agent._isWorker &&
        (agent.status === 'idle' || agent.status === 'IDLE') && !agent._walking) continue;
    const { sx: acx, sy: acy } = charScreenPos(agent._gx, agent._gy, cam);
    if (!isFinite(acx) || !isFinite(acy)) continue;
    if (acx < -80 * cam.zoom || acx > W + 80 * cam.zoom) continue;
    if (acy < -140 * cam.zoom || acy > H + 60 * cam.zoom) continue;
    try {
      drawAgent(ctx, acx, acy, agent, cam, t);
    } catch (e) {
      // Fallback: draw a simple colored dot so the agent never disappears
      ctx.fillStyle = agent.color || '#4f46e5';
      ctx.globalAlpha = 0.8;
      ctx.beginPath(); ctx.arc(acx, acy, 10 * cam.zoom, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
} // end renderWorld
