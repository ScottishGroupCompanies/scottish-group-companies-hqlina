import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Html } from '@react-three/drei';
import * as THREE from 'three';
import { buildAgentRoute } from './spatialWorld.js';
import HeroCamera from './scene/HeroCamera.jsx';
import { HERO_CAMERA } from './scene/worldLayout.js';
import { AssetErrorBoundary, AssetLoadingState, preloadAgentWorldAssets } from './assets/AssetLoader.jsx';
import ProductionCampus from './assets/ProductionCampus.jsx';
import RobotAsset from './assets/RobotAsset.jsx';
import { getRobotRootPosition } from './assets/assetUtils.js';
import { resolveWorkstationForAgent } from './workstationRegistry.js';

preloadAgentWorldAssets();

function ProductionRobot({agent,selected,dimmed,reducedMotion,docking,onSelect}){
  const group=useRef();
  const route=useMemo(()=>{const logical=buildAgentRoute(agent,{reducedMotion});if(logical.unresolved)return logical;const points=logical.points.map(point=>getRobotRootPosition(point));if(docking&&points.length)points[points.length-1]=Object.freeze({x:docking.x,y:docking.y,z:docking.z});return {...logical,points:Object.freeze(points)};},[agent,docking,reducedMotion]);
  const progress=useRef({index:1,arrived:route.points.length<2});
  useEffect(()=>{progress.current={index:1,arrived:route.points.length<2};const start=route.points[0];if(start&&group.current)group.current.position.set(start.x,start.y,start.z);},[route]);
  useFrame(({clock},delta)=>{if(!group.current)return;if(progress.current.arrived){if(docking)group.current.rotation.y=THREE.MathUtils.lerp(group.current.rotation.y,docking.facing??Math.atan2(docking.stationX-group.current.position.x,docking.stationZ-group.current.position.z),Math.min(1,delta*5));const working=['working','presenting','delivering'].includes(agent.state);group.current.rotation.x=working?-.035:0;group.current.position.y=(route.points.at(-1)?.y||0)+(working&&!reducedMotion?Math.sin(clock.elapsedTime*1.7+(agent.id.length%5))*.012:0);return;}const point=route.points[progress.current.index];const target=new THREE.Vector3(point.x,point.y,point.z);const distance=group.current.position.distanceTo(target);group.current.rotation.y=Math.atan2(target.x-group.current.position.x,target.z-group.current.position.z);group.current.position.lerp(target,Math.min(1,delta*1.3));if(distance<.08){progress.current.index+=1;progress.current.arrived=progress.current.index>=route.points.length;}});
  if(route.unresolved||!route.points.length)return null;
  return <group ref={group} onClick={event=>{event.stopPropagation();onSelect(agent.id);}} scale={selected?1.06:agent.state==='idle'?.97:1} userData={{agentId:agent.id,productionRobot:true}}><RobotAsset state={agent.state} dimmed={dimmed}/>{selected&&<Html center position={[0,1.7,0]} distanceFactor={10}><div className="agent-world-nameplate"><strong>{agent.displayName}</strong><span>{agent.state.replaceAll('_',' ')}</span></div></Html>}</group>;
}

function Scene({model,agents,selectedAgentId,focusZoneId,attentionOnly,showCompatibility,reducedMotion,architectureReview,onSelectAgent,onFocusZone}){
  const attentionIds=useMemo(()=>new Set(model.attentionAgents.map(agent=>agent.id)),[model.attentionAgents]);
  const selectedAgent=model.agents.find(agent=>agent.id===selectedAgentId)||null;const selectedZoneId=selectedAgent?.zoneId||null;
  const[workstationAnchors,setWorkstationAnchors]=useState(()=>new Map());
  const registerAnchor=useCallback((id,value)=>setWorkstationAnchors(previous=>{const current=previous.get(id);if(current&&current.x===value.x&&current.y===value.y&&current.z===value.z)return previous;const next=new Map(previous);next.set(id,Object.freeze(value));return next;}),[]);
  const dockingFor=useCallback(agent=>{const station=resolveWorkstationForAgent(agent);return station?workstationAnchors.get(station.id)||null:null;},[workstationAnchors]);
  const selectedTarget=selectedAgent?dockingFor(selectedAgent):null;
  return <><color attach="background" args={['#081523']}/><fog attach="fog" args={['#081523',26,44]}/><ambientLight intensity={1.25}/><hemisphereLight intensity={1.08} color="#f0edef" groundColor="#142536"/><directionalLight position={[-6,12,10]} intensity={2.45} color="#f9eef2" castShadow shadow-mapSize={[1536,1536]}/><pointLight position={[-5,6,-4]} intensity={12} color="#b48ba0" distance={17}/><pointLight position={[6,6,-4]} intensity={11} color="#789bb1" distance={17}/><pointLight position={[1,5,5]} intensity={9} color="#a98099" distance={14}/>
    <ProductionCampus agents={agents} showCompatibility={showCompatibility} onFocusZone={onFocusZone} onWorkstationAnchor={registerAnchor}/>
    {!architectureReview&&agents.map(agent=><ProductionRobot key={agent.id} agent={agent} selected={selectedAgentId===agent.id} dimmed={attentionOnly&&!attentionIds.has(agent.id)} reducedMotion={reducedMotion} docking={dockingFor(agent)} onSelect={onSelectAgent}/>)}
    <ContactShadows position={[0,-.3,0]} opacity={.4} scale={28} blur={3.4} far={14} color="#030810"/><HeroCamera focusZoneId={focusZoneId} selectedZoneId={selectedZoneId} selectedTarget={selectedTarget} attentionOnly={attentionOnly} reducedMotion={reducedMotion}/></>;
}

export default function AgentWorldScene(props){const[reducedMotion,setReducedMotion]=useState(false);const architectureReview=typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('worldReview')==='architecture';useEffect(()=>{const media=window.matchMedia('(prefers-reduced-motion: reduce)');const update=()=>setReducedMotion(media.matches);update();media.addEventListener?.('change',update);return()=>media.removeEventListener?.('change',update);},[]);return <div className="agent-world-scene" data-testid="agent-world-scene"><Canvas shadows dpr={[1,1.5]} camera={{position:[HERO_CAMERA.position.x,HERO_CAMERA.position.y,HERO_CAMERA.position.z],fov:HERO_CAMERA.fov,near:.1,far:70}} gl={{antialias:true,alpha:false,toneMapping:THREE.ACESFilmicToneMapping}}><AssetErrorBoundary><Suspense fallback={<AssetLoadingState/>}><Scene {...props} reducedMotion={reducedMotion} architectureReview={architectureReview}/></Suspense></AssetErrorBoundary></Canvas><div className="agent-world-scene__hint">Drag to explore · Scroll to zoom</div>{!architectureReview&&<div className="agent-world-a11y-agents" aria-label="Agents in spatial view">{props.agents.map(agent=><button key={agent.id} type="button" onClick={()=>props.onSelectAgent(agent.id)}>Inspect {agent.displayName}</button>)}</div>}</div>;}
