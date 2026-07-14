/**
 * V2 Pixel-Art Office — full top-down isometric-style office
 * Pure SVG + CSS, no external assets.
 * Viewbox: 1200 × 800 logical px
 */
import React from 'react';

/* ── Color palette ──────────────────────────────────────────── */
const C = {
  // Floor
  floorA:'#151c28',floorB:'#121820',floorRug:'#1c2438',
  floorWood:'#1e1508',floorWoodLt:'#251a09',
  // Walls
  wall:'#0d1016',wallLt:'#141b28',wallGlass:'rgba(40,100,160,0.15)',
  // Furniture
  desk:'#2a1e0e',deskTop:'#3a2a12',deskLt:'#4a3618',
  chair:'#1a1f2e',chairCush:'#222a3e',
  monitor:'#0a0e14',monitorGlow:'#1a4a2a',monitorBlue:'#0a1a3a',
  shelf:'#2e2010',shelfLt:'#3e2c18',
  plant1:'#1a3a0a',plant2:'#22480e',plantPot:'#3a2010',
  rug1:'#1a0e00',rug2:'#200e00',rugAccent:'#3a1800',
  // Dividers / walls
  partGlass:'rgba(60,140,220,0.12)',partFrame:'#1e2840',
  // Accents
  gold:'#B8824A',goldLt:'#d4a060',green:'#2E6B30',greenLt:'#3d8e40',
  pink:'#BE185D',purple:'#7B4F9E',blue:'#0369A1',orange:'#B45309',
  red:'#DC2626',teal:'#047857',navy:'#1D4ED8',amber:'#D97706',
  // Misc
  glass:'rgba(60,120,200,0.2)',whiteboard:'#1e2838',art:'#1e1408',
};

/* ── Reusable SVG primitives ────────────────────────────────── */
function Rect({x,y,w,h,fill,stroke,sw=0,rx=0,op=1}){
  return <rect x={x} y={y} width={w} height={h} fill={fill}
    stroke={stroke} strokeWidth={sw} rx={rx} opacity={op}/>;
}
function Poly({pts,fill,stroke,sw=0,op=1}){
  return <polygon points={pts.map(([a,b])=>`${a},${b}`).join(' ')}
    fill={fill} stroke={stroke} strokeWidth={sw} opacity={op}/>;
}

/* ── Floor tiles ────────────────────────────────────────────── */
function Floor(){
  const rects=[];
  // Main office floor — dark grey tile 40×40
  for(let r=0;r<20;r++) for(let c=0;c<30;c++){
    const x=c*40, y=r*40;
    const shade = (r+c)%2===0 ? C.floorA : C.floorB;
    rects.push(<Rect key={`f${r}-${c}`} x={x} y={y} w={40} h={40} fill={shade}/>);
  }
  return <g>{rects}</g>;
}

/* ── Architectural elements ─────────────────────────────────── */
function Windows(){
  // North wall windows — morning light shafts
  const wins = [[80,0,100,8],[260,0,100,8],[580,0,100,8],[760,0,100,8],[1000,0,80,8]];
  return <g>
    {wins.map(([x,y,w,h],i)=>(
      <g key={i}>
        <Rect x={x} y={y} w={w} h={h} fill={C.wallGlass} rx={2}/>
        <Rect x={x} y={y} w={w} h={h} fill="rgba(180,220,255,0.06)" rx={2}/>
        {/* Light shaft */}
        <Poly pts={[[x,8],[x+w,8],[x+w+30,120],[x-30,120]]}
          fill="rgba(180,220,255,0.025)" op={0.6}/>
      </g>
    ))}
  </g>;
}

function WallNorth(){
  return <g>
    <Rect x={0} y={0} w={1200} h={8} fill={C.wall}/>
    <Rect x={0} y={0} w={1200} h={2} fill="#0a0e14"/>
  </g>;
}

/* ── Director's glass office (top-center) ──────────────────── */
function DirectorOffice(){
  return <g>
    {/* Glass walls */}
    <Rect x={440} y={10} w={320} h={200} fill={C.partGlass} rx={4}/>
    <Rect x={440} y={10} w={320} h={4} fill={C.partFrame}/>
    <Rect x={440} y={10} w={4} h={200} fill={C.partFrame}/>
    <Rect x={756} y={10} w={4} h={200} fill={C.partFrame}/>
    <Rect x={440} y={206} w={320} h={4} fill={C.partFrame}/>
    {/* Door gap */}
    <Rect x={580} y={206} w={40} h={4} fill={C.floorA}/>
    {/* Label */}
    <text x={600} y={28} textAnchor="middle" fontSize={9} fill={C.gold} opacity={.6}
      fontWeight="700" letterSpacing="2">DIRECTOR</text>
    {/* Floor rug */}
    <Rect x={460} y={20} w={280} h={180} fill={C.rug1} rx={4} op={0.4}/>
    <Rect x={470} y={30} w={260} h={160} fill={C.rugAccent} rx={3} op={0.3}/>
    {/* Director's desk — large L-shape */}
    <Rect x={480} y={50} w={240} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={480} y={50} w={240} h={8} fill={C.deskLt} rx={2}/>
    <Rect x={480} y={50} w={8} h={60} fill={C.deskLt}/>
    <Rect x={480} y={80} w={80} h={90} fill={C.deskTop} rx={2}/>
    {/* Monitor pair */}
    <Rect x={540} y={60} w={50} h={35} fill={C.monitor} rx={3}/>
    <Rect x={540} y={60} w={50} h={3} fill={C.monitorBlue} rx={1} op={.7}/>
    <Rect x={600} y={60} w={50} h={35} fill={C.monitor} rx={3}/>
    <Rect x={600} y={60} w={50} h={3} fill={C.monitorBlue} rx={1} op={.7}/>
    {/* Chair */}
    <Rect x={576} y={118} w={48} h={44} fill={C.chairCush} rx={4}/>
    <Rect x={580} y={122} w={40} h={36} fill={C.chair} rx={3}/>
    {/* Bookshelf on left wall */}
    <Rect x={444} y={30} w={30} h={170} fill={C.shelf} rx={2}/>
    {[40,65,90,115,140,165].map((y,i)=>
      <Rect key={i} x={446} y={y} w={26} h={18} fill={[C.purple,C.gold,C.green,C.blue,C.red,C.teal][i%6]} rx={1} op={.6}/>
    )}
    {/* Plant in corner */}
    <Rect x={722} y={170} w={20} h={20} fill={C.plantPot} rx={3}/>
    <Poly pts={[[732,130],[742,170],[722,170]]} fill={C.plant2} op={.9}/>
    <Poly pts={[[732,145],[748,168],[716,168]]} fill={C.plant1} op={.8}/>
  </g>;
}

/* ── SSG Design Studio (left) ───────────────────────────────── */
function SSGStudio(){
  return <g>
    <Rect x={0} y={10} w={420} h={220} fill="rgba(123,79,158,0.04)"/>
    <text x={10} y={26} fontSize={8} fill={C.purple} opacity={.5} fontWeight="700" letterSpacing="2">SSG DESIGN STUDIO</text>
    {/* Stained glass sample board on wall */}
    <Rect x={8} y={12} w={80} h={60} fill="#1a1020" rx={2}/>
    {[[10,14,18,18,'#a855f7'],[30,14,18,18,'#3b82f6'],[50,14,18,18,'#10b981'],[70,14,18,18,'#f59e0b'],
      [10,34,38,18,'#e11d48'],[50,34,38,18,'#6366f1'],[10,54,78,14,'rgba(180,140,240,0.3)']].map(([x,y,w,h,c],i)=>
      <Rect key={i} x={x} y={y} w={w} h={h} fill={c} rx={1} op={.65}/>
    )}
    <text x={48} y={80} textAnchor="middle" fontSize={7} fill={C.purple} op={.4}>SAMPLES</text>
    {/* SSG Brand Lead desk */}
    <Rect x={10} y={90} w={160} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={10} y={90} w={160} h={7} fill={C.deskLt} rx={2}/>
    <Rect x={20} y={98} w={55} h={40} fill={C.monitor} rx={2}/>
    <Rect x={20} y={98} w={55} h={3} fill={C.purple} rx={1} op={.8}/>
    {/* Drawing tablet */}
    <Rect x={85} y={102} w={70} h={30} fill="#1a1030" rx={3}/>
    <Rect x={90} y={106} w={60} h={22} fill="#12091e" rx={2}/>
    <Rect x={88} y={135} w={74} h={4} fill={C.purple} rx={2} op={.5}/>
    {/* Chair */}
    <Rect x={50} y={154} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={54} y={158} w={36} h={32} fill={C.chair} rx={3}/>
    {/* Church Restoration desk — below */}
    <text x={10} y={226} fontSize={8} fill={C.amber} opacity={.5} fontWeight="700" letterSpacing="2">CHURCH RESTORATION</text>
    <Rect x={10} y={230} w={180} h={60} fill="#1e1608" rx={4}/>
    <Rect x={10} y={230} w={180} h={7} fill="#2a1e08" rx={2}/>
    <Rect x={15} y={238} w={50} h={36} fill={C.monitor} rx={2}/>
    <Rect x={15} y={238} w={50} h={3} fill={C.amber} rx={1} op={.8}/>
    {/* Archive shelves */}
    <Rect x={200} y={220} w={50} h={180} fill={C.shelf} rx={2}/>
    {[228,260,292,324,356,388].map((y,i)=>
      <Rect key={i} x={202} y={y} w={46} h={24} fill={[C.amber,'#5a3a10','#3a2010',C.amber,'#4a2a08','#3a1e08'][i]} rx={1} op={.5}/>
    )}
    <text x={224} y={225} textAnchor="middle" fontSize={7} fill={C.amber} opacity={.4}>ARCHIVE</text>
    {/* SSG Classes workshop */}
    <text x={10} y={306} fontSize={8} fill={C.amber} opacity={.5} fontWeight="700" letterSpacing="2">SSG CLASSES</text>
    <Rect x={10} y={310} w={180} h={70} fill="#1a1200" rx={4}/>
    <Rect x={10} y={310} w={180} h={7} fill="#221800" rx={2}/>
    {/* Craft tables */}
    <Rect x={15} y={320} w={80} h={50} fill="#2a1e00" rx={3}/>
    <Rect x={15} y={320} w={80} h={6} fill="#3a2800" rx={2}/>
    {/* Tools */}
    <Rect x={20} y={330} w={30} h={20} fill="#0a0a10" rx={2}/>
    <Rect x={55} y={328} w={15} h={4} fill={C.amber} rx={1} op={.7}/>
    <Rect x={55} y={335} w={15} h={4} fill={C.amber} rx={1} op={.7}/>
    <Rect x={55} y={342} w={15} h={4} fill={C.amber} rx={1} op={.7}/>
    {/* Plant */}
    <Rect x={380} y={370} w={18} h={18} fill={C.plantPot} rx={3}/>
    <Poly pts={[[389,340],[399,370],[379,370]]} fill={C.plant2} op={.9}/>
    <Poly pts={[[389,350],[403,368],[375,368]]} fill={C.plant1} op={.8}/>
  </g>;
}

/* ── SWT/SHI/PFW right column ───────────────────────────────── */
function RightColumn(){
  return <g>
    {/* SWT Technical Station */}
    <Rect x={760} y={10} w={440} h={210} fill="rgba(3,105,161,0.04)"/>
    <text x={772} y={26} fontSize={8} fill={C.blue} opacity={.5} fontWeight="700" letterSpacing="2">WINDOW FILM STATION</text>
    {/* Sample display wall */}
    <Rect x={1140} y={12} w={56} h={120} fill="#0a1418" rx={2}/>
    {[[1142,14,24,24,'rgba(120,180,220,0.5)'],[1168,14,24,24,'rgba(80,140,200,0.6)'],
      [1142,40,24,24,'rgba(60,120,180,0.7)'],[1168,40,24,24,'rgba(40,100,160,0.8)'],
      [1142,66,24,24,'rgba(20,80,140,0.9)'],[1168,66,24,24,'rgba(10,60,120,0.95)'],
      [1142,92,52,36,'rgba(100,160,220,0.15)']].map(([x,y,w,h,c],i)=>
      <Rect key={i} x={x} y={y} w={w} h={h} fill={c} rx={1}/>
    )}
    <text x={1168} y={135} textAnchor="middle" fontSize={7} fill={C.blue} opacity={.4}>FILM SAMPLES</text>
    {/* SWT desk */}
    <Rect x={770} y={50} w={200} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={770} y={50} w={200} h={7} fill={C.deskLt} rx={2}/>
    <Rect x={776} y={58} w={55} h={40} fill={C.monitor} rx={2}/>
    <Rect x={776} y={58} w={55} h={3} fill={C.blue} rx={1} op={.8}/>
    <Rect x={838} y={58} w={55} h={40} fill={C.monitor} rx={2}/>
    <Rect x={838} y={58} w={55} h={3} fill={C.blue} rx={1} op={.8}/>
    {/* SWT Chair */}
    <Rect x={830} y={115} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={834} y={119} w={36} h={32} fill={C.chair} rx={3}/>

    {/* SHI Station */}
    <text x={772} y={230} fontSize={8} fill={C.orange} opacity={.5} fontWeight="700" letterSpacing="2">HOME IMPROVEMENTS</text>
    <Rect x={770} y={235} w={220} h={60} fill="#1a0e00" rx={4}/>
    <Rect x={770} y={235} w={220} h={7} fill="#221200" rx={2}/>
    {/* Material samples */}
    <Rect x={924} y={235} w={60} h={58} fill="#1e1000" rx={2}/>
    {[[926,237,12,12,'#8B5E3C'],[940,237,12,12,'#6b4820'],[954,237,12,12,'#a07040'],
      [926,251,12,12,'#7a5030'],[940,251,12,12,'#5a3818'],[954,251,12,12,'#8a6030'],
      [926,265,26,26,'rgba(139,94,60,0.3)'],[954,265,26,26,'rgba(107,72,32,0.3)']].map(([x,y,w,h,c],i)=>
      <Rect key={i} x={x} y={y} w={w} h={h} fill={c} rx={1}/>
    )}
    <text x={954} y={298} textAnchor="middle" fontSize={7} fill={C.orange} opacity={.4}>SAMPLES</text>
    <Rect x={776} y={242} w={55} h={40} fill={C.monitor} rx={2}/>
    <Rect x={776} y={242} w={55} h={3} fill={C.orange} rx={1} op={.8}/>
    {/* SHI Chair */}
    <Rect x={800} y={299} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={804} y={303} w={36} h={32} fill={C.chair} rx={3}/>

    {/* PFW Design Desk */}
    <text x={972} y={230} fontSize={8} fill={C.pink} opacity={.5} fontWeight="700" letterSpacing="2">FRAMING WORKSHOP</text>
    <Rect x={970} y={235} w={220} h={140} fill="#1a0818" rx={4}/>
    <Rect x={970} y={235} w={220} h={7} fill="#220a1e" rx={2}/>
    {/* Framing workbench */}
    <Rect x={975} y={245} w={200} h={40} fill="#250e1e" rx={3}/>
    <Rect x={975} y={245} w={200} h={5} fill="#320f28" rx={2}/>
    {/* Frame samples on wall */}
    <Rect x={975} y={286} w={90} h={80} fill="#1a0810" rx={2}/>
    {[[978,289,40,36,C.gold],[1020,289,40,36,'#8B5E3C'],[978,327,40,36,C.pink],[1020,327,40,36,'#6b4820']].map(([x,y,w,h,c],i)=>
      <g key={i}>
        <Rect x={x} y={y} w={w} h={h} fill={c} rx={1} op={.5}/>
        <Rect x={x+4} y={y+4} w={w-8} h={h-8} fill="#0a0408" rx={1}/>
      </g>
    )}
    <text x={1020} y={375} textAnchor="middle" fontSize={7} fill={C.pink} opacity={.4}>FRAME SAMPLES</text>
    <Rect x={1075} y={286} w={55} h={40} fill={C.monitor} rx={2}/>
    <Rect x={1075} y={286} w={55} h={3} fill={C.pink} rx={1} op={.8}/>
    {/* PFW Chair */}
    <Rect x={1086} y={330} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={1090} y={334} w={36} h={32} fill={C.chair} rx={3}/>
  </g>;
}

/* ── Central collaboration hub ──────────────────────────────── */
function CollabHub(){
  return <g>
    {/* Zone highlight */}
    <Rect x={260} y={235} w={480} h={180} fill="rgba(184,130,74,0.03)" rx={6}/>
    <text x={500} y={252} textAnchor="middle" fontSize={8} fill={C.gold} opacity={.4} fontWeight="700" letterSpacing="2">COLLABORATION HUB</text>
    {/* Collaboration table — large rounded rect */}
    <Rect x={330} y={265} w={340} h={110} fill="#1e1408" rx={12}/>
    <Rect x={330} y={265} w={340} h={8} fill="#2a1c0a" rx={6}/>
    <Rect x={332} y={267} w={336} h={104} fill="#180f04" rx={10}/>
    {/* Table surface detail */}
    <Rect x={340} y={290} w={320} h={60} fill="rgba(184,130,74,0.06)" rx={6}/>
    {/* Chairs around table */}
    {[[340,268,44,30],[400,268,44,30],[460,268,44,30],[520,268,44,30],[580,268,44,30],
      [340,380,44,28],[400,380,44,28],[460,380,44,28],[520,380,44,28],[580,380,44,28]].map(([x,y,w,h],i)=>
      <g key={i}>
        <Rect x={x} y={y} w={w} h={h} fill={C.chairCush} rx={4} op={.7}/>
        <Rect x={x+2} y={y+2} w={w-4} h={h-4} fill={C.chair} rx={3} op={.7}/>
      </g>
    )}
    {/* Approval waiting area — marked strip */}
    <Rect x={680} y={235} w={70} h={120} fill="rgba(251,146,60,0.04)" rx={4}/>
    <Rect x={680} y={235} w={70} h={3} fill="rgba(251,146,60,0.3)"/>
    <text x={715} y={250} textAnchor="middle" fontSize={7} fill="#fb923c" opacity={.5} fontWeight="700" letterSpacing="1">APPROVAL</text>
    <text x={715} y={259} textAnchor="middle" fontSize={7} fill="#fb923c" opacity={.5} fontWeight="700" letterSpacing="1">WAITING</text>
    {/* Chairs in waiting */}
    {[[686,265],[716,265],[686,295],[716,295]].map(([x,y],i)=>
      <g key={i}>
        <Rect x={x} y={y} w={22} h={22} fill={C.chairCush} rx={3} op={.6}/>
        <Rect x={x+2} y={y+2} w={18} h={18} fill={C.chair} rx={2} op={.6}/>
      </g>
    )}
    {/* Planning whiteboard */}
    <Rect x={260} y={240} w={60} h={80} fill={C.whiteboard} rx={3}/>
    <Rect x={262} y={242} w={56} h={76} fill="#1a2432" rx={2}/>
    {/* Board content */}
    <Rect x={266} y={246} w={48} h={4} fill="rgba(255,255,255,0.15)" rx={1}/>
    <Rect x={266} y={254} w={36} h={3} fill="rgba(100,180,255,0.3)" rx={1}/>
    <Rect x={266} y={261} w={42} h={3} fill="rgba(100,180,255,0.25)" rx={1}/>
    <Rect x={266} y={268} w={30} h={3} fill="rgba(100,220,120,0.3)" rx={1}/>
    <Rect x={266} y={275} w={40} h={3} fill="rgba(100,220,120,0.25)" rx={1}/>
    <text x={290} y={325} textAnchor="middle" fontSize={7} fill="rgba(200,220,255,0.3)">PLANNING</text>
  </g>;
}

/* ── Bottom row: Dev, SEO, QA, Delivery ─────────────────────── */
function BottomRow(){
  return <g>
    {/* Web Dev Station */}
    <Rect x={10} y={440} w={280} h={140} fill="rgba(29,78,216,0.04)"/>
    <text x={20} y={456} fontSize={8} fill={C.navy} opacity={.5} fontWeight="700" letterSpacing="2">WEB DEVELOPMENT</text>
    {/* Dev desk — long */}
    <Rect x={10} y={460} w={260} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={10} y={460} w={260} h={7} fill={C.deskLt} rx={2}/>
    {/* Triple monitors */}
    <Rect x={18} y={468} w={55} h={38} fill={C.monitor} rx={2}/>
    <Rect x={18} y={468} w={55} h={3} fill={C.navy} rx={1} op={.8}/>
    <Rect x={80} y={468} w={55} h={38} fill={C.monitor} rx={2}/>
    <Rect x={80} y={468} w={55} h={3} fill={C.navy} rx={1} op={.8}/>
    {/* Code on screen */}
    {[4,9,14,19,24].map((dy,i)=>
      <Rect key={i} x={84} y={476+dy} w={[30,20,40,15,35][i]} h={3}
        fill={[C.green,C.blue,'rgba(255,200,50,.7)','rgba(200,50,50,.7)',C.teal][i%5]} rx={1} op={.6}/>
    )}
    <Rect x={142} y={468} w={120} h={38} fill={C.monitor} rx={2}/>
    <Rect x={142} y={468} w={120} h={3} fill="#22c55e" rx={1} op={.8}/>
    {/* Dev chair */}
    <Rect x={100} y={524} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={104} y={528} w={36} h={32} fill={C.chair} rx={3}/>

    {/* SEO Research Station */}
    <Rect x={310} y={440} w={280} h={140} fill="rgba(4,120,87,0.04)"/>
    <text x={320} y={456} fontSize={8} fill={C.teal} opacity={.5} fontWeight="700" letterSpacing="2">SEO & RESEARCH</text>
    <Rect x={310} y={460} w={260} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={310} y={460} w={260} h={7} fill={C.deskLt} rx={2}/>
    <Rect x={318} y={468} w={60} h={38} fill={C.monitor} rx={2}/>
    <Rect x={318} y={468} w={60} h={3} fill={C.teal} rx={1} op={.8}/>
    {/* Research notes wall */}
    <Rect x={550} y={442} w={34} h={130} fill={C.whiteboard} rx={2}/>
    {[448,468,488,508,528,548].map((y,i)=>
      <Rect key={i} x={553} y={y} w={28} h={12} fill="rgba(100,200,150,0.2)" rx={1}/>
    )}
    <Rect x={318} y={468} w={60} h={38} fill={C.monitor} rx={2}/>
    {/* Graphs on screen */}
    {[0,6,12,18,24].map((dy,i)=>
      <Rect key={i} x={322} y={476+dy} w={[50,35,45,25,40][i]} h={4}
        fill={[C.teal,'rgba(34,197,94,.6)',C.teal,'rgba(34,197,94,.4)',C.teal][i]} rx={1} op={.5}/>
    )}
    <Rect x={388} y={468} w={172} h={38} fill={C.monitor} rx={2}/>
    <Rect x={388} y={468} w={172} h={3} fill={C.teal} rx={1} op={.8}/>
    <Rect x={400} y={524} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={404} y={528} w={36} h={32} fill={C.chair} rx={3}/>

    {/* QA Station */}
    <Rect x={600} y={440} w={260} h={140} fill="rgba(220,38,38,0.04)"/>
    <text x={610} y={456} fontSize={8} fill={C.red} opacity={.5} fontWeight="700" letterSpacing="2">QA REVIEW</text>
    <Rect x={600} y={460} w={240} h={60} fill={C.deskTop} rx={4}/>
    <Rect x={600} y={460} w={240} h={7} fill={C.deskLt} rx={2}/>
    <Rect x={608} y={468} w={55} h={38} fill={C.monitor} rx={2}/>
    <Rect x={608} y={468} w={55} h={3} fill={C.red} rx={1} op={.8}/>
    <Rect x={670} y={468} w={55} h={38} fill={C.monitor} rx={2}/>
    <Rect x={670} y={468} w={55} h={3} fill={C.red} rx={1} op={.8}/>
    {/* Checklist */}
    {[0,8,16,24].map((dy,i)=>
      <g key={i}>
        <Rect x={612} y={474+dy} w={6} h={6} fill="rgba(220,38,38,0.3)" rx={1}/>
        <Rect x={621} y={476+dy} w={36} h={3} fill="rgba(200,200,200,0.2)" rx={1}/>
      </g>
    )}
    <Rect x={694} y={468} w={136} h={38} fill={C.monitor} rx={2}/>
    <Rect x={620} y={524} w={44} h={40} fill={C.chairCush} rx={4}/>
    <Rect x={624} y={528} w={36} h={32} fill={C.chair} rx={3}/>

    {/* Delivery Wall */}
    <Rect x={870} y={440} w={200} h={160} fill="rgba(34,197,94,0.04)"/>
    <text x={880} y={456} fontSize={8} fill={C.greenLt} opacity={.5} fontWeight="700" letterSpacing="2">DELIVERY WALL</text>
    {/* Shelves with deliverables */}
    <Rect x={878} y={462} w={184} h={130} fill="#0a1410" rx={3}/>
    {[466,496,526,556,580].map((y,i)=>(
      <g key={i}>
        <Rect x={880} y={y} w={180} h={24} fill="#0f1e14" rx={2}/>
        <Rect x={882} y={y+2} w={26} h={20} fill={[C.teal,C.blue,C.gold,C.green,C.teal][i]} rx={1} op={.4}/>
        <Rect x={912} y={y+7} w={80} h={4} fill="rgba(255,255,255,0.1)" rx={1}/>
        <Rect x={912} y={y+14} w={50} h={3} fill="rgba(255,255,255,0.06)" rx={1}/>
        {i < 3 && <circle cx={1048} cy={y+12} r={4} fill={C.green} opacity={.7}/>}
      </g>
    ))}

    {/* Troubleshooting Corner */}
    <Rect x={1080} y={440} w={120} h={140} fill="rgba(245,158,11,0.04)"/>
    <text x={1090} y={456} fontSize={7} fill="#f59e0b" opacity={.5} fontWeight="700" letterSpacing="1">TROUBLESHOOT</text>
    <Rect x={1086} y={462} w={104} h={60} fill="#1a1200" rx={4}/>
    <Rect x={1086} y={462} w={104} h={6} fill="#221800" rx={2}/>
    <Rect x={1090} y={470} w={46} h={34} fill={C.monitor} rx={2}/>
    <Rect x={1090} y={470} w={46} h={3} fill="#f59e0b" rx={1} op={.8}/>
    {/* Error/warning indicators */}
    {[1,2,3].map(i=>
      <circle key={i} cx={1148+i*8} cy={482} r={4}
        fill={['#ef4444','#f59e0b','#3b82f6'][i-1]} opacity={.7}/>
    )}
    <Rect x={1094} y={534} w={36} h={36} fill={C.chairCush} rx={3}/>
    <Rect x={1097} y={537} w={30} h={30} fill={C.chair} rx={2}/>

    {/* Ambient plants along right wall */}
    <Rect x={1170} y={450} w={22} h={22} fill={C.plantPot} rx={3}/>
    <Poly pts={[[1181,418],[1193,450],[1169,450]]} fill={C.plant2} op={.9}/>
    <Poly pts={[[1181,430],[1196,448],[1166,448]]} fill={C.plant1} op={.8}/>

    <Rect x={1170} y={540} w={22} h={22} fill={C.plantPot} rx={3}/>
    <Poly pts={[[1181,510],[1191,540],[1171,540]]} fill={C.plant2} op={.9}/>
  </g>;
}

/* ── Ambient details ────────────────────────────────────────── */
function Ambience(){
  return <g>
    {/* Blinking equipment lights */}
    {[[160,90],[530,65],[850,58],[1100,290],[640,480],[330,475]].map(([x,y],i)=>
      <circle key={i} cx={x} cy={y} r={2}
        fill={['#22c55e','#3b82f6','#22c55e','#f59e0b','#ef4444','#22c55e'][i]}
        opacity={.8}
        style={{animation:`blink ${1.2+i*0.3}s step-end infinite`}}/>
    )}
    {/* Wall art / framed pieces */}
    <Rect x={1080} y={16} w={50} h={60} fill={C.art} rx={2}/>
    <Rect x={1084} y={20} w={42} h={52} fill="#0a0610" rx={1}/>
    {/* Stained glass art */}
    {[[1086,22,12,14,'#a855f7'],[1100,22,12,14,'#3b82f6'],[1086,38,24,14,'#10b981'],[1112,22,10,30,'#f59e0b']].map(([x,y,w,h,c],i)=>
      <Rect key={i} x={x} y={y} w={w} h={h} fill={c} rx={0} op={.5}/>
    )}
    {/* Coffee station */}
    <Rect x={756} y={212} w={50} h={30} fill="#1a100a" rx={3}/>
    <Rect x={760} y={215} w={18} h={24} fill="#100a06" rx={2}/>
    <Rect x={781} y={218} w={10} h={8} fill="#1e1008" rx={2}/>
    <Rect x={793} y={218} w={10} h={8} fill="#1e1008" rx={2}/>
    <text x={781} y={248} textAnchor="middle" fontSize={7} fill="#8B5E3C" opacity={.4}>COFFEE</text>
    {/* Floor rugs */}
    <Rect x={20} y={85} w={180} h={140} fill={C.rug1} rx={6} op={.2}/>
    <Rect x={770} y={45} w={200} h={130} fill="rgba(3,105,161,0.1)" rx={6}/>
    <Rect x={15} y={455} w={260} h={120} fill="rgba(29,78,216,0.08)" rx={6}/>
    <Rect x={600} y={455} w={240} h={120} fill="rgba(220,38,38,0.08)" rx={6}/>
    {/* Center table rug */}
    <Rect x={315} y={252} w={370} h={160} fill="rgba(184,130,74,0.08)" rx={10}/>
  </g>;
}

export { C, Floor, Windows, WallNorth, DirectorOffice, SSGStudio, RightColumn, CollabHub, BottomRow, Ambience };
