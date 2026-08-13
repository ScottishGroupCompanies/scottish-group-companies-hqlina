import { useMemo } from 'react';
import { Html } from '@react-three/drei';
import { useProductionAsset } from './AssetLoader.jsx';
import { cloneAssetScene, findAssetNode } from './assetUtils.js';

function applyPresentation(root,assetKey,zone){root.traverse(object=>{if(!object.isMesh||!object.material)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials){if(material.name?.includes('Emissive')){material.color?.set(zone.accent);material.emissive?.set(zone.accent);material.emissiveIntensity=assetKey==='commandCore'?1.45:.72;}const secondary=/CanopyRail|PerimeterTrim|Post_\d|GlassPanel/.test(object.name);if(secondary&&assetKey!=='commandCore'){material.transparent=true;material.opacity=object.name.includes('Glass')?.18:.44;material.depthWrite=false;}if(assetKey==='commandCore'&&/CommandHalo|TableInterface|InnerOperationalLight/.test(object.name))material.emissiveIntensity=1.8;material.needsUpdate=true;}});}

export default function ArchitectureAsset({assetKey,zone,onFocus,label=true,scale=1}){
  const {gltf}=useProductionAsset(assetKey);
  const scene=useMemo(()=>{const clone=cloneAssetScene(gltf.scene,{cloneMaterials:true});applyPresentation(clone,assetKey,zone);return clone;},[assetKey,gltf.scene,zone]);
  const focus=useMemo(()=>findAssetNode(scene,'ANCHOR_CAMERA_FOCUS')?.position.clone()||null,[scene]);
  return <group position={[zone.position.x,zone.position.y,zone.position.z]} rotation={[0,zone.assetRotation||0,0]} scale={scale} userData={{zoneId:zone.id,cameraFocus:focus}} onClick={event=>{event.stopPropagation();onFocus(zone.id);}}>
    <primitive object={scene}/>
    {assetKey==='commandCore'&&<><pointLight position={[0,3.0,0]} intensity={9.5} distance={8.5} decay={2} color="#b9a1c5"/><pointLight position={[0,1.1,-1.2]} intensity={5.5} distance={5} decay={2} color="#76a9c5"/></>}
    {label&&<Html center position={[focus?.x||0,(focus?.y||0)+1.35,focus?.z||0]} distanceFactor={15} zIndexRange={[3,0]}><button className="agent-world-plaque" type="button" onClick={()=>onFocus(zone.id)}>{zone.label}</button></Html>}
  </group>;
}
