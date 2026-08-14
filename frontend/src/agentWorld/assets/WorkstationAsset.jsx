import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import { cloneAssetScene, findAssetNode, resolveWorkstationAsset } from './assetUtils.js';
import { WORLD_LAYOUT } from '../scene/worldLayout.js';

const SCREEN_ACCENTS=Object.freeze({research_station:'#75b9b2',writing_station:'#c9b8c1',creative_station:'#d39ab7',automation_station:'#82a9c8',publishing_station:'#9a91c6',approval_station:'#cb91aa',recovery_station:'#d07b86',command_station:'#a98dc3'});

function ScreenVitality({type,active}){const scan=useRef();const accent=SCREEN_ACCENTS[type]||'#8aa6b3';useFrame(({clock})=>{if(scan.current)scan.current.position.x=-.2+((clock.elapsedTime*.16)% .4);});const opacity=active?.88:.2;return <group position={[0,1.02,-.365]}>
  <mesh><planeGeometry args={[.43,.23]}/><meshBasicMaterial color="#07131d" transparent opacity={active?.82:.5}/></mesh>
  <mesh position={[-.12,.065,.003]}><planeGeometry args={[.13,.025]}/><meshBasicMaterial color={accent} transparent opacity={opacity}/></mesh>
  <mesh position={[.065,.065,.003]}><planeGeometry args={[.18,.025]}/><meshBasicMaterial color={accent} transparent opacity={opacity*.62}/></mesh>
  {[-.015,-.07].map((y,index)=><mesh key={y} position={[-.025,y,.003]}><planeGeometry args={[index?.31:.36,.018]}/><meshBasicMaterial color={accent} transparent opacity={opacity*(index?.48:.7)}/></mesh>)}
  {active&&<mesh ref={scan} position={[-.2,-.102,.004]}><planeGeometry args={[.035,.012]}/><meshBasicMaterial color="#e5dce2" transparent opacity={.8}/></mesh>}
  {type==='command_station'&&<mesh position={[.145,-.02,.004]}><ringGeometry args={[.035,.052,24]}/><meshBasicMaterial color={accent} transparent opacity={opacity}/></mesh>}
  {active&&<pointLight position={[0,.02,.28]} intensity={.75} distance={1.4} decay={2} color={accent}/>}
  </group>;}

export default function WorkstationAsset({station,occupiedBy,onAnchor}){
  const asset=resolveWorkstationAsset(station.type);if(!asset)throw new Error(`No production asset mapped for workstation type: ${station.type}`);
  const gltf=useGLTF(asset.url);const zone=WORLD_LAYOUT[station.zoneId];
  const scene=useMemo(()=>cloneAssetScene(gltf.scene,{cloneMaterials:true}),[gltf.scene]);
  const position=useMemo(()=>new THREE.Vector3(station.position.x,(zone?.position.y||0)+.12,station.position.z),[station.position.x,station.position.z,zone?.position.y]);
  useEffect(()=>{const screens=['SCREEN_01','SCREEN_02','SCREEN_03'].map(name=>findAssetNode(scene,name)).filter(Boolean);for(const screen of screens){const materials=Array.isArray(screen.material)?screen.material:[screen.material];for(const material of materials){material.emissive?.set(occupiedBy?'#557d8d':'#111d26');material.emissiveIntensity=occupiedBy?.58:.06;material.needsUpdate=true;}}const anchor=findAssetNode(scene,'ANCHOR_AGENT_INTERACT');if(anchor&&onAnchor){const rotated=anchor.position.clone().applyAxisAngle(new THREE.Vector3(0,1,0),station.rotation);const forward=new THREE.Vector3(0,0,.3).applyAxisAngle(new THREE.Vector3(0,1,0),station.rotation);onAnchor(station.id,{x:position.x+rotated.x+forward.x,y:Math.max(position.y+.08,position.y+rotated.y),z:position.z+rotated.z+forward.z,stationX:position.x,stationZ:position.z,facing:station.rotation+Math.PI});}},[occupiedBy,onAnchor,position,scene,station.id,station.rotation]);
  return <group position={position} rotation={[0,station.rotation,0]} userData={{workstationId:station.id,workstationType:station.type,zoneId:station.zoneId,occupiedBy}}><primitive object={scene}/><ScreenVitality type={station.type} active={Boolean(occupiedBy)}/></group>;
}
