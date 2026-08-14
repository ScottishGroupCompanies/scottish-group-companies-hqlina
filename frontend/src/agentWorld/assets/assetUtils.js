import { AGENT_WORLD_ASSETS, getAgentWorldAsset } from './assetManifest.js';

export const WORKSTATION_ASSET_BY_TYPE=Object.freeze({
  research_station:'workstationResearch',writing_station:'workstationWriting',creative_station:'workstationCreative',
  automation_station:'workstationAutomation',publishing_station:'workstationPublishing',approval_station:'workstationApproval',
  recovery_station:'workstationRecovery',command_station:'workstationCommand',
});

export const ZONE_ASSET_BY_ID=Object.freeze({
  'shared-operations':'commandCore',ssg:'companyStudio',swt:'companyStudio',shi:'companyStudio',
  'approval-room':'reviewGallery','delivery-qa':'deliveryBay',troubleshooting:'recoveryLab',
  'pfw-compatibility-lab':'compatibilityLab',
});

export const ROBOT_VISUAL_STATES=Object.freeze({
  working:Object.freeze({color:'#79c6ad',intensity:1.35}),idle:Object.freeze({color:'#91a8b2',intensity:.55}),
  scheduled:Object.freeze({color:'#789fc9',intensity:.85}),waiting_approval:Object.freeze({color:'#c88ea8',intensity:1}),
  waiting:Object.freeze({color:'#c88ea8',intensity:1}),blocked:Object.freeze({color:'#d9827d',intensity:1.15}),
  failed:Object.freeze({color:'#d95f6d',intensity:1.25}),presenting:Object.freeze({color:'#9b91ca',intensity:1}),
  delivering:Object.freeze({color:'#8fa6c9',intensity:1}),unknown:Object.freeze({color:'#758895',intensity:.45}),
  offline:Object.freeze({color:'#758895',intensity:.35}),
});

export function resolveWorkstationAsset(type){const key=WORKSTATION_ASSET_BY_TYPE[type]||null;return key?getAgentWorldAsset(key):null;}
export function resolveZoneAsset(zoneId){const key=ZONE_ASSET_BY_ID[zoneId]||null;return key?getAgentWorldAsset(key):null;}
export function getRobotVisualState(state){return ROBOT_VISUAL_STATES[state]||ROBOT_VISUAL_STATES.unknown;}

export function findAssetNode(root,name){if(!root||!name)return null;return root.getObjectByName?.(name)||null;}
export function requireAssetNode(root,name){const node=findAssetNode(root,name);if(!node)throw new Error(`Agent World asset is missing required node: ${name}`);return node;}
export function readLocalAnchor(root,name){const node=findAssetNode(root,name);if(!node)return Object.freeze({ok:false,name,position:null,error:`Missing anchor ${name}`});return Object.freeze({ok:true,name,position:Object.freeze({x:node.position.x,y:node.position.y,z:node.position.z}),error:null});}

export function getFloorCorrectedPosition(position,{groundOffset=0}={}){return Object.freeze({x:Number(position?.x)||0,y:(Number(position?.y)||0)-groundOffset,z:Number(position?.z)||0});}
export function getRobotRootPosition(point){return getFloorCorrectedPosition(point,{groundOffset:.66});}

export function listRuntimeAssetUrls(){return Object.freeze([...new Set(Object.values(AGENT_WORLD_ASSETS).map(asset=>asset.url))]);}

export function cloneAssetScene(scene,{cloneMaterials=false}={}){
  const clone=scene.clone(true);
  clone.traverse?.(object=>{if(!object.isMesh)return;object.castShadow=true;object.receiveShadow=true;if(cloneMaterials&&object.material)object.material=Array.isArray(object.material)?object.material.map(item=>item.clone()):object.material.clone();});
  return clone;
}

export function applyRobotVisualState(root,state){
  const visual=getRobotVisualState(state);
  for(const name of ['Eyes','StatusLight']){const node=findAssetNode(root,name);if(!node?.material)continue;const materials=Array.isArray(node.material)?node.material:[node.material];for(const material of materials){material.color?.set(visual.color);material.emissive?.set(visual.color);material.emissiveIntensity=visual.intensity;material.needsUpdate=true;}}
  return visual;
}

export function getWorkstationDescriptor(station,occupiedBy=null){
  const asset=resolveWorkstationAsset(station?.type);
  if(!station||!asset)return null;
  return Object.freeze({id:station.id,type:station.type,assetUrl:asset.url,zoneId:station.zoneId,occupied:occupiedBy!==null,occupiedBy,position:station.position,rotation:station.rotation});
}

export function buildRobotDescriptors(agents){const asset=getAgentWorldAsset('robotV2');return Object.freeze((agents||[]).map(agent=>Object.freeze({agentId:agent.id,state:agent.state,zoneId:agent.zoneId,assetUrl:asset.url,production:true})));}
