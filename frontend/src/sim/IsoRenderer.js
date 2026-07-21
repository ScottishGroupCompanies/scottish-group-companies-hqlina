/**
 * IsoRenderer.js — Phase B: composed, occupied, alive.
 *
 * Improvements over Phase A:
 *  - Richer per-zone rooms: unique floor treatment, zone glow, furniture clusters
 *  - Characters: seated-at-desk poses, working lean, larger, no floating black rectangles
 *  - Task badges: only working/approval/blocked — not on every agent
 *  - Corridor: directional arrows + plants — not bare colored bands
 *  - Deliverables wall: real output cards with status chips
 *  - Labels moved to gy=2 (front row) — no overlap with agents at gy=0/1
 *  - Worker hide threshold raised to 0.75 — reduces clustering at global zoom
 */
import { TILE_W, TILE_H, worldToScreen, charScreenPos } from './isoMath.js';
import { GRID, GRID_H, GRID_W, getZone, ZONES, ZONE_CENTERS } from './floorPlan.js';
import { getSpriteImg } from './SpriteLoader.js';
import {
  SPRITE_REGISTRY, VS_AGENT_IDS,
  SPRITE_SCALE, SEAT_LIFT, SEATED_STATIONS,
  resolvePoseKey,
} from './spriteRegistry.js';

/* ── Design tokens ─────────────────────────────────────────────── */
const C = {
  flr_concrete:'#d4cec6', flr_wood:'#c8a870', flr_marble:'#ddd8d0',
  flr_dark:'#201828',     flr_amber:'#d4a84a', flr_slate:'#9aacb8',
  flr_publish:'#c8d8c0',  flr_collab:'#c8c8dc',
  wall_cream:'#f4f0e8',   wall_warm:'#ede0cc', wall_dark:'#1a1628',
  wall_glass:'#e8f4fc',   wall_amber:'#fdf0d0',wall_green:'#e8f4ec',
  glass_frame:'#c8a030',  glass_fill:'rgba(200,240,255,0.15)',
  desk_walnut:'#8B6440',  desk_white:'#eceae4',desk_dark:'#28202e',
  desk_top:'#a07850',     chair_dark:'#2e2e3a', chair_blue:'#1e3a6a',
  chair_leather:'#5a3820',monitor_dark:'#14141a',
  halo_working:'#22c55e', halo_approval:'#f59e0b',halo_blocked:'#ef4444',
  halo_idle:'#334155',    halo_sched:'#6366f1',
  skin:['#d4a070','#c08858','#e8c090','#b07848','#ddc098'],
  hair:['#1a0e08','#2a1a10','#4a3020','#0a0808','#3a2a18'],
  arrow_rsch:'#22d3ee',   arrow_write:'#4ade80',arrow_image:'#c084fc',
  arrow_qa:'#f59e0b',     arrow_approve:'#f97316',arrow_pub:'#34d399',
};

/* ── Geometry primitives ────────────────────────────────────────── */
const isoTop=(ctx,sx,sy,tw,th,fill,a=1)=>{
  if(!fill)return; ctx.globalAlpha=a; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw/2,sy+th); ctx.lineTo(sx,sy+th/2); ctx.closePath();
  ctx.fill(); ctx.globalAlpha=1;
};
const isoL=(ctx,sx,sy,tw,th,h,fill,a=1)=>{
  if(!fill)return; ctx.globalAlpha=a; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
  ctx.lineTo(sx+tw/2,sy+th+h); ctx.lineTo(sx,sy+th/2+h); ctx.closePath();
  ctx.fill(); ctx.globalAlpha=1;
};
const isoR=(ctx,sx,sy,tw,th,h,fill,a=1)=>{
  if(!fill)return; ctx.globalAlpha=a; ctx.fillStyle=fill;
  ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
  ctx.lineTo(sx+tw/2,sy+th+h); ctx.lineTo(sx+tw,sy+th/2+h); ctx.closePath();
  ctx.fill(); ctx.globalAlpha=1;
};
const dk=(h,a)=>{if(!h||!h.startsWith('#'))return h;const n=parseInt(h.slice(1),16);return`#${[n>>16,n>>8&255,n&255].map(c=>Math.max(0,Math.min(255,c+a)).toString(16).padStart(2,'0')).join('')}`;};

/* ── Floor tile ─────────────────────────────────────────────────── */
const FLOOR_COLOR={
  director:'#c8a870',  research:'#ccd4da', writing:'#ccc8dc',  image:'#1e1428',
  dev:'#c0ccc4',       qa:'#d4c880',       approval:'#dab84a', publishing:'#c8d8c0',
  deliverables:'#c8b870', collab:'#c4c4d4', pfw:'#c8aad4',     troubleshoot:'#dca0a0',
  server:'#283040',    corridor:'#c8c4bc',
};
const ZONE_GLOW={
  image:'rgba(160,60,240,0.28)',   approval:'rgba(240,160,20,0.28)',
  publishing:'rgba(30,200,120,0.14)', server:'rgba(40,200,80,0.12)',
  qa:'rgba(220,180,20,0.10)',
};
const WALL_H=28;

function drawFloor(ctx,gx,gy,cam){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  const zone=getZone(gx,gy);
  const fc=FLOOR_COLOR[zone]||'#c0c0b8';
  isoTop(ctx,sx,sy,tw,th,fc);
  const glow=ZONE_GLOW[zone];
  if(glow) isoTop(ctx,sx,sy,tw,th,glow);
  // Subtle grout
  ctx.globalAlpha=0.04; ctx.strokeStyle='#000'; ctx.lineWidth=0.5;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw/2,sy+th); ctx.lineTo(sx,sy+th/2); ctx.closePath();
  ctx.stroke(); ctx.globalAlpha=1;
}

/* ── Back wall ─────────────────────────────────────────────────── */
function drawBackWall(ctx,gx,gy,cam,zone){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom,wh=WALL_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  const wc={
    director:C.wall_warm,  research:C.wall_cream, writing:C.wall_cream,
    image:C.wall_dark,     dev:C.wall_dark,        qa:C.wall_cream,
    approval:C.wall_amber, publishing:C.wall_green,pfw:C.wall_cream,
    deliverables:C.wall_warm, collab:C.wall_cream, server:C.wall_dark,
    corridor:C.wall_cream,
  }[zone]||C.wall_cream;
  ctx.fillStyle=dk(wc,-10); ctx.globalAlpha=0.9;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy);
  ctx.lineTo(sx+tw/2,sy-wh); ctx.lineTo(sx,sy+th/2-wh); ctx.closePath(); ctx.fill();
  ctx.fillStyle=dk(wc,-24); ctx.globalAlpha=0.9;
  ctx.beginPath(); ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy-wh); ctx.closePath(); ctx.fill();
  ctx.globalAlpha=1;
  ctx.strokeStyle='rgba(255,255,255,0.30)'; ctx.lineWidth=cam.zoom;
  ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy-wh);
  ctx.lineTo(sx+tw,sy+th/2-wh); ctx.stroke();
}

/* ── Window ─────────────────────────────────────────────────────── */
function drawWindow(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,wh=WALL_H*z;
  if(!isFinite(sx)||!isFinite(sy)||!isFinite(wh)||wh<=0) return;
  const g=ctx.createLinearGradient(sx,sy-wh,sx+tw/2,sy);
  g.addColorStop(0,'rgba(180,210,255,0.88)'); g.addColorStop(1,'rgba(200,225,255,0.45)');
  ctx.fillStyle=g; ctx.globalAlpha=0.88;
  ctx.beginPath();
  ctx.moveTo(sx+tw*0.1,sy+th/2-wh*0.9); ctx.lineTo(sx+tw/2,sy-wh*0.9);
  ctx.lineTo(sx+tw/2,sy-wh*0.08);       ctx.lineTo(sx+tw*0.1,sy+th/2-wh*0.08);
  ctx.closePath(); ctx.fill(); ctx.globalAlpha=1;
  ctx.strokeStyle='rgba(180,200,220,0.55)'; ctx.lineWidth=1.2*z;
  const my=sy+th/2-wh*0.52;
  ctx.beginPath(); ctx.moveTo(sx+tw*0.1,my); ctx.lineTo(sx+tw/2,my); ctx.stroke();
  ctx.fillStyle='rgba(90,120,170,0.22)';
  for(let i=0;i<3;i++){const bx=sx+tw*(0.15+i*0.12);const bh=(10+i%2*7)*z;ctx.fillRect(bx,sy-wh*0.82,5*z,bh);}
}

/* ── Glass partition ─────────────────────────────────────────────── */
function drawGlass(ctx,sx,sy,tw,th,cam,side='left',gold=false){
  const z=cam.zoom,wh=WALL_H*0.88*z;
  const fw=gold?'#c8a030':'#a0b4c0'; // gold for approval, grey-blue otherwise
  const fw2=gold?'rgba(220,190,80,0.7)':'rgba(200,220,240,0.45)'; // highlight
  const fill=gold?'rgba(255,230,140,0.10)':C.glass_fill;
  const lw=gold?3.8*z:2.2*z;
  if(side==='left'){
    ctx.fillStyle=fill;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx,sy+th/2-wh); ctx.closePath(); ctx.fill();
    ctx.strokeStyle=fw; ctx.lineWidth=lw;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx,sy+th/2-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw/2,sy+th); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.lineWidth=1.2*z;
    ctx.beginPath(); ctx.moveTo(sx,sy+th/2-wh*0.5); ctx.lineTo(sx+tw/2,sy+th-wh*0.5); ctx.stroke();
    // Gold highlight edge
    if(gold){ ctx.strokeStyle=fw2; ctx.lineWidth=1.2*z;
      ctx.beginPath(); ctx.moveTo(sx+0.8*z,sy+th/2); ctx.lineTo(sx+0.8*z,sy+th/2-wh); ctx.stroke(); }
  }else{
    ctx.fillStyle=fill;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx+tw,sy+th/2-wh); ctx.closePath(); ctx.fill();
    ctx.strokeStyle=fw; ctx.lineWidth=lw;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw,sy+th/2-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw/2,sy+th); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2-wh); ctx.lineTo(sx+tw/2,sy+th-wh); ctx.stroke();
    ctx.lineWidth=1.2*z;
    ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2-wh*0.5); ctx.lineTo(sx+tw/2,sy+th-wh*0.5); ctx.stroke();
    if(gold){ ctx.strokeStyle=fw2; ctx.lineWidth=1.2*z;
      ctx.beginPath(); ctx.moveTo(sx+tw-0.8*z,sy+th/2); ctx.lineTo(sx+tw-0.8*z,sy+th/2-wh); ctx.stroke(); }
  }
  // Amber LED strip at floor level for approval glass
  if(gold){
    const ledY=sy+th-wh+3*z;
    const lg=ctx.createLinearGradient(sx,ledY,sx+tw/2,ledY);
    lg.addColorStop(0,'rgba(255,200,60,0)'); lg.addColorStop(0.3,'rgba(255,200,60,0.65)'); lg.addColorStop(0.7,'rgba(255,200,60,0.65)'); lg.addColorStop(1,'rgba(255,200,60,0)');
    ctx.fillStyle=lg; ctx.globalAlpha=0.8;
    ctx.fillRect(sx, ledY, tw/2, 2.5*z); ctx.globalAlpha=1;
  }
}

/* ── Furniture ───────────────────────────────────────────────────── */
function drawDesk(ctx,sx,sy,tw,th,cam,col=C.desk_walnut,scale=0.78){
  const z=cam.zoom,wh=14*z,fw=tw*scale,fh=th*scale,ox=(tw-fw)/2,oy=th*0.08;
  // Top face with subtle texture
  isoTop(ctx,sx+ox,sy+oy,fw,fh,col);
  // Highlight stripe on top
  ctx.globalAlpha=0.18; ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.moveTo(sx+ox+fw*0.15,sy+oy); ctx.lineTo(sx+ox+fw*0.5,sy+oy+fh*0.15);
  ctx.lineTo(sx+ox+fw*0.45,sy+oy+fh*0.25); ctx.lineTo(sx+ox+fw*0.1,sy+oy+fh*0.1); ctx.closePath(); ctx.fill();
  ctx.globalAlpha=1;
  isoL(ctx,sx+ox,sy+oy,fw,fh,wh,dk(col,-28));
  isoR(ctx,sx+ox,sy+oy,fw,fh,wh,dk(col,-44));
  // Drawer handle
  ctx.strokeStyle=dk(col,30); ctx.lineWidth=1.5*z;
  ctx.beginPath(); ctx.moveTo(sx+ox+fw*0.7,sy+oy+fh*0.6); ctx.lineTo(sx+ox+fw*0.85,sy+oy+fh*0.6); ctx.stroke();
  // Monitor
  const mw=fw*0.36,mx=sx+ox+fw*0.3,my=sy+oy-19*z;
  ctx.fillStyle=C.monitor_dark;
  ctx.beginPath(); ctx.roundRect(mx,my-16*z,mw,16*z,2*z); ctx.fill();
  const sg=ctx.createLinearGradient(mx,my-15*z,mx,my-2*z);
  sg.addColorStop(0,'rgba(80,160,255,0.7)'); sg.addColorStop(1,'rgba(30,80,200,0.25)');
  ctx.fillStyle=sg;
  ctx.beginPath(); ctx.roundRect(mx+1.5*z,my-14.5*z,mw-3*z,13*z,1.5*z); ctx.fill();
  // Monitor stand
  ctx.fillStyle=dk(C.monitor_dark,15);
  ctx.beginPath(); ctx.roundRect(mx+mw*0.32,my-2*z,mw*0.36,4*z,z); ctx.fill();
}

function drawLaptop(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom;
  ctx.fillStyle='#d0d0d0';
  ctx.beginPath(); ctx.roundRect(sx+tw*0.35,sy+th*0.32,tw*0.32,th*0.24,2*z); ctx.fill();
  ctx.fillStyle='rgba(100,160,255,0.5)';
  ctx.beginPath(); ctx.roundRect(sx+tw*0.36,sy+th*0.18,tw*0.30,th*0.14,2*z); ctx.fill();
}

function drawChair(ctx,sx,sy,tw,th,cam,col=C.chair_dark){
  const z=cam.zoom,cx=sx+tw*0.58,cy=sy+th*0.68,r=8*z;
  ctx.fillStyle=col;
  ctx.beginPath(); ctx.ellipse(cx,cy,r,r*0.46,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle=dk(col,-12);
  ctx.beginPath(); ctx.roundRect(cx-r*0.55,cy-r*1.45,r*1.1,r*1.05,2*z); ctx.fill();
  // Wheels (subtle)
  ctx.fillStyle='#1a1a1a';
  for(let a=0;a<4;a++){const ang=(a/4)*Math.PI*2,wx=cx+Math.cos(ang)*r*0.72,wy=cy+Math.sin(ang)*r*0.34;ctx.beginPath();ctx.arc(wx,wy,1.5*z,0,Math.PI*2);ctx.fill();}
}

function drawPlant(ctx,sx,sy,tw,th,cam,size=1){
  const z=cam.zoom*size,px=sx+tw*0.18,py=sy+th*0.62;
  ctx.fillStyle='#e0e0d8';
  ctx.beginPath(); ctx.roundRect(px-5*z,py,10*z,8*z,3*z); ctx.fill();
  const lc=['#3a7a3a','#4a9a4a','#2d6a2d'];
  for(let i=0;i<5;i++){
    const ang=(i/5)*Math.PI*2-0.3,lx=px+Math.cos(ang)*7*z,ly=py-3*z+Math.sin(ang)*4.5*z;
    ctx.fillStyle=lc[i%3];
    ctx.beginPath(); ctx.ellipse(lx,ly,6.5*z,4*z,ang,0,Math.PI*2); ctx.fill();
  }
}

function drawPendant(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,lx=sx+tw*0.5,ly=sy+th*0.14;
  ctx.strokeStyle='#999'; ctx.lineWidth=z*0.7;
  ctx.beginPath(); ctx.moveTo(lx,ly-8*z); ctx.lineTo(lx,ly); ctx.stroke();
  ctx.fillStyle='#b08848';
  ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(lx-8*z,ly+10*z); ctx.lineTo(lx+8*z,ly+10*z); ctx.closePath(); ctx.fill();
  const g=ctx.createRadialGradient(lx,sy+th*0.56,0,lx,sy+th*0.56,28*z);
  g.addColorStop(0,'rgba(255,220,120,0.20)'); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g;
  ctx.beginPath(); ctx.ellipse(lx,sy+th*0.56,28*z,15*z,0,0,Math.PI*2); ctx.fill();
}

function drawServerRack(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom,rx=sx+tw*0.26,ry=sy+th*0.08,rw=tw*0.46,rh=48*z;
  isoTop(ctx,rx,ry-rh*0.38,rw,th*0.28,'#18202e');
  isoL(ctx,rx,ry-rh*0.38,rw,th*0.28,rh,'#101620');
  isoR(ctx,rx,ry-rh*0.38,rw,th*0.28,rh,dk('#101620',-12));
  // LED strips
  for(let i=0;i<6;i++){
    const clr=i%3===0?'#00e870':i%3===1?'#0070ff':'#ff3030';
    ctx.fillStyle=clr; ctx.globalAlpha=0.65+0.28*Math.abs(Math.sin(Date.now()*0.003+i));
    ctx.fillRect(rx+3*z,ry-rh*0.38+rh*0.06+i*rh*0.14,rw-6*z,2.5*z);
  }
  ctx.globalAlpha=1;
}

function drawRoundTable(ctx,sx,sy,tw,th,cam,amber=false){
  const z=cam.zoom,cx=sx+tw*0.5,cy=sy+th*0.58;
  const c=amber?'rgba(220,180,60,0.48)':'rgba(180,230,255,0.42)';
  const sc=amber?'rgba(210,170,20,0.85)':'rgba(150,200,255,0.8)';
  ctx.fillStyle=c; ctx.strokeStyle=sc; ctx.lineWidth=2*z;
  ctx.beginPath(); ctx.ellipse(cx,cy,tw*0.26,th*0.20,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
  ctx.strokeStyle=amber?'#c8a030':'#aaa'; ctx.lineWidth=3*z;
  ctx.beginPath(); ctx.moveTo(cx,cy+th*0.11); ctx.lineTo(cx,cy+th*0.21); ctx.stroke();
}

function drawPinBoard(ctx,sx,sy,tw,th,cam){
  const z=cam.zoom;
  const bx=sx+tw*0.08,by=sy-WALL_H*cam.zoom*0.80,bw=tw*0.84,bh=WALL_H*cam.zoom*0.54;
  ctx.fillStyle='#c0a050'; ctx.strokeStyle='#7a5020'; ctx.lineWidth=2*z;
  ctx.beginPath(); ctx.roundRect(bx,by,bw,bh,4*z); ctx.fill(); ctx.stroke();
  [[0.15,0.25,'#fff8e0'],[0.42,0.45,'#e8f8ff'],[0.66,0.28,'#f0ffe8']].forEach(([rx,ry,cc])=>{
    ctx.fillStyle=cc; ctx.strokeStyle='#ccc'; ctx.lineWidth=z;
    ctx.beginPath(); ctx.roundRect(bx+bw*rx,by+bh*ry,bw*0.22,bh*0.40,2*z); ctx.fill(); ctx.stroke();
    ctx.fillStyle='#e03030'; ctx.beginPath(); ctx.arc(bx+bw*rx+bw*0.11,by+bh*ry,3*z,0,Math.PI*2); ctx.fill();
  });
}

/* ── Corridor direction marker ───────────────────────────────────── */
function drawCorridorArrow(ctx,sx,sy,tw,th,cam,dir='right'){
  const z=cam.zoom,cx=sx+tw/2,cy=sy+th*0.58;
  ctx.strokeStyle='rgba(120,140,160,0.35)'; ctx.lineWidth=2*z; ctx.lineCap='round';
  if(dir==='right'){
    ctx.beginPath(); ctx.moveTo(cx-tw*0.22,cy); ctx.lineTo(cx+tw*0.18,cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx+tw*0.10,cy-th*0.12); ctx.lineTo(cx+tw*0.18,cy); ctx.lineTo(cx+tw*0.10,cy+th*0.12); ctx.stroke();
  }else{
    ctx.beginPath(); ctx.moveTo(cx+tw*0.22,cy); ctx.lineTo(cx-tw*0.18,cy); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx-tw*0.10,cy-th*0.12); ctx.lineTo(cx-tw*0.18,cy); ctx.lineTo(cx-tw*0.10,cy+th*0.12); ctx.stroke();
  }
}

/* ── Workflow floor arrows ──────────────────────────────────────── */
const ARROWS=[
  {from:{gx:2,gy:1},to:{gx:5,gy:1},color:C.arrow_rsch},
  {from:{gx:6,gy:1},to:{gx:7,gy:1},color:C.arrow_write},
  {from:{gx:8,gy:1},to:{gx:11,gy:1},color:C.arrow_image},
  {from:{gx:12,gy:1},to:{gx:12,gy:4},color:C.arrow_qa},
  {from:{gx:13,gy:5},to:{gx:14,gy:2},color:C.arrow_approve},
  {from:{gx:14,gy:1},to:{gx:15,gy:1},color:C.arrow_pub},
];

function drawWorkflowArrows(ctx,cam,t){
  for(const {from,to,color}of ARROWS){
    const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
    const a=worldToScreen(from.gx,from.gy,cam),b=worldToScreen(to.gx,to.gy,cam);
    const ax=a.sx+tw/2,ay=a.sy+th*0.72,bx=b.sx+tw/2,by=b.sy+th*0.72;
    const pulse=0.55+0.45*Math.abs(Math.sin(t*1.4));
    ctx.strokeStyle=color; ctx.lineWidth=2.5*cam.zoom; ctx.globalAlpha=pulse*0.65;
    ctx.setLineDash([7*cam.zoom,5*cam.zoom]);
    ctx.lineDashOffset=-(t*38*cam.zoom)%((7+5)*cam.zoom);
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.setLineDash([]);
    // Glow
    ctx.shadowColor=color; ctx.shadowBlur=6*cam.zoom;
    ctx.lineWidth=1.2*cam.zoom; ctx.globalAlpha=pulse*0.35;
    ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(bx,by); ctx.stroke();
    ctx.shadowBlur=0; ctx.globalAlpha=1;
    // Arrowhead
    const dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
    if(len<4)continue;
    const ux=dx/len,uy=dy/len,sz=7*cam.zoom;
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
  // Director (gx=0-1) — walnut desk, windows, plants
  [0,0,'window',{}],[0,1,'window',{}],
  [1,1,'desk',{col:C.desk_walnut,s:0.84}],[1,1,'chair',{col:C.chair_leather}],
  [0,1,'pendant',{}],[0,2,'plant',{sz:1.3}],[1,0,'plant',{sz:0.9}],

  // Research (gx=2-4) — dual desks
  [2,0,'desk',{col:C.desk_walnut}],[2,0,'chair',{}],[2,0,'pendant',{}],
  [3,0,'desk',{col:C.desk_walnut}],[3,0,'chair',{}],
  [2,1,'desk',{col:C.desk_walnut}],[2,1,'chair',{}],
  [4,0,'desk',{col:C.desk_walnut}],[4,0,'chair',{}],[3,1,'plant',{sz:1.1}],
  [4,1,'pinboard',{}],

  // Writing (gx=5-6)
  [5,0,'desk',{col:'#9a7450'}],[5,0,'laptop',{}],[5,0,'chair',{col:C.chair_blue}],[5,0,'pendant',{}],
  [6,0,'desk',{col:'#9a7450'}],[6,0,'chair',{col:C.chair_blue}],
  [5,1,'desk',{col:'#9a7450'}],[5,1,'laptop',{}],[5,1,'chair',{col:C.chair_blue}],
  [6,1,'plant',{sz:1.1}],

  // Image studio (gx=7-8) — dark
  [7,0,'desk',{col:C.desk_dark}],[7,0,'chair',{col:'#202028'}],[7,0,'pendant',{}],
  [8,0,'server',{}],[7,1,'plant',{sz:0.9}],

  // Dev/Automation (gx=9-10) — servers
  [9,0,'server',{}],[10,0,'server',{}],[9,0,'pendant',{}],
  [9,1,'desk',{col:C.desk_dark}],[9,1,'chair',{col:'#1a2a3a'}],[10,1,'plant',{sz:0.9}],

  // QA (gx=11-12) — amber desks
  [11,0,'desk',{col:'#906a30'}],[11,0,'chair',{}],[11,0,'pendant',{}],
  [12,0,'desk',{col:'#906a30'}],[12,0,'chair',{}],
  [11,1,'desk',{col:'#906a30'}],[11,1,'chair',{}],[12,1,'plant',{sz:1.0}],

  // Glass partitions between upper zones
  [4,0,'glass',{side:'left'}],[4,1,'glass',{side:'left'}],
  [8,0,'glass',{side:'left'}],[8,1,'glass',{side:'left'}],
  [10,0,'glass',{side:'left'}],[10,1,'glass',{side:'left'}],
  [13,0,'glass',{side:'right'}],[13,1,'glass',{side:'right'}],

  // Corridor row 3 — directional markers, 2 plants only at ends
  [1,3,'corridor-arrow',{dir:'right'}],[5,3,'corridor-arrow',{dir:'right'}],
  [9,3,'corridor-arrow',{dir:'right'}],[13,3,'corridor-arrow',{dir:'right'}],
  [4,3,'plant',{sz:0.7}],[12,3,'plant',{sz:0.7}],

  // Collaboration (gx=0-7,gy=4) — one plant
  [3,4,'roundtable',{amber:false}],[5,4,'roundtable',{amber:false}],
  [1,4,'plant',{sz:1.1}],
  [2,4,'chair',{col:C.chair_dark}],[4,4,'chair',{col:C.chair_dark}],

  // Approval (gx=10-13,gy=4-6) — amber glass room, 1 plant
  [11,4,'roundtable',{amber:true}],[11,5,'roundtable',{amber:true}],
  [12,5,'plant',{sz:0.9}],
  [10,5,'chair',{col:'#5a4010'}],[12,4,'chair',{col:'#5a4010'}],
  [10,4,'pendant',{}],[11,5,'pendant',{}],
  // Approval glass walls — gold brass frames per reference 08
  [13,4,'glass',{side:'left',gold:true}],[13,5,'glass',{side:'left',gold:true}],[13,6,'glass',{side:'left',gold:true}],

  // Publishing (gx=14,gy=0-6)
  [14,0,'desk',{col:C.desk_white,s:0.78}],[14,0,'chair',{col:'#2a4a3a'}],[14,0,'pendant',{}],
  [14,1,'desk',{col:C.desk_white,s:0.78}],[14,1,'chair',{col:'#2a4a3a'}],
  [14,4,'desk',{col:C.desk_white,s:0.78}],[14,4,'chair',{col:'#2a4a3a'}],

  // Deliverables wall (gx=15)
  [15,1,'pinboard',{}],

  // PFW zone (gx=0-5,gy=5-6) — purple desks, 1 plant
  [0,5,'desk',{col:'#7a4a90'}],[0,5,'chair',{col:'#3a1a50'}],[0,5,'pendant',{}],
  [1,5,'desk',{col:'#7a4a90'}],[1,5,'chair',{col:'#3a1a50'}],
  [2,5,'desk',{col:'#7a4a90'}],[2,5,'chair',{col:'#3a1a50'}],
  [3,5,'desk',{col:'#7a4a90'}],[3,5,'chair',{col:'#3a1a50'}],[4,5,'plant',{sz:1.0}],
  [5,5,'desk',{col:'#7a4a90'}],[5,5,'chair',{col:'#3a1a50'}],

  // Lower corridor row 7 — arrows only
  [3,7,'corridor-arrow',{dir:'right'}],[8,7,'corridor-arrow',{dir:'right'}],

  // Server room (gx=0-4,gy=8)
  [0,8,'server',{}],[1,8,'server',{}],[3,8,'server',{}],[4,8,'server',{}],
];

function drawFurnitureItem(ctx,gx,gy,type,params,cam){
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  if(!isFinite(sx)||!isFinite(sy)||!isFinite(tw)||!isFinite(th)) return;
  switch(type){
    case 'desk':            drawDesk(ctx,sx,sy,tw,th,cam,params.col||C.desk_walnut,params.s); break;
    case 'laptop':          drawLaptop(ctx,sx,sy,tw,th,cam); break;
    case 'chair':           drawChair(ctx,sx,sy,tw,th,cam,params.col||C.chair_dark); break;
    case 'plant':           drawPlant(ctx,sx,sy,tw,th,cam,params.sz||1); break;
    case 'pendant':         drawPendant(ctx,sx,sy,tw,th,cam); break;
    case 'server':          drawServerRack(ctx,sx,sy,tw,th,cam); break;
    case 'roundtable':      drawRoundTable(ctx,sx,sy,tw,th,cam,params.amber); break;
    case 'glass':           drawGlass(ctx,sx,sy,tw,th,cam,params.side||'left',params.gold||false); break;
    case 'window':          drawWindow(ctx,sx,sy,tw,th,cam); break;
    case 'pinboard':        drawPinBoard(ctx,sx,sy,tw,th,cam); break;
    case 'corridor-arrow':  drawCorridorArrow(ctx,sx,sy,tw,th,cam,params.dir||'right'); break;
  }
}

/* ── Zone labels ─────────────────────────────────────────────────── */
function drawZoneLabels(ctx,cam,filterSet){
  if(cam.zoom<0.44) return;
  for(const [zone,center]of Object.entries(ZONE_CENTERS)){
    // When filterSet is provided, only draw matching zones
    if(filterSet && !filterSet.has(zone)) continue;
    const info=ZONES[zone]; if(!info?.label) continue;
    const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
    const {sx,sy}=worldToScreen(center.gx,center.gy,cam);
    // Place label at front of tile (bottom vertex)
    const lx=sx+tw/2, ly=sy+th*0.95;
    const fs=Math.max(7,9*cam.zoom);
    ctx.font=`600 ${fs}px Inter,system-ui,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='top';
    const mw=ctx.measureText(info.label).width;
    // Pill background
    ctx.fillStyle='rgba(5,11,24,0.72)';
    ctx.beginPath(); ctx.roundRect(lx-mw/2-5*cam.zoom,ly-1,mw+10*cam.zoom,fs*1.5,3*cam.zoom); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.88)'; ctx.fillText(info.label,lx,ly);
  }
}

/* ── Approval card ───────────────────────────────────────────────── */
function drawApprovalCard(ctx,approvals,cam,t){
  if(!approvals?.length) return;
  const {sx,sy}=worldToScreen(12,5,cam);
  const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
  const cx=sx+tw*0.5,cy=sy-8*cam.zoom;
  const w=72*cam.zoom,h=44*cam.zoom,p=0.7+0.3*Math.abs(Math.sin(t*2.1));
  ctx.fillStyle=`rgba(245,158,11,${0.16*p})`;
  ctx.beginPath(); ctx.ellipse(cx,cy-h/2,w*0.75,h*0.65,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='rgba(255,248,216,0.97)'; ctx.strokeStyle='#f59e0b'; ctx.lineWidth=2*cam.zoom;
  ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,5*cam.zoom); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#92400e'; ctx.font=`700 ${8.5*cam.zoom}px Inter,sans-serif`;
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('⏳ APPROVAL',cx,cy-h*0.68);
  ctx.fillStyle='#1c1800'; ctx.font=`${7*cam.zoom}px Inter,sans-serif`;
  const lbl=(approvals[0]?.article||approvals[0]?.title||'WF-2026-001').slice(0,15);
  ctx.fillText(lbl,cx,cy-h*0.28);
}

/* ── Deliverable pins ────────────────────────────────────────────── */
const TYPE_ICON={'blog':'📄','social':'📱','image':'🖼️','video':'🎬','report':'📊'};
function drawDeliverables(ctx,items,cam){
  if(cam.zoom<0.5) return;
  (items||[]).slice(-4).forEach((d,i)=>{
    const {sx,sy}=worldToScreen(15,1+i*0.42,cam);
    const tw=TILE_W*cam.zoom,th=TILE_H*cam.zoom;
    const cx=sx+tw*0.45,cy=sy-18*cam.zoom-i*11*cam.zoom;
    const w=64*cam.zoom,h=38*cam.zoom;
    const published=d.status==='published'||d.status==='PUBLISHED';
    ctx.fillStyle='rgba(255,252,228,0.97)';
    ctx.strokeStyle=published?'#10b981':'#c2a040'; ctx.lineWidth=1.5*cam.zoom;
    ctx.shadowColor='rgba(0,0,0,0.14)'; ctx.shadowBlur=4*cam.zoom;
    ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,4*cam.zoom); ctx.fill(); ctx.stroke(); ctx.shadowBlur=0;
    // Pin
    ctx.fillStyle=published?'#10b981':'#e04040';
    ctx.beginPath(); ctx.arc(cx,cy-h,4*cam.zoom,0,Math.PI*2); ctx.fill();
    // Type icon + title
    ctx.font=`${7*cam.zoom}px Inter,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.fillStyle='#4a2800';
    const icon=TYPE_ICON[d.type||'blog']||'📄';
    ctx.fillText(icon+' '+(d.title||d.filename||'Output').slice(0,10),cx,cy-h*0.65);
    // Status chip
    ctx.fillStyle=published?'rgba(16,185,129,0.18)':'rgba(202,160,64,0.18)';
    ctx.beginPath(); ctx.roundRect(cx-w*0.35,cy-h*0.32,w*0.7,h*0.26,2*cam.zoom); ctx.fill();
    ctx.fillStyle=published?'#10b981':'#b08020';
    ctx.font=`600 ${6*cam.zoom}px Inter,sans-serif`;
    ctx.fillText(published?'PUBLISHED':'DRAFT',cx,cy-h*0.18);
  });
}

/* ── Character ───────────────────────────────────────────────────── */
const SUIT_COLOR={
  'sgc-director':'#1e3a6e',          'ssg-brand-lead':'#1a5070',
  'ssg-classes':'#3d2a7a',           'ssg-church-restoration':'#2d4a20',
  'swt-brand-lead':'#0a4060',        'shi-brand-lead':'#4a2070',
  'picture-framing-brand-lead':'#601a90','web-builder':'#1a5045',
  'content-seo':'#5a4010',           'qa-controller':'#6a1515',
  'ssg-classes-keyword-research':'#1a3568','ssg-classes-content-strategist':'#3a2078',
  'ssg-classes-blog-writer':'#1e2870',    'ssg-classes-hero-image':'#4a1a7a',
  'ssg-classes-seo-qa':'#5a3800',        'ssg-classes-editorial-qa':'#5a3000',
  'ssg-classes-blog-publisher':'#0a4020','ssg-classes-reporting':'#2a3040',
  'pfwks-seo-creator':'#502a70',     'pfwks-hero-generator':'#6a1850',
  'pfwks-fb-poster':'#0a3080',       'pfwks-ig-poster':'#6a1240',
  'pfwks-pin-poster':'#6a0c10',      'pfwks-video-producer':'#3a1878',
};

// Outfit styles: 0=suit/tie, 1=blazer/no-tie, 2=turtleneck, 3=casual-shirt
const OUTFIT_IDX=(id)=>Math.abs(id.split('').reduce((a,c)=>a+c.charCodeAt(0)*3,0))%4;
// Hair shapes: 0=short-flat, 1=side-part, 2=wavy, 3=bun, 4=short-curly
const HAIR_IDX =(id)=>Math.abs(id.split('').reduce((a,c)=>a+c.charCodeAt(0)*7,0))%5;
const SKIN_IDX =(id)=>Math.abs(id.split('').reduce((a,c)=>a+c.charCodeAt(0),0))%C.skin.length;

function drawHair(ctx,hx,hy,HR,hairStyle,hairColor,z){
  ctx.fillStyle=hairColor;
  if(hairStyle===0){
    // Short flat
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.95,0.05); ctx.fill();
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.0); ctx.fill();
  }else if(hairStyle===1){
    // Side part
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.9,0.15); ctx.fill();
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.05); ctx.fill();
    ctx.beginPath(); ctx.moveTo(hx-HR*0.2,hy-HR*0.92);
    ctx.quadraticCurveTo(hx+HR*0.6,hy-HR*1.1,hx+HR*0.9,hy-HR*0.7); ctx.fill();
  }else if(hairStyle===2){
    // Wavy
    ctx.beginPath(); ctx.arc(hx,hy,HR*1.06,-Math.PI*0.85,0.18); ctx.fill();
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.0); ctx.fill();
    // Wavy tendrils
    ctx.beginPath();
    ctx.moveTo(hx-HR*0.8,hy-HR*0.6);
    ctx.quadraticCurveTo(hx-HR*1.1,hy-HR*0.3,hx-HR*0.9,hy+HR*0.1);
    ctx.lineWidth=3*z; ctx.strokeStyle=hairColor; ctx.stroke();
  }else if(hairStyle===3){
    // Bun
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.9,0.05); ctx.fill();
    ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.0); ctx.fill();
    ctx.beginPath(); ctx.arc(hx,hy-HR*1.02,HR*0.35,0,Math.PI*2); ctx.fill();
  }else{
    // Short curly
    for(let i=0;i<5;i++){
      const ang=-Math.PI+i*Math.PI*0.22;
      ctx.beginPath(); ctx.arc(hx+Math.cos(ang)*HR*0.72,hy+Math.sin(ang)*HR*0.72,HR*0.32,0,Math.PI*2); ctx.fill();
    }
    ctx.beginPath(); ctx.arc(hx,hy-HR*0.6,HR*0.35,0,Math.PI*2); ctx.fill();
  }
}

function drawOutfit(ctx,bx,by,BW,BH,suit,outfitStyle,z){
  if(outfitStyle===0){
    // Classic suit + tie
    ctx.fillStyle=suit;
    ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.74,6*z); ctx.fill();
    ctx.fillStyle='#eceef4';
    ctx.beginPath(); ctx.roundRect(bx-3*z,by-BH/4+4*z,6*z,BH*0.42,2*z); ctx.fill();
    ctx.fillStyle='#8a1020';
    ctx.beginPath(); ctx.moveTo(bx-2*z,by-BH/4+5*z); ctx.lineTo(bx+2*z,by-BH/4+5*z);
    ctx.lineTo(bx+2.5*z,by-BH/4+BH*0.33); ctx.lineTo(bx-2.5*z,by-BH/4+BH*0.33);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle=dk(suit,20);
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by-BH/4); ctx.lineTo(bx-3*z,by-BH/4+9*z); ctx.lineTo(bx-3*z,by-BH/4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by-BH/4); ctx.lineTo(bx+3*z,by-BH/4+9*z); ctx.lineTo(bx+3*z,by-BH/4); ctx.closePath(); ctx.fill();
  }else if(outfitStyle===1){
    // Open blazer — no tie, lighter shirt
    ctx.fillStyle=suit;
    ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.74,6*z); ctx.fill();
    ctx.fillStyle='#dce4f0';
    ctx.beginPath(); ctx.roundRect(bx-BW*0.25,by-BH/4+3*z,BW*0.5,BH*0.45,2*z); ctx.fill();
    // Open lapels
    ctx.fillStyle=dk(suit,22);
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by-BH/4); ctx.lineTo(bx-BW*0.18,by-BH/4+12*z); ctx.lineTo(bx-BW*0.18,by-BH/4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by-BH/4); ctx.lineTo(bx+BW*0.18,by-BH/4+12*z); ctx.lineTo(bx+BW*0.18,by-BH/4); ctx.closePath(); ctx.fill();
  }else if(outfitStyle===2){
    // Turtleneck
    ctx.fillStyle=dk(suit,10);
    ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.74,6*z); ctx.fill();
    ctx.fillStyle=dk(suit,30);
    ctx.beginPath(); ctx.roundRect(bx-BW*0.3,by-BH/4,BW*0.6,BH*0.16,4*z); ctx.fill();
  }else{
    // Casual shirt with collar
    ctx.fillStyle=dk(suit,40);
    ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.74,6*z); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.roundRect(bx-BW*0.2,by-BH/4+2*z,BW*0.4,BH*0.5,2*z); ctx.fill();
    // Button placket dots
    ctx.fillStyle='rgba(0,0,0,0.18)';
    for(let i=0;i<3;i++) { ctx.beginPath(); ctx.arc(bx,by-BH/4+8*z+i*7*z,1.5*z,0,Math.PI*2); ctx.fill(); }
  }
}

/* ── Sprite-based character renderer (Phase D.2) ────────────────────────────
 *
 * Render order per agent:
 *   1. aura / zone glow (Canvas2D)
 *   2. sprite body (ctx.drawImage, anchored at foot or seat)
 *   3. desk-front occlusion quad (Canvas2D, see renderWorld PASS 5b)
 *   4. procedural halo, only if halo_source === 'canvas'
 *   5. badges (⚠ ⏳ ✓) and hover label (Canvas2D)
 *
 * Returns true when the sprite was drawn; false → fallback to drawAgent().
 */
function drawSpriteAgent(ctx, cx, cy, agent, cam, t, vsOnly=false) {
  const reg  = SPRITE_REGISTRY[agent.id];
  if (!reg) return false;

  const { poseKey, mirror } = resolvePoseKey(agent);
  const pose = reg.poses[poseKey] ?? reg.poses['idle_se'];
  if (!pose) return false;

  // Resolve actual poseKey used (fallback chain)
  const usedKey = reg.poses[poseKey] ? poseKey : 'idle_se';
  const img = getSpriteImg(agent.id, usedKey);
  if (!img?.complete || img.naturalWidth === 0) return false;   // loading → procedural fallback

  const z    = cam.zoom;
  const charScale = reg.char_scale || 1;   // per-character scale normalization
  const dim  = SPRITE_SCALE * z * charScale;  // rendered square size (normalized)
  const nf   = reg.norm_foot;
  const sim  = agent._simState;
  const isSeated = pose.anchor === 'seat';
  const isBakedHalo = pose.halo_source === 'baked';
  // ── Foot / seat anchor Y ─────────────────────────────────────────────────
  // cy is charScreenPos (tile bottom-vertex).  Shift up so the character's
  // foot contact (at norm_foot * dim) lands at cy.
  const footPx = nf * dim;
  let dy = 0;
  if (isSeated) {
    // Torso-only seated: shift up an extra SEAT_LIFT fraction so the torso
    // appears above the desk surface (spec: arm alignment with keyboard).
    dy = SEAT_LIFT * dim;
  }
  const drawX = cx - dim * 0.5;
  const drawY = cy - footPx + dy;
  // ── Aura (Canvas2D, same as procedural) ──────────────────────────────────
  const pulse    = Math.sin(t * 2.6) * 0.5 + 0.5;
  const isWork   = sim === 'working';
  const isAppr   = sim === 'presenting';
  const isBlk    = sim === 'blocked';
  const isSuccess = sim === 'success';
  const isWalk   = agent._walking;

  if (isWork || isAppr || isBlk || isSuccess) {
    const ac = isSuccess ? 'rgba(251,191,36,0.22)'
             : isBlk     ? 'rgba(239,68,68,0.16)'
             : isAppr    ? 'rgba(245,158,11,0.20)'
             : 'rgba(34,197,94,0.18)';
    const ar = (isWork || isSuccess ? 48 : 40) * z;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, ar);
    g.addColorStop(0, ac); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.ellipse(cx, cy, ar, ar * 0.50, 0, 0, Math.PI * 2); ctx.fill();
  }
  // ── Draw sprite ───────────────────────────────────────────────────────────
  const breatheY = Math.sin(t * 1.0) * 0.9 * z;
  const walkBob  = isWalk ? Math.sin(t * 7) * 2.8 * z : 0;
  const succBob  = isSuccess ? Math.abs(Math.sin(t * 4)) * 3 * z : 0;
  const totalBob = breatheY + walkBob + succBob;
  ctx.save();
  if (mirror) {
    // Horizontal flip around sprite centre
    ctx.translate(cx, 0);
    ctx.scale(-1, 1);
    ctx.translate(-cx, 0);
  }
  ctx.drawImage(img, drawX, drawY + totalBob, dim, dim);
  ctx.restore();

  // ── DEBUG OVERLAY (vsOnly mode) ────────────────────────────────────────────
  // Shows sprite bounds, foot anchor, seat anchor for visual QA
  if (vsOnly) {
    const oz = cam.zoom;
    // Sprite canvas bounds (cyan dashed)
    ctx.strokeStyle = 'cyan'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]);
    ctx.strokeRect(drawX, drawY + totalBob, dim, dim);
    ctx.setLineDash([]);
    
    // Foot anchor point (magenta dot at cy — the tile floor)
    ctx.fillStyle = '#ff00ff';
    ctx.beginPath(); ctx.arc(cx, cy, 4 * oz, 0, Math.PI * 2); ctx.fill();
    ctx.font = `${8 * oz}px monospace`; ctx.textAlign = 'left';
    ctx.fillText('foot', cx + 6 * oz, cy + 3 * oz);
    
    // If seated, show seat anchor
    if (isSeated) {
      const seatY = cy - SEAT_LIFT * dim;
      ctx.fillStyle = '#00ff00';
      ctx.beginPath(); ctx.arc(cx, seatY, 4 * oz, 0, Math.PI * 2); ctx.fill();
      ctx.fillText('seat', cx + 6 * oz, seatY + 3 * oz);
    }
    
    // Label with scale info
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(drawX, drawY + totalBob + dim - 14 * oz, dim, 14 * oz);
    ctx.fillStyle = '#fff'; ctx.font = `${7 * oz}px monospace`; ctx.textAlign = 'center';
    ctx.fillText(`scale:${charScale.toFixed(2)} dim:${dim.toFixed(0)}`, cx, drawY + totalBob + dim - 4 * oz);
  }

  // ── Procedural halo — only when sprite's halo was stripped ───────────────
  if (!isBakedHalo) {
    const HR = 13 * z;
    const haloC = isSuccess ? '#fbbf24' : isWork ? '#22c55e' : isAppr ? '#f59e0b'
               : isBlk ? '#ef4444' : '#475569';
    const haloY = drawY + totalBob + (0.10 * dim); // above head
    const haloRx = HR * 1.65, haloRy = haloRx * 0.28;
    const haloTube = 3.5 * z;
    const ha = (isWork || isAppr || isSuccess) ? 0.90 + pulse * 0.08 : 0.30 + pulse * 0.07;
    ctx.globalAlpha = ha;
    ctx.strokeStyle = dk(haloC, -40); ctx.lineWidth = haloTube * 2.8;
    ctx.beginPath(); ctx.ellipse(cx, haloY, haloRx, haloRy, 0, 0, Math.PI); ctx.stroke();
    ctx.strokeStyle = haloC; ctx.lineWidth = haloTube * 2;
    ctx.beginPath(); ctx.ellipse(cx, haloY, haloRx, haloRy, 0, Math.PI, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // ── Status badges ─────────────────────────────────────────────────────────
  const badgeY = drawY + totalBob + 0.06 * dim;
  if (isBlk) {
    ctx.font = `bold ${11 * z}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ef4444'; ctx.fillText('⚠', cx, badgeY - 9 * z);
  }
  if (isAppr && !isWalk) {
    ctx.font = `bold ${10 * z}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f59e0b'; ctx.fillText('⏳', cx, badgeY - 9 * z);
  }
  if (isSuccess) {
    ctx.font = `bold ${12 * z}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fbbf24'; ctx.globalAlpha = 0.8 + pulse * 0.2;
    ctx.fillText('✓', cx, badgeY - 11 * z); ctx.globalAlpha = 1;
  }
  if (isWork && !isWalk && agent.current_stage && cam.zoom >= 0.85) {
    const badge = agent.current_stage.slice(0, 14);
    const fs2   = 6.5 * z;
    ctx.font = `600 ${fs2}px Inter,system-ui,sans-serif`;
    ctx.textAlign = 'center';
    const bw2 = ctx.measureText(badge).width + 8 * z;
    const by2 = badgeY - 16 * z;
    ctx.fillStyle = 'rgba(5,11,24,0.88)';
    ctx.beginPath(); ctx.roundRect(cx - bw2 / 2, by2 - fs2 * 0.8, bw2, fs2 * 1.6, 3 * z); ctx.fill();
    ctx.fillStyle = '#22c55e'; ctx.textBaseline = 'middle';
    ctx.fillText(badge, cx, by2);
  }
  return true; // sprite was drawn; skip procedural drawAgent()
}

function drawAgent(ctx,cx,cy,agent,cam,t){
  const z=cam.zoom;
  const raw=agent.status||agent.current_status||'idle';
  const simState=agent._simState||'idle';
  const st=raw.toLowerCase().replace(/ /g,'_');
  const isWork    = st==='working'||raw==='WORKING'||simState==='working';
  const isAppr    = st==='waiting_approval'||raw==='NEEDS_APPROVAL'||simState==='presenting';
  const isBlk     = st==='blocked'||st==='failed'||raw==='BLOCKED'||raw==='FAILED'||simState==='blocked';
  const isSuccess = simState==='success';
  const isWalk    = agent._walking||simState==='walking';
  const isSched   = st==='scheduled';
  const isPublishing = isWork&&!isWalk&&agent._stationKey==='publishing';
  const isSeated  = (isWork&&!isWalk) && (
    agent._stationKey==='research'||agent._stationKey==='strategy'||
    agent._stationKey==='writing'||agent._stationKey==='qa_seo'||
    agent._stationKey==='qa_editorial'||agent._stationKey==='publishing'
  );
  const isPresent = isAppr && !isWalk;
  const isImage   = isWork&&!isWalk&&agent._stationKey==='image_studio';

  const haloC = isSuccess?'#fbbf24':isWork?C.halo_working:isAppr?C.halo_approval:isBlk?C.halo_blocked:isSched?C.halo_sched:C.halo_idle;
  const suit  = SUIT_COLOR[agent.id]||'#2a3a5a';
  const skinI = SKIN_IDX(agent.id||'');
  const hairI = HAIR_IDX(agent.id||'');
  const outfI = OUTFIT_IDX(agent.id||'');

  const pulse   = Math.sin(t*2.6)*0.5+0.5;
  const breathe = Math.sin(t*1.0)*0.9*z;
  const walkBob = isWalk?Math.sin(t*7)*2.8*z:0;
  const successBob = isSuccess?Math.abs(Math.sin(t*4))*3*z:0;
  const lean    = (isWork&&!isSeated)?-2.5*z:0;
  const bob     = breathe + walkBob + successBob;
  const bx=cx+lean, by=cy+bob;

  const BW=26*z, BH=50*z, HR=13*z, LH=20*z;

  // 1. Aura
  if(isWork||isAppr||isBlk||isSuccess){
    const ac = isSuccess?'rgba(251,191,36,0.28)'
              :isBlk?'rgba(239,68,68,0.18)'
              :isAppr?'rgba(245,158,11,0.22)'
              :'rgba(34,197,94,0.20)';
    const ar=(isWork||isSuccess?48:40)*z;
    const g=ctx.createRadialGradient(bx,by,0,bx,by,ar);
    g.addColorStop(0,ac); g.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(bx,by,ar,ar*0.50,0,0,Math.PI*2); ctx.fill();
  }

  // Publishing green body outline (reference 09)
  if(isPublishing){
    const go=`rgba(34,197,94,${0.55+pulse*0.30})`;
    ctx.shadowColor='#22c55e'; ctx.shadowBlur=10*z;
    ctx.strokeStyle=go; ctx.lineWidth=3.5*z; ctx.lineCap='round';
    // Outline torso shape
    ctx.beginPath(); ctx.roundRect(bx-BW/2-3*z,by-BH/4-3*z,BW+6*z,BH*0.74+6*z,8*z); ctx.stroke();
    ctx.shadowBlur=0;
  }

  if(isSeated){
    // ── SEATED POSE ─────────────────────────────────────────────────
    // Torso only, no legs (sitting behind desk)
    drawOutfit(ctx,bx,by+8*z,BW*0.88,BH,suit,outfI,z);
    // Arms forward on desk
    ctx.strokeStyle=C.skin[skinI]; ctx.lineWidth=6.5*z; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(bx-BW/2*0.8,by+4*z); ctx.lineTo(bx-BW*0.72,by+14*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2*0.8,by+4*z); ctx.lineTo(bx+BW*0.72,by+14*z); ctx.stroke();
    // Subtle typing motion on working
    if(isWork){
      const ty=Math.sin(t*6)*1.5*z;
      ctx.beginPath(); ctx.arc(bx-BW*0.5,by+14*z+ty,2.5*z,0,Math.PI*2); ctx.fillStyle=C.skin[skinI]; ctx.fill();
      ctx.beginPath(); ctx.arc(bx+BW*0.5,by+14*z-ty,2.5*z,0,Math.PI*2); ctx.fill();
    }
  }else if(isPresent){
    // ── PRESENTING POSE ─────────────────────────────────────────────
    const ls=0;
    ctx.fillStyle=dk(suit,-20);
    ctx.beginPath(); ctx.roundRect(bx-BW/2+2*z,by+BH/2,BW/2-2*z,LH,3*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2,BW/2-2*z,LH,3*z); ctx.fill();
    ctx.fillStyle='#141414';
    ctx.beginPath(); ctx.roundRect(bx-BW/2+z,by+BH/2+LH-4*z,BW/2+z,5*z,2*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+z,by+BH/2+LH-4*z,BW/2+z,5*z,2*z); ctx.fill();
    drawOutfit(ctx,bx,by,BW,BH,suit,outfI,z);
    // Arms raised — presenting
    ctx.strokeStyle=C.skin[skinI]; ctx.lineWidth=7.5*z; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by); ctx.lineTo(bx-BW/2-14*z,by-14*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by); ctx.lineTo(bx+BW/2+14*z,by-14*z); ctx.stroke();
  }else if(isImage&&!isWalk){
    // ── IMAGE STUDIO — standing at render display ────────────────────
    ctx.fillStyle=dk(suit,-20);
    ctx.beginPath(); ctx.roundRect(bx-BW/2+2*z,by+BH/2,BW/2-2*z,LH,3*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2,BW/2-2*z,LH,3*z); ctx.fill();
    ctx.fillStyle='#141414';
    ctx.beginPath(); ctx.roundRect(bx-BW/2+z,by+BH/2+LH-4*z,BW/2+z,5*z,2*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+z,by+BH/2+LH-4*z,BW/2+z,5*z,2*z); ctx.fill();
    drawOutfit(ctx,bx,by,BW,BH,suit,outfI,z);
    // One arm reaching toward screen
    ctx.strokeStyle=C.skin[skinI]; ctx.lineWidth=7.5*z; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-8*z,by+12*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+18*z,by+4*z); ctx.stroke();
  }else{
    // ── STANDING POSE (walking / working-standing / idle) ────────────
    const ls=isWalk?Math.sin(t*7)*5*z:0;
    ctx.fillStyle=dk(suit,-20);
    ctx.beginPath(); ctx.roundRect(bx-BW/2+2*z,by+BH/2,BW/2-2*z,LH-ls,3*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2,BW/2-2*z,LH+ls,3*z); ctx.fill();
    ctx.fillStyle='#141414';
    ctx.beginPath(); ctx.roundRect(bx-BW/2+z,by+BH/2+LH-ls-4*z,BW/2+z,5*z,2*z); ctx.fill();
    ctx.beginPath(); ctx.roundRect(bx+z,by+BH/2+LH+ls-4*z,BW/2+z,5*z,2*z); ctx.fill();
    drawOutfit(ctx,bx,by,BW,BH,suit,outfI,z);
    ctx.strokeStyle=C.skin[skinI]; ctx.lineWidth=7.5*z; ctx.lineCap='round';
    if(isWork){
      ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-11*z,by+17*z); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+11*z,by+17*z); ctx.stroke();
    }else if(isSuccess){
      // Arms up — celebrating
      ctx.beginPath(); ctx.moveTo(bx-BW/2,by); ctx.lineTo(bx-BW/2-12*z,by-15*z); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx+BW/2,by); ctx.lineTo(bx+BW/2+12*z,by-15*z); ctx.stroke();
    }else{
      const armSwing=isWalk?Math.sin(t*7)*4*z:0;
      ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-5*z-armSwing,by+13*z); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+5*z+armSwing,by+13*z); ctx.stroke();
    }
  }

  // ── HEAD ──────────────────────────────────────────────────────────
  const hy_base = isSeated ? by-BH/4-HR+4*z : by-BH/4-HR;
  const hx=bx, hy=hy_base;
  // Hair back
  ctx.fillStyle=C.hair[skinI%C.hair.length];
  ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.9,0.1); ctx.fill();
  // Face
  ctx.fillStyle=C.skin[skinI];
  ctx.beginPath(); ctx.arc(hx,hy,HR,0,Math.PI*2); ctx.fill();
  // Hair (style-based)
  drawHair(ctx,hx,hy,HR,hairI,C.hair[skinI%C.hair.length],z);
  // Ear
  ctx.fillStyle=dk(C.skin[skinI],-10);
  ctx.beginPath(); ctx.ellipse(hx+HR*0.86,hy,2.8*z,3.8*z,0.2,0,Math.PI*2); ctx.fill();
  // Eyes
  ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.ellipse(hx-4*z,hy-0.5*z,2.6*z,2.1*z,0,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(hx+4*z,hy-0.5*z,2.6*z,2.1*z,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#18182a';
  ctx.beginPath(); ctx.arc(hx-4*z,hy-0.5*z,1.7*z,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx+4*z,hy-0.5*z,1.7*z,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#fff'; ctx.globalAlpha=0.72;
  ctx.beginPath(); ctx.arc(hx-3.2*z,hy-1.1*z,0.7*z,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx+4.8*z,hy-1.1*z,0.7*z,0,Math.PI*2); ctx.fill();
  ctx.globalAlpha=1;
  // Eyebrows
  ctx.strokeStyle=C.hair[skinI%C.hair.length]; ctx.lineWidth=1.6*z; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(hx-6*z,hy-4.5*z); ctx.lineTo(hx-2*z,hy-5.5*z); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx+2*z,hy-5.5*z); ctx.lineTo(hx+6*z,hy-4.5*z); ctx.stroke();
  // Mouth
  ctx.strokeStyle='#7a4a28'; ctx.lineWidth=1.5*z;
  if(isSuccess){ ctx.beginPath(); ctx.arc(hx,hy+2.5*z,4*z,0.1,Math.PI-0.1); ctx.stroke(); }
  else if(isWork){ ctx.beginPath(); ctx.moveTo(hx-3*z,hy+5*z); ctx.lineTo(hx+3*z,hy+5*z); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(hx,hy+3*z,3*z,0.2,Math.PI-0.2); ctx.stroke(); }
  // Nose
  ctx.strokeStyle=dk(C.skin[skinI],-22); ctx.lineWidth=z;
  ctx.beginPath(); ctx.arc(hx+1.5*z,hy+1.5*z,1.4*z,0.5,Math.PI+0.2); ctx.stroke();

  // ── HALO — 3D torus (tube ring, per reference 01) ────────────────
  // Rendered as a thick ellipse with inner/outer gradient to fake 3D depth
  const haloY=hy-HR-7*z, haloRx=HR*1.65, haloRy=haloRx*0.28;
  const haloTube=3.5*z; // tube cross-section half-width
  const ha=isWork||isAppr||isSuccess?0.90+pulse*0.08:0.30+pulse*0.07;
  ctx.globalAlpha=ha;
  // Outer glow
  if(isWork||isAppr||isSuccess){
    ctx.strokeStyle=haloC; ctx.lineWidth=(haloTube*2+8)*z;
    ctx.globalAlpha=(isWork||isAppr||isSuccess?0.16:0.04)*pulse;
    ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRy,0,0,Math.PI*2); ctx.stroke();
  }
  ctx.globalAlpha=ha;
  // Tube body — bottom shadow half
  ctx.strokeStyle=dk(haloC,-40); ctx.lineWidth=haloTube*2.8;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRy,0,0,Math.PI); ctx.stroke();
  // Tube body — top highlight half
  ctx.strokeStyle=haloC; ctx.lineWidth=haloTube*2;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRy,0,Math.PI,Math.PI*2); ctx.stroke();
  // Inner shadow (makes it look hollow / thick)
  ctx.strokeStyle='rgba(0,0,0,0.22)'; ctx.lineWidth=haloTube*0.9;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx-haloTube*0.6,haloRy-haloTube*0.2,0,0,Math.PI*2); ctx.stroke();
  ctx.globalAlpha=1;

  // ── STATUS ICONS (no permanent floating label) ────────────────────
  if(isBlk){
    ctx.font=`bold ${11*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#ef4444'; ctx.fillText('⚠',hx,haloY-9*z);
  }
  if(isAppr&&!isWalk){
    ctx.font=`bold ${10*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#f59e0b'; ctx.fillText('⏳',hx,haloY-9*z);
  }
  if(isSuccess){
    ctx.font=`bold ${12*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#fbbf24'; ctx.globalAlpha=0.8+pulse*0.2;
    ctx.fillText('✓',hx,haloY-11*z); ctx.globalAlpha=1;
  }
  if(isWork&&!isWalk){
    ctx.fillStyle=`rgba(34,197,94,${0.65+pulse*0.35})`;
    ctx.beginPath(); ctx.arc(hx+haloRx+3*z,haloY,3.5*z,0,Math.PI*2); ctx.fill();
    if(agent.current_stage&&cam.zoom>=0.85){
      const badge=agent.current_stage.slice(0,14);
      const fs2=6.5*z;
      ctx.font=`600 ${fs2}px Inter,sans-serif`;
      ctx.textAlign='center';
      const bw2=ctx.measureText(badge).width+8*z;
      const bx2=hx,by2=haloY-16*z;
      ctx.fillStyle='rgba(5,11,24,0.88)';
      ctx.beginPath(); ctx.roundRect(bx2-bw2/2,by2-fs2*0.8,bw2,fs2*1.6,3*z); ctx.fill();
      ctx.fillStyle='#22c55e'; ctx.textBaseline='middle';
      ctx.fillText(badge,bx2,by2);
    }
  }
  if(isSched&&cam.zoom>=0.85){
    ctx.font=`${9*z}px sans-serif`; ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillStyle='#6366f1'; ctx.fillText('🕐',hx,haloY-9*z);
  }
}

/* ── Background ─────────────────────────────────────────────────── */
function drawBackground(ctx,W,H){
  const g=ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#b0c8e0'); g.addColorStop(0.4,'#ccdce8'); g.addColorStop(1,'#ddd8d0');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
}

/* ── Main render ─────────────────────────────────────────────────── */
export function renderWorld(canvas,agents,deliverables,approvals,cam,t,vsOnly=false){
  if(!cam||!isFinite(cam.x)||!isFinite(cam.y)||!isFinite(cam.zoom)||cam.zoom<=0) return;

  const ctx=canvas.getContext('2d');
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const W=canvas.width/dpr,H=canvas.height/dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);
  drawBackground(ctx,W,H);

  // VS-only zones (Phase D.2A isolation)
  const VS_ZONES = new Set(['research','writing','image','qa','approval']);

  // PASS 1 — floors (dim non-VS zones when vsOnly)
  for(let gy=0;gy<GRID_H;gy++)
    for(let gx=0;gx<GRID_W;gx++){
      if(!GRID[gy]?.[gx]) continue;
      const zone = getZone(gx,gy);
      if(vsOnly && !VS_ZONES.has(zone)){
        ctx.globalAlpha = 0.18;
        drawFloor(ctx,gx,gy,cam);
        ctx.globalAlpha = 1;
      }else{
        drawFloor(ctx,gx,gy,cam);
      }
    }

  // PASS 2 — back walls (northernmost tile of each zone column only)
  const zoneMinGy={};
  for(let gy=0;gy<GRID_H;gy++)
    for(let gx=0;gx<GRID_W;gx++){
      const z=getZone(gx,gy);
      if(z==='corridor'||!GRID[gy]?.[gx]) continue;
      const key=`${z}_${gx}`;
      if(zoneMinGy[key]===undefined||gy<zoneMinGy[key]) zoneMinGy[key]=gy;
    }
  for(const [key,gy]of Object.entries(zoneMinGy)){
    const gx=parseInt(key.split('_').pop());
    const zone=key.slice(0,key.lastIndexOf('_'));
    if(zone!=='corridor'){
      if(vsOnly && !VS_ZONES.has(zone)){
        ctx.globalAlpha = 0.18;
        drawBackWall(ctx,gx,gy,cam,zone);
        ctx.globalAlpha = 1;
      }else{
        drawBackWall(ctx,gx,gy,cam,zone);
      }
    }
  }

  // PASS 3 — workflow arrows (hide in vsOnly mode for cleaner view)
  if(!vsOnly && cam.zoom>0.48) drawWorkflowArrows(ctx,cam,t);

  // PASS 4 — furniture (painter-sorted by gy, dim non-VS)
  const byRow={};
  for(const item of FMAP){const gy=item[1];(byRow[gy]||(byRow[gy]=[])).push(item);}
  for(const gy of Object.keys(byRow).map(Number).sort((a,b)=>a-b)){
    for(const [gx,gy2,type,params] of byRow[gy]){
      try{
        const zone = getZone(gx, gy2);
        if(vsOnly && !VS_ZONES.has(zone)){
          ctx.globalAlpha = 0.18;
          drawFurnitureItem(ctx,gx,gy2,type,params||{},cam);
          ctx.globalAlpha = 1;
        }else{
          drawFurnitureItem(ctx,gx,gy2,type,params||{},cam);
        }
      }catch(e){ /* never let one item break the pass */ }
    }
  }

  // PASS 5 — zone labels (show only VS zones when vsOnly)
  if(!vsOnly){
    drawZoneLabels(ctx,cam);
  }else{
    drawZoneLabels(ctx,cam,VS_ZONES);
  }

  // PASS 6 — approval card + deliverables (hide in vsOnly)
  if(!vsOnly){
    drawApprovalCard(ctx,approvals,cam,t);
    drawDeliverables(ctx,deliverables,cam);
  }

  // PASS 7 — agents (painter-sorted by iso depth)
  // In vsOnly mode: show ONLY VS_AGENT_IDS, hide everyone else
  const WORKER_HIDE_ZOOM=0.78;
  const sorted=[...agents]
    .filter(a=>a._gy!=null&&a._gx!=null)
    .filter(a=>!vsOnly || VS_AGENT_IDS.has(a.id))
    .sort((a,b)=>(a._gy+a._gx*0.01)-(b._gy+b._gx*0.01));

  for(const agent of sorted){
    if(!vsOnly && cam.zoom<WORKER_HIDE_ZOOM&&agent._isWorker&&
       (agent.status==='idle'||agent.status==='IDLE')&&!agent._walking) continue;
    const {sx:acx,sy:acy}=charScreenPos(agent._gx,agent._gy,cam);
    if(!isFinite(acx)||!isFinite(acy)) continue;
    if(acx<-90*cam.zoom||acx>W+90*cam.zoom) continue;
    if(acy<-150*cam.zoom||acy>H+60*cam.zoom) continue;
    try{
      const spriteDrawn = VS_AGENT_IDS.has(agent.id) && drawSpriteAgent(ctx,acx,acy,agent,cam,t,vsOnly);
      if (!spriteDrawn) drawAgent(ctx,acx,acy,agent,cam,t);
    }catch(e){
      ctx.fillStyle=agent.color||'#4f46e5'; ctx.globalAlpha=0.8;
      ctx.beginPath(); ctx.arc(acx,acy,10*cam.zoom,0,Math.PI*2); ctx.fill(); ctx.globalAlpha=1;
    }
  }
} // end renderWorld
