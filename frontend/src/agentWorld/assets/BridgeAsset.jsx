import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { getAgentWorldAsset } from './assetManifest.js';
import { cloneAssetScene } from './assetUtils.js';
import { getBridgeEndpoints } from '../scene/worldLayout.js';

function bridgeKey(bridge){if(bridge.id==='review-recovery'||bridge.id==='command-review')return 'bridgeCurved';if(bridge.id==='delivery-recovery')return 'bridgeJunction';return 'bridgeStraight';}

export default function BridgeAsset({bridge}){
  const endpoints=getBridgeEndpoints(bridge);const key=bridgeKey(bridge);const asset=getAgentWorldAsset(key);const gltf=useGLTF(asset.url);
  const scene=useMemo(()=>cloneAssetScene(gltf.scene,{cloneMaterials:bridge.compatibility}),[bridge.compatibility,gltf.scene]);
  if(!endpoints)return null;const {from:a,to:b}=endpoints;const dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz),angle=Math.atan2(dz,dx);const authoredLength=asset.dimensions.width;
  if(bridge.compatibility)scene.traverse(object=>{if(!object.isMesh||!object.material)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials){material.transparent=true;material.opacity=.68;}});
  return <group position={[(a.x+b.x)/2,Math.min(a.y,b.y)-.18,(a.z+b.z)/2]} rotation={[0,-angle,0]} scale={[length/authoredLength,1,Math.max(.7,bridge.width/1.1)]} userData={{bridgeId:bridge.id,logicalPathIndependent:true}}><primitive object={scene}/></group>;
}
