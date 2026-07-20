/**
 * IsoRenderer.js — Phase 3.1: Clear zones, strong state cues, zone labels.
 *
 * Goals this pass:
 *  - Warm, readable zone floors with strong color differentiation
 *  - Permanent zone labels rendered on the canvas at zone center
 *  - Characters 30% larger, stronger working/approval/blocked glow
 *  - Denser furniture per zone
 *  - City-view background (not black void)
 *  - Approval card + deliverable pins from real data
 *
 * Engine (SimCanvas.jsx, pathfinding.js) untouched.
 */

import { TILE_W, TILE_H, worldToScreen, charScreenPos } from './isoMath.js';
import { GRID, GRID_H, GRID_W, getZone, ZONES, ZONE_CENTERS } from './floorPlan.js';

/* ────────────────────────────────── Palette ── */
const FLOOR = {
  director:     '#c8a870', research:  '#8aacca', writing:    '#9090cc',
  image:        '#7a4a90', dev:       '#6aaa7a', qa:         '#c0a060',
  approval:     '#d4a040', publishing:'#6aaa80', deliverables:'#b08840',
  collab:       '#8888bb', pfw:       '#a060b0', troubleshoot:'#c06060',
  server:       '#4a6a8a', corridor:  '#909090',
};
const FLOOR_SHADE = {   // slightly darker — left wall face
  director:     '#a88a50', research:  '#6a8caa', writing:    '#7070aa',
  image:        '#5a2a70', dev:       '#4a8a5a', qa:         '#a08040',
  approval:     '#b48020', publishing:'#4a8a60', deliverables:'#906820',
  collab:       '#6868a0', pfw:       '#804090', troubleshoot:'#a04040',
  server:       '#2a4a6a', corridor:  '#707070',
};
const WALL_COLOR = {
  director:'#f0e8d8', research:'#e8f0f8', writing:'#ece8f8', image:'#2a1840',
  dev:'#e8f4ec', qa:'#f8f0e0', approval:'#fff4e0', publishing:'#e8f8ee',
  deliverables:'#f4ece0', collab:'#eeeef8', pfw:'#f0e8f8',
  troubleshoot:'#f8e8e8', server:'#1a2a40', corridor:'#e8e8e8',
};
const ZONE_GLOW = {
  research:  'rgba(59,130,246,0.12)',  writing:   'rgba(99,102,241,0.14)',
  image:     'rgba(168,85,247,0.22)',  approval:  'rgba(245,158,11,0.28)',
  publishing:'rgba(16,185,129,0.18)', pfw:       'rgba(147,51,234,0.14)',
  troubleshoot:'rgba(239,68,68,0.18)',server:    'rgba(59,130,246,0.10)',
};
const STATUS_RING  = {
  working:'#22c55e', waiting_approval:'#f59e0b', blocked:'#ef4444',
  failed:'#dc2626',  idle:'#64748b',              scheduled:'#6366f1',
  WORKING:'#22c55e', NEEDS_APPROVAL:'#f59e0b',   BLOCKED:'#ef4444', FAILED:'#dc2626',
};
const STATUS_GLOW  = {
  working:'rgba(34,197,94,0.32)',  waiting_approval:'rgba(245,158,11,0.35)',
  blocked:'rgba(239,68,68,0.30)', failed:'rgba(220,38,38,0.30)',
  WORKING:'rgba(34,197,94,0.32)', NEEDS_APPROVAL:'rgba(245,158,11,0.35)',
};

/* ────────────────────────────── Geometry helpers ── */
function isoTop(ctx, sx, sy, tw, th, color, alpha=1) {
  if (!color) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx+tw/2, sy); ctx.lineTo(sx+tw, sy+th/2);
  ctx.lineTo(sx+tw/2, sy+th); ctx.lineTo(sx, sy+th/2);
  ctx.closePath(); ctx.fill();
  ctx.globalAlpha = 1;
}
function isoLeft(ctx, sx, sy, tw, th, h, color, alpha=1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx, sy+th/2); ctx.lineTo(sx+tw/2, sy+th);
  ctx.lineTo(sx+tw/2, sy+th+h); ctx.lineTo(sx, sy+th/2+h);
  ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
}
function isoRight(ctx, sx, sy, tw, th, h, color, alpha=1) {
  ctx.globalAlpha = alpha; ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(sx+tw, sy+th/2); ctx.lineTo(sx+tw/2, sy+th);
  ctx.lineTo(sx+tw/2, sy+th+h); ctx.lineTo(sx+tw, sy+th/2+h);
  ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
}
function dk(hex, amt) {
  if (!hex||hex[0]!=='#') return hex;
  const n=parseInt(hex.slice(1),16);
  const r=Math.max(0,Math.min(255,((n>>16)&255)+amt));
  const g=Math.max(0,Math.min(255,((n>>8)&255)+amt));
  const b=Math.max(0,Math.min(255,(n&255)+amt));
  return `#${r.toString(16).padStart(2,'0')}${g.toString(16).padStart(2,'0')}${b.toString(16).padStart(2,'0')}`;
}

/* ────────────────────────────── Background ── */
function drawBackground(ctx, W, H) {
  const g = ctx.createLinearGradient(0,0,0,H);
  g.addColorStop(0,'#c8daf0'); g.addColorStop(0.5,'#dce8f4'); g.addColorStop(1,'#e8e0d4');
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
}

/* ────────────────────────────── Floor tile ── */
function drawTile(ctx, gx, gy, cam) {
  const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  const z=getZone(gx,gy);
  const fc=FLOOR[z]||'#909090';

  isoTop(ctx,sx,sy,tw,th,fc);

  // Subtle glow overlay for active zones
  const glow=ZONE_GLOW[z];
  if (glow) isoTop(ctx,sx,sy,tw,th,glow);

  // Thin tile edge
  ctx.globalAlpha=0.06; ctx.strokeStyle='#000'; ctx.lineWidth=0.5;
  ctx.beginPath();
  ctx.moveTo(sx+tw/2,sy); ctx.lineTo(sx+tw,sy+th/2);
  ctx.lineTo(sx+tw/2,sy+th); ctx.lineTo(sx,sy+th/2);
  ctx.closePath(); ctx.stroke(); ctx.globalAlpha=1;
}

/* ────────────────────────────── Furniture ── */
function desk(ctx,sx,sy,tw,th,cam,color='#7c5a3a',w=0.72) {
  const z=cam.zoom, wh=12*z;
  const fw=tw*w, fh=th*w, ox=(tw-fw)/2, oy=th*0.12;
  isoTop(ctx,sx+ox,sy+oy,fw,fh,color);
  isoLeft(ctx,sx+ox,sy+oy,fw,fh,wh,dk(color,-30));
  isoRight(ctx,sx+ox,sy+oy,fw,fh,wh,dk(color,-50));
  // monitor
  const mx=sx+ox+fw*0.35, my=sy+oy-18*z, mw=fw*0.36, mh=16*z;
  ctx.fillStyle='#222830'; ctx.beginPath();
  ctx.roundRect(mx-mw/2,my-mh,mw,mh,2*z); ctx.fill();
  ctx.fillStyle='#0a1020'; ctx.beginPath();
  ctx.roundRect(mx-mw/2+1.5*z,my-mh+1.5*z,mw-3*z,mh-3*z,1.5*z); ctx.fill();
}
function chair(ctx,sx,sy,tw,th,cam) {
  const z=cam.zoom, cx=sx+tw*0.58, cy=sy+th*0.72, r=7*z;
  ctx.fillStyle='#3a3a3a';
  ctx.beginPath(); ctx.ellipse(cx,cy,r,r*0.5,0,0,Math.PI*2); ctx.fill();
  ctx.fillRect(cx-r*0.55,cy-r*1.3,r*1.1,r*0.9);
}
function plant(ctx,sx,sy,tw,th,cam,side='left') {
  const z=cam.zoom, px=sx+(side==='left'?tw*0.14:tw*0.86), py=sy+th*0.62;
  ctx.fillStyle='#c89060'; ctx.beginPath();
  ctx.roundRect(px-5*z,py,10*z,9*z,2*z); ctx.fill();
  ctx.fillStyle='#3a7a3a';
  for(let i=0;i<4;i++){
    const a=(i/4)*Math.PI*2-Math.PI/4;
    ctx.beginPath(); ctx.ellipse(px+Math.cos(a)*6*z,py-3*z+Math.sin(a)*3.5*z,5*z,3.5*z,a,0,Math.PI*2); ctx.fill();
  }
}
function pendant(ctx,sx,sy,tw,th,cam) {
  const z=cam.zoom, lx=sx+tw*0.5, ly=sy+th*0.18;
  ctx.fillStyle='#7a6030';
  ctx.beginPath(); ctx.moveTo(lx,ly); ctx.lineTo(lx-7*z,ly+9*z); ctx.lineTo(lx+7*z,ly+9*z); ctx.closePath(); ctx.fill();
  const g=ctx.createRadialGradient(lx,ly+9*z,0,lx,ly+9*z,24*z);
  g.addColorStop(0,'rgba(255,220,100,0.5)'); g.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle=g; ctx.beginPath(); ctx.ellipse(lx,ly+18*z,24*z,14*z,0,0,Math.PI*2); ctx.fill();
}
function serverRack(ctx,sx,sy,tw,th,cam) {
  const z=cam.zoom, rx=sx+tw*0.32, ry=sy+th*0.08, rw=tw*0.36, rh=44*z;
  ctx.fillStyle='#1a2030'; ctx.beginPath(); ctx.roundRect(rx,ry-rh,rw,rh,3*z); ctx.fill();
  for(let i=0;i<6;i++){
    ctx.fillStyle=i%2===0?'#00ff80':'#0080ff'; ctx.globalAlpha=0.65;
    ctx.fillRect(rx+3*z,ry-rh+5*z+i*7*z,rw-6*z,3*z);
  }
  ctx.globalAlpha=1;
}
function roundTable(ctx,sx,sy,tw,th,cam) {
  const z=cam.zoom, cx=sx+tw*0.5, cy=sy+th*0.55;
  ctx.fillStyle='rgba(160,210,255,0.4)'; ctx.strokeStyle='rgba(180,220,255,0.7)'; ctx.lineWidth=2*z;
  ctx.beginPath(); ctx.ellipse(cx,cy,tw*0.28,th*0.22,0,0,Math.PI*2); ctx.fill(); ctx.stroke();
}
function glassWall(ctx,sx,sy,tw,th,cam,side='left') {
  const z=cam.zoom, wh=38*z;
  const color='rgba(180,220,255,0.18)', stroke='rgba(180,220,255,0.5)';
  ctx.strokeStyle=stroke; ctx.lineWidth=1.5*z;
  if(side==='left'){
    ctx.fillStyle=color; ctx.beginPath();
    ctx.moveTo(sx,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx,sy+th/2-wh);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillStyle=color; ctx.beginPath();
    ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
    ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx+tw,sy+th/2-wh);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
}
function window_(ctx,sx,sy,tw,th,cam) {
  const z=cam.zoom, wh=40*z;
  ctx.fillStyle='rgba(120,180,240,0.45)';
  ctx.beginPath();
  ctx.moveTo(sx+tw,sy+th/2); ctx.lineTo(sx+tw/2,sy+th);
  ctx.lineTo(sx+tw/2,sy+th-wh); ctx.lineTo(sx+tw,sy+th/2-wh);
  ctx.closePath(); ctx.fill();
  // window frame grid
  ctx.strokeStyle='rgba(180,220,255,0.6)'; ctx.lineWidth=z;
  const mid=(sy+th/2+sy+th-wh)/2;
  ctx.beginPath(); ctx.moveTo(sx+tw*0.75,sy+th/2-wh*0.5); ctx.lineTo(sx+tw*0.62,sy+th-wh*0.5); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(sx+tw,sy+th/2-wh*0.5); ctx.lineTo(sx+tw/2,sy+th-wh*0.5); ctx.stroke();
}

/* ────────────────────────────── Furniture layout ── */
const FMAP = [
  // Director (0-1, 0-2)
  [0,1,'desk',{color:'#8B6914'}], [0,1,'chair',{}], [0,0,'pendant',{}], [0,2,'plant',{side:'right'}],
  [1,0,'desk',{color:'#8B6914'}], [1,0,'chair',{}],
  // Windows on outer edge
  [0,0,'window',{}], [0,1,'window',{}],
  // Research (2-4, 0-2)
  [2,0,'desk',{color:'#5a7090'}],[2,0,'chair',{}],[2,1,'desk',{color:'#5a7090'}],[2,1,'chair',{}],
  [3,0,'desk',{color:'#5a7090'}],[3,0,'chair',{}],[3,1,'desk',{color:'#5a7090'}],[3,1,'chair',{}],
  [2,0,'pendant',{}],[4,0,'plant',{}],
  // Writing (5-6, 0-2)
  [5,0,'desk',{color:'#6060a0'}],[5,0,'chair',{}],[5,1,'desk',{color:'#6060a0'}],[5,1,'chair',{}],
  [6,0,'desk',{color:'#6060a0'}],[6,0,'chair',{}],[5,0,'pendant',{}],[6,1,'plant',{}],
  // Image studio (7-8, 0-2) — dark desks + server-style render station
  [7,0,'desk',{color:'#3a1a60'}],[7,0,'chair',{}],[7,1,'desk',{color:'#3a1a60'}],[7,1,'chair',{}],
  [8,0,'server',{}],[7,0,'pendant',{}],
  // Dev / Automation (9-10)
  [9,0,'desk',{color:'#2a5040'}],[9,0,'chair',{}],[10,0,'desk',{color:'#2a5040'}],[10,0,'chair',{}],
  [9,1,'server',{}],[10,1,'server',{}],
  // QA Review (11-12)
  [11,0,'desk',{color:'#806030'}],[11,0,'chair',{}],[11,1,'desk',{color:'#806030'}],[11,1,'chair',{}],
  [12,0,'desk',{color:'#806030'}],[12,0,'chair',{}],[11,0,'pendant',{}],[12,1,'plant',{}],
  // Glass partitions between zones
  [4,0,'glass',{side:'left'}],[4,1,'glass',{side:'left'}],
  [8,0,'glass',{side:'left'}],[8,1,'glass',{side:'left'}],
  [10,0,'glass',{side:'left'}],[10,1,'glass',{side:'left'}],
  [12,2,'glass',{side:'left'}],
  // Collaboration area (0-7, 4)
  [3,4,'roundTable',{}],[1,4,'plant',{}],[6,4,'plant',{side:'right'}],
  // Approval room (10-13, 4-6) — glass walled amber
  [11,4,'roundTable',{}],[10,4,'chair',{}],[12,4,'chair',{}],
  [11,4,'pendant',{}],[13,4,'plant',{}],
  // Publishing (14, 0-6)
  [14,0,'desk',{color:'#206040'}],[14,0,'chair',{}],[14,1,'desk',{color:'#206040'}],[14,1,'chair',{}],
  [14,4,'desk',{color:'#206040'}],[14,4,'chair',{}],[14,0,'pendant',{}],
  // PFW Team (0-6, 5-6)
  [0,5,'desk',{color:'#602080'}],[0,5,'chair',{}],[1,5,'desk',{color:'#602080'}],[1,5,'chair',{}],
  [2,5,'desk',{color:'#602080'}],[2,5,'chair',{}],[3,5,'desk',{color:'#602080'}],[3,5,'chair',{}],
  [5,5,'desk',{color:'#602080'}],[5,5,'chair',{}],[0,5,'pendant',{}],[4,5,'plant',{}],
  // Server room (0-4, 8-9)
  [0,8,'server',{}],[1,8,'server',{}],[3,8,'server',{}],[4,8,'server',{}],
  [0,9,'server',{}],[3,9,'server',{}],
];

function drawFurnitureItem(ctx,gx,gy,type,params,cam){
  const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
  const {sx,sy}=worldToScreen(gx,gy,cam);
  switch(type){
    case 'desk':       desk(ctx,sx,sy,tw,th,cam,params.color);        break;
    case 'chair':      chair(ctx,sx,sy,tw,th,cam);                    break;
    case 'plant':      plant(ctx,sx,sy,tw,th,cam,params.side);        break;
    case 'pendant':    pendant(ctx,sx,sy,tw,th,cam);                  break;
    case 'server':     serverRack(ctx,sx,sy,tw,th,cam);               break;
    case 'roundTable': roundTable(ctx,sx,sy,tw,th,cam);               break;
    case 'glass':      glassWall(ctx,sx,sy,tw,th,cam,params.side);    break;
    case 'window':     window_(ctx,sx,sy,tw,th,cam);                  break;
  }
}

/* ────────────────────────────── Zone labels ── */
function drawZoneLabels(ctx, cam) {
  if (cam.zoom < 0.5) return;
  for (const [zone, center] of Object.entries(ZONE_CENTERS)) {
    const info = ZONES[zone];
    if (!info?.label) continue;
    const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
    const {sx,sy}=worldToScreen(center.gx, center.gy, cam);
    const lx=sx+tw/2, ly=sy+th*0.2;
    const fs=Math.max(8, 10*cam.zoom);

    ctx.font=`600 ${fs}px Inter,system-ui,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const tw2=ctx.measureText(info.label).width;

    // Pill background
    ctx.fillStyle='rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.roundRect(lx-tw2/2-5*cam.zoom, ly-fs*0.7, tw2+10*cam.zoom, fs*1.4, 3*cam.zoom);
    ctx.fill();

    ctx.fillStyle='rgba(255,255,255,0.88)';
    ctx.fillText(info.label, lx, ly);
  }
}

/* ────────────────────────────── Deliverables ── */
function drawDeliverables(ctx, items, cam) {
  (items||[]).slice(-4).forEach((d,i)=>{
    const gx=15, gy=2+i*0.4;
    const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
    const {sx,sy}=worldToScreen(gx,gy,cam);
    const cx=sx+tw*0.5, cy=sy-20*cam.zoom-i*18*cam.zoom;
    const w=68*cam.zoom, h=40*cam.zoom;
    ctx.fillStyle='rgba(255,252,230,0.93)'; ctx.strokeStyle='#c2a040'; ctx.lineWidth=1.5*cam.zoom;
    ctx.shadowColor='rgba(0,0,0,0.15)'; ctx.shadowBlur=4*cam.zoom;
    ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,4*cam.zoom); ctx.fill(); ctx.stroke();
    ctx.shadowBlur=0;
    ctx.fillStyle='#e04040'; ctx.beginPath(); ctx.arc(cx,cy-h,4*cam.zoom,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#4a2800'; ctx.font=`600 ${7.5*cam.zoom}px Inter,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText((d.title||d.filename||'Output').slice(0,12), cx, cy-h/2+2*cam.zoom);
  });
}

/* ────────────────────────────── Approval card ── */
function drawApprovalCard(ctx, approvals, cam) {
  if (!approvals?.length) return;
  const {sx,sy}=worldToScreen(12,5,cam);
  const tw=TILE_W*cam.zoom, th=TILE_H*cam.zoom;
  const cx=sx+tw*0.5, cy=sy-16*cam.zoom;
  const w=70*cam.zoom, h=44*cam.zoom;
  const pulse=0.75+0.25*Math.abs(Math.sin(Date.now()*0.003));
  ctx.fillStyle=`rgba(245,158,11,${0.15*pulse})`; // ambient glow
  ctx.beginPath(); ctx.ellipse(cx,cy-h/2,w*0.9,h*0.7,0,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='rgba(255,245,220,0.96)'; ctx.strokeStyle='#f59e0b'; ctx.lineWidth=2*cam.zoom;
  ctx.beginPath(); ctx.roundRect(cx-w/2,cy-h,w,h,5*cam.zoom); ctx.fill(); ctx.stroke();
  ctx.fillStyle='#92400e'; ctx.font=`700 ${9*cam.zoom}px Inter,sans-serif`;
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('⏳ NEEDS APPROVAL', cx, cy-h*0.65);
  ctx.fillStyle='#1c1800'; ctx.font=`${7.5*cam.zoom}px Inter,sans-serif`;
  const label=(approvals[0]?.article||approvals[0]?.title||'WF-2026-001').slice(0,16);
  ctx.fillText(label, cx, cy-h*0.3);
}

/* ────────────────────────────── Character ── */
const ROLE_SUIT = {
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

function drawAgent(ctx, cx, cy, agent, cam, t) {
  const z=cam.zoom;
  const raw=(agent.status||agent.current_status||'idle');
  const status=raw.toLowerCase().replace(' ','_');
  const halo=STATUS_RING[raw]||STATUS_RING[status]||'#64748b';
  const glow=STATUS_GLOW[raw]||STATUS_GLOW[status];
  const suit=ROLE_SUIT[agent.id]||'#2a3a5a';

  const isWorking =status==='working'||raw==='WORKING';
  const isApproval=status==='waiting_approval'||raw==='NEEDS_APPROVAL';
  const isBlocked =status==='blocked'||status==='failed'||raw==='BLOCKED'||raw==='FAILED';
  const isWalking =agent._walking;

  // Animation timing
  const pulse=Math.sin(t*2.8)*0.5+0.5;
  const bob  =(isWalking?Math.sin(t*7)*3.5:Math.sin(t*1.1)*1.2)*z;
  const lean =(isWorking?-3.5:0)*z;

  // Scale — 30% bigger than Phase 2
  const BW=26*z, BH=52*z, HR=13*z, LH=20*z;
  const bx=cx+lean, by=cy+bob;

  // 1. Aura glow
  if(glow){
    const ar=(isWorking||isApproval?44:32)*z*(isWorking||isApproval?1+pulse*0.1:1);
    const gr=ctx.createRadialGradient(bx,by,0,bx,by,ar);
    gr.addColorStop(0,glow); gr.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle=gr; ctx.beginPath(); ctx.ellipse(bx,by,ar,ar*0.55,0,0,Math.PI*2); ctx.fill();
  }

  // 2. Legs
  const ls=isWalking?Math.sin(t*7)*6*z:0;
  const lgColor=dk(suit,-20);
  ctx.fillStyle=lgColor;
  ctx.beginPath(); ctx.roundRect(bx-BW/2+2*z,by+BH/2,BW/2-2*z,LH-ls,3*z); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2,BW/2-2*z,LH+ls,3*z); ctx.fill();
  // shoes
  ctx.fillStyle='#1a1a1a';
  ctx.beginPath(); ctx.roundRect(bx-BW/2+1*z,by+BH/2+LH-ls-4*z,BW/2-0*z,5*z,2*z); ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx+2*z,by+BH/2+LH+ls-4*z,BW/2-0*z,5*z,2*z); ctx.fill();

  // 3. Body — jacket
  ctx.fillStyle=suit;
  ctx.beginPath(); ctx.roundRect(bx-BW/2,by-BH/4,BW,BH*0.75,6*z); ctx.fill();
  // shirt strip
  ctx.fillStyle='#eaeaee';
  ctx.beginPath(); ctx.roundRect(bx-3.5*z,by-BH/4+4*z,7*z,BH*0.44,2*z); ctx.fill();
  // tie
  ctx.fillStyle='#7a1020';
  ctx.beginPath(); ctx.moveTo(bx-2*z,by-BH/4+5*z); ctx.lineTo(bx+2*z,by-BH/4+5*z);
  ctx.lineTo(bx+2.5*z,by-BH/4+BH*0.36); ctx.lineTo(bx-2.5*z,by-BH/4+BH*0.36);
  ctx.closePath(); ctx.fill();
  // lapels
  ctx.fillStyle=dk(suit,15);
  ctx.beginPath(); ctx.moveTo(bx-BW/2,by-BH/4); ctx.lineTo(bx-3.5*z,by-BH/4+11*z);
  ctx.lineTo(bx-3.5*z,by-BH/4); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(bx+BW/2,by-BH/4); ctx.lineTo(bx+3.5*z,by-BH/4+11*z);
  ctx.lineTo(bx+3.5*z,by-BH/4); ctx.closePath(); ctx.fill();

  // 4. Arms
  ctx.strokeStyle='#c8965a'; ctx.lineWidth=7*z; ctx.lineCap='round';
  if(isWorking){
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-10*z,by+16*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+10*z,by+16*z); ctx.stroke();
  } else if(isApproval){
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by); ctx.lineTo(bx-BW/2-11*z,by-7*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by); ctx.lineTo(bx+BW/2+11*z,by-7*z); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.moveTo(bx-BW/2,by+2*z); ctx.lineTo(bx-BW/2-5*z,by+13*z); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx+BW/2,by+2*z); ctx.lineTo(bx+BW/2+5*z,by+13*z); ctx.stroke();
  }

  // 5. Head
  const hx=bx, hy=by-BH/4-HR-1*z;
  ctx.fillStyle='#2a1a0a'; ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*0.95,0.05); ctx.fill();
  ctx.fillStyle='#d4a070'; ctx.beginPath(); ctx.arc(hx,hy,HR,0,Math.PI*2); ctx.fill();
  ctx.fillStyle='#2a1a0a'; ctx.beginPath(); ctx.arc(hx,hy,HR,-Math.PI*1.05,-Math.PI*0.0); ctx.fill();
  // eyes
  ctx.fillStyle='#1a1a2a';
  ctx.beginPath(); ctx.arc(hx-4*z,hy-0.5*z,1.8*z,0,Math.PI*2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx+4*z,hy-0.5*z,1.8*z,0,Math.PI*2); ctx.fill();
  // expression
  ctx.strokeStyle='#7a4a28'; ctx.lineWidth=1.5*z;
  if(isWorking){ ctx.beginPath(); ctx.moveTo(hx-3.5*z,hy+5*z); ctx.lineTo(hx+3.5*z,hy+5*z); ctx.stroke(); }
  else { ctx.beginPath(); ctx.arc(hx,hy+3*z,3.5*z,0.15,Math.PI-0.15); ctx.stroke(); }

  // 6. Identity halo — floating ellipse ring
  const haloY=hy-HR-7*z, haloRx=HR*1.55, haloAlpha=isWorking||isApproval?0.9+pulse*0.1:0.5+pulse*0.08;
  ctx.strokeStyle=halo; ctx.lineWidth=3.5*z;
  ctx.globalAlpha=haloAlpha;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRx*0.30,0,0,Math.PI*2); ctx.stroke();
  // outer glow pass
  ctx.lineWidth=9*z; ctx.globalAlpha=(isWorking||isApproval?0.25:0.07)*pulse;
  ctx.beginPath(); ctx.ellipse(hx,haloY,haloRx,haloRx*0.30,0,0,Math.PI*2); ctx.stroke();
  ctx.globalAlpha=1;

  // 7. Status icon above halo
  if(isBlocked){
    ctx.fillStyle='#ef4444'; ctx.font=`bold ${13*z}px Inter,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('⚠',hx,haloY-11*z);
  }
  if(isApproval){
    ctx.fillStyle='#f59e0b'; ctx.font=`bold ${11*z}px Inter,sans-serif`;
    ctx.textAlign='center'; ctx.textBaseline='middle';
    ctx.fillText('⏳',hx,haloY-11*z);
  }
  if(isWorking){
    // small animated pulse dot
    ctx.fillStyle=`rgba(34,197,94,${0.6+pulse*0.4})`;
    ctx.beginPath(); ctx.arc(hx+haloRx+3*z,haloY,3.5*z,0,Math.PI*2); ctx.fill();
  }
}

/* ────────────────────────────── Main render ── */
export function renderWorld(canvas, agents, deliverables, approvals, cam, t) {
  const ctx=canvas.getContext('2d');
  const dpr=Math.min(window.devicePixelRatio||1,2);
  const W=canvas.width/dpr, H=canvas.height/dpr;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,W,H);

  drawBackground(ctx,W,H);

  // PASS 1 — floors (back-to-front: lower gy first for iso painter)
  for(let gy=0;gy<GRID_H;gy++)
    for(let gx=0;gx<GRID_W;gx++){
      if(!GRID[gy]?.[gx]) continue;
      drawTile(ctx,gx,gy,cam);
    }

  // PASS 2 — furniture (sorted by gy for overlap correctness)
  const byRow={};
  for(const [gx,gy,...rest] of FMAP){ (byRow[gy]||(byRow[gy]=[])).push([gx,gy,...rest]); }
  for(const gy of Object.keys(byRow).map(Number).sort((a,b)=>a-b))
    for(const [gx,gy2,type,params] of byRow[gy]) drawFurnitureItem(ctx,gx,gy2,type,params||{},cam);

  // PASS 3 — zone labels (always visible)
  drawZoneLabels(ctx,cam);

  // PASS 4 — approval card
  drawApprovalCard(ctx,approvals,cam);

  // PASS 5 — deliverables pins
  drawDeliverables(ctx,deliverables,cam);

  // PASS 6 — agents (painter order)
  const sorted=[...agents].filter(a=>a._gy!=null)
    .sort((a,b)=>(a._gy+a._gx*0.01)-(b._gy+b._gx*0.01));

  for(const agent of sorted){
    // Global view: hide idle workers (only show primary agents + active workers)
    if(cam.zoom<0.65&&agent._isWorker&&
       (agent.status==='idle'||agent.status==='IDLE')&&!agent._walking) continue;
    const {sx:acx,sy:acy}=charScreenPos(agent._gx,agent._gy,cam);
    if(acx<-80*cam.zoom||acx>W+80*cam.zoom) continue;
    if(acy<-140*cam.zoom||acy>H+60*cam.zoom) continue;
    drawAgent(ctx,acx,acy,agent,cam,t);
  }
}
