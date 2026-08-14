import { useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import { applyRobotVisualState, cloneAssetScene } from './assetUtils.js';
import { getAgentWorldAsset } from './assetManifest.js';

export default function RobotAsset({state,dimmed=false}){
  const asset=getAgentWorldAsset('robotV2');const gltf=useGLTF(asset.url);
  const scene=useMemo(()=>{const clone=cloneAssetScene(gltf.scene,{cloneMaterials:true});applyRobotVisualState(clone,state);if(dimmed)clone.traverse(object=>{if(!object.isMesh||!object.material)return;const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials){material.transparent=true;material.opacity=.24;}});return clone;},[dimmed,gltf.scene,state]);
  return <primitive object={scene}/>;
}
