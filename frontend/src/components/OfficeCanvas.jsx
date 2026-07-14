/**
 * V2 Office Canvas — panning + zooming pixel-art office
 * All ten agents positioned based on live task state
 */
import React, { useRef, useState, useEffect, useCallback } from 'react';
import { Floor, Windows, WallNorth, DirectorOffice, SSGStudio,
         RightColumn, CollabHub, BottomRow, Ambience } from './OfficeScene.jsx';
import { AgentAvatar } from './AgentAvatar.jsx';

const VW = 1200, VH = 640;

// Base desk positions (center of agent sprite) — logical px within SVG
const DESKS = {
  'sgc-director':              { x: 590, y: 130 },
  'ssg-brand-lead':            { x: 80,  y: 155 },
  'ssg-church-restoration':    { x: 80,  y: 265 },
  'ssg-classes':               { x: 80,  y: 340 },
  'swt-brand-lead':            { x: 860, y: 110 },
  'shi-brand-lead':            { x: 860, y: 270 },
  'picture-framing-brand-lead':{ x: 1100,y: 290 },
  'web-builder':               { x: 110, y: 520 },
  'content-seo':               { x: 400, y: 520 },
  'qa-controller':             { x: 660, y: 520 },
};

const STATUS_POSITIONS = {
  IDLE:           (pid) => DESKS[pid] || { x:600, y:400 },
  INBOX:          (pid) => DESKS[pid] || { x:600, y:400 },
  WORKING:        (pid) => DESKS[pid] || { x:600, y:400 },
  PLANNING:       (_)   => ({ x: 280, y: 280 }),
  COLLABORATING:  (_)   => ({ x: 500, y: 320 }),
  QA_REVIEW:      (pid) => pid==='qa-controller' ? DESKS['qa-controller'] : { x: 680, y: 320 },
  KAREL_APPROVAL: (_)   => ({ x: 715, y: 275 }),
  READY:          (_)   => ({ x: 960, y: 500 }),
  COMPLETED:      (_)   => ({ x: 960, y: 500 }),
  BLOCKED:        (_)   => ({ x: 1110, y: 510 }),
  FAILED:         (_)   => ({ x: 1110, y: 510 }),
  ARCHIVED:       (pid) => DESKS[pid] || { x:600, y:400 },
};

const STATUS_ANIM = {
  IDLE:'anim-idle', INBOX:'', WORKING:'anim-work', PLANNING:'anim-walk',
  COLLABORATING:'anim-collab', QA_REVIEW:'anim-work', KAREL_APPROVAL:'anim-idle',
  READY:'', COMPLETED:'anim-celebrate', ARCHIVED:'', BLOCKED:'anim-warn', FAILED:'anim-warn',
};

const STATUS_COLOR = {
  IDLE:'#3d4a5c',INBOX:'#4a5870',WORKING:'#22c55e',PLANNING:'#818cf8',
  COLLABORATING:'#2dd4bf',QA_REVIEW:'#f59e0b',KAREL_APPROVAL:'#fb923c',
  READY:'#4ade80',COMPLETED:'#16a34a',ARCHIVED:'#374151',BLOCKED:'#f87171',FAILED:'#ef4444',
};

function Tooltip({ agent, svgX, svgY, scale, panX, panY, containerRef }){
  if (!agent) return null;
  const scolor = STATUS_COLOR[agent.current_status] || '#4a5870';
  const screenX = svgX * scale + panX;
  const screenY = svgY * scale + panY;
  const cw = containerRef.current?.offsetWidth || 800;
  const left = Math.min(screenX + 20, cw - 230);

  return (
    <div className="tooltip" style={{ left, top: Math.max(8, screenY - 20) }}>
      <div className="tt-name">{agent.display_name}</div>
      <div className="tt-role">{agent.role}</div>
      <div className="tt-status" style={{ color: scolor }}>{agent.current_status}</div>
      {agent.current_task_title && (
        <div className="tt-task">↳ {agent.current_task_title.slice(0, 60)}{agent.current_task_title.length>60?'…':''}</div>
      )}
    </div>
  );
}

export function OfficeCanvas({ agents=[], selectedAgent, onSelectAgent, filterStatus }){
  const containerRef = useRef(null);
  const [scale, setScale]   = useState(1);
  const [panX,  setPanX]    = useState(0);
  const [panY,  setPanY]    = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({x:0,y:0,px:0,py:0});
  const [hovered, setHovered]  = useState(null);
  const [hoverPos, setHoverPos] = useState({x:0,y:0});

  // Fit office to container on mount
  useEffect(()=>{
    const el = containerRef.current;
    if(!el) return;
    const fit = ()=>{
      const {width:cw, height:ch} = el.getBoundingClientRect();
      const s = Math.min(cw/VW, ch/VH) * 0.97;
      setScale(s);
      setPanX(Math.max(0,(cw - VW*s)/2));
      setPanY(Math.max(0,(ch - VH*s)/2));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return ()=>ro.disconnect();
  },[]);

  const zoom = useCallback((delta)=>{
    setScale(s=>Math.max(0.4, Math.min(2.2, s+delta)));
  },[]);

  const fitScreen = useCallback(()=>{
    const el = containerRef.current;
    if(!el) return;
    const {width:cw,height:ch} = el.getBoundingClientRect();
    const s = Math.min(cw/VW, ch/VH)*0.97;
    setScale(s);
    setPanX(Math.max(0,(cw-VW*s)/2));
    setPanY(Math.max(0,(ch-VH*s)/2));
  },[]);

  const onMouseDown = e=>{
    if(e.button!==0) return;
    setDragging(true);
    setDragStart({x:e.clientX,y:e.clientY,px:panX,py:panY});
  };
  const onMouseMove = e=>{
    if(!dragging) return;
    setPanX(dragStart.px + e.clientX - dragStart.x);
    setPanY(dragStart.py + e.clientY - dragStart.y);
  };
  const onMouseUp = ()=>setDragging(false);

  const onWheel = e=>{
    e.preventDefault();
    zoom(e.deltaY < 0 ? 0.08 : -0.08);
  };

  const displayed = filterStatus
    ? agents.filter(a=>a.current_status===filterStatus)
    : agents;

  return (
    <div
      ref={containerRef}
      className="office-wrap"
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
      onMouseLeave={onMouseUp}
      onWheel={onWheel}
    >
      {/* The pannable / zoomable viewport */}
      <div className="office-vp" style={{
        transform:`translate(${panX}px,${panY}px) scale(${scale})`,
        width:VW, height:VH,
      }}>
        {/* SVG Office background */}
        <svg width={VW} height={VH} viewBox={`0 0 ${VW} ${VH}`}
          style={{position:'absolute',top:0,left:0,imageRendering:'pixelated'}}>
          <Floor/>
          <Windows/>
          <WallNorth/>
          <Ambience/>
          <DirectorOffice/>
          <SSGStudio/>
          <RightColumn/>
          <CollabHub/>
          <BottomRow/>
        </svg>

        {/* Agent layer — absolutely positioned over SVG */}
        {displayed.map(agent=>{
          const status = agent.current_status || 'IDLE';
          const posFn  = STATUS_POSITIONS[status] || STATUS_POSITIONS.IDLE;
          const pos    = posFn(agent.profile_id);
          const anim   = STATUS_ANIM[status] || '';
          const isSelected = selectedAgent?.profile_id === agent.profile_id;
          const sc = STATUS_COLOR[status] || '#4a5870';
          const avatarW = 48, avatarH = 72; // 8px wide × 12px tall at 6× scale

          return (
            <div
              key={agent.profile_id}
              style={{
                position:'absolute',
                left: pos.x - avatarW/2,
                top:  pos.y - avatarH/2,
                cursor:'pointer',
                display:'flex',flexDirection:'column',alignItems:'center',gap:1,
                transition:'left .9s cubic-bezier(.4,0,.2,1), top .9s cubic-bezier(.4,0,.2,1)',
                zIndex: isSelected ? 30 : 10,
              }}
              onClick={e=>{ e.stopPropagation(); onSelectAgent(agent); }}
              onMouseEnter={()=>{ setHovered(agent); setHoverPos({x:pos.x,y:pos.y}); }}
              onMouseLeave={()=>setHovered(null)}
            >
              {/* Status glow ring */}
              <div style={{
                position:'absolute',
                inset:-3,
                borderRadius:4,
                boxShadow: isSelected ? `0 0 0 2px ${agent.color}, 0 0 12px ${agent.color}88` : 'none',
                pointerEvents:'none',
              }}/>

              {/* Status dot */}
              <div style={{
                position:'absolute',top:-5,right:-2,
                width:8,height:8,borderRadius:'50%',
                background:sc,
                boxShadow:`0 0 4px ${sc}`,
                animation: ['WORKING','BLOCKED','FAILED','KAREL_APPROVAL'].includes(status)
                  ? 'pulse 1.5s ease-in-out infinite' : 'none',
              }}/>

              {/* Warning badge */}
              {(status==='BLOCKED'||status==='FAILED') && (
                <div style={{
                  position:'absolute',top:-10,left:'50%',transform:'translateX(-50%)',
                  fontSize:10,zIndex:40,
                }}>⚠️</div>
              )}

              {/* Bell for approval */}
              {(status==='KAREL_APPROVAL'||agent.waiting_for_approval) && (
                <div style={{
                  position:'absolute',top:-10,left:'50%',transform:'translateX(-50%)',
                  fontSize:10,zIndex:40,
                  animation:'pulse 1s ease-in-out infinite',
                }}>🔔</div>
              )}

              {/* Avatar */}
              <AgentAvatar
                profileId={agent.profile_id}
                color={agent.color}
                size={48}
                animClass={anim}
              />

              {/* Name chip — only when selected or hovered */}
              {isSelected && (
                <div style={{
                  fontSize:'0.55rem',fontWeight:700,
                  background:agent.color+'22',
                  border:`1px solid ${agent.color}88`,
                  color:agent.color,
                  padding:'1px 5px',borderRadius:4,
                  whiteSpace:'nowrap',maxWidth:80,
                  overflow:'hidden',textOverflow:'ellipsis',
                  letterSpacing:'.04em',marginTop:2,
                }}>
                  {agent.display_name.split(' ').slice(0,2).join(' ')}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Tooltip */}
      {hovered && (
        <Tooltip
          agent={hovered}
          svgX={hoverPos.x} svgY={hoverPos.y}
          scale={scale} panX={panX} panY={panY}
          containerRef={containerRef}
        />
      )}

      {/* Zoom controls */}
      <div className="zoom-bar">
        <button className="zoom-btn" onClick={()=>zoom(0.12)} title="Zoom in">+</button>
        <button className="zoom-btn" onClick={()=>zoom(-0.12)} title="Zoom out">−</button>
        <button className="zoom-btn" onClick={fitScreen} title="Fit to screen">⊡</button>
      </div>

      {/* Scale indicator */}
      <div style={{
        position:'absolute',bottom:48,right:8,
        fontSize:'.6rem',color:'rgba(100,120,160,0.4)',
        fontVariantNumeric:'tabular-nums',
      }}>
        {Math.round(scale*100)}%
      </div>
    </div>
  );
}
