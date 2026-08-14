const asset=(file,assetType,dimensions,options={})=>Object.freeze({url:`/agent-world/models/v1/${file}.glb`,assetType,version:1,dimensions:Object.freeze(dimensions),...options});
const anchors=(...names)=>Object.freeze(names);
const screens=Object.freeze(['SCREEN_01','SCREEN_02','SCREEN_03']);

export const AGENT_WORLD_ASSETS=Object.freeze({
  commandCore:asset('AW_CommandCore','architecture',{width:6.4,height:1.8,depth:6.4},{anchors:anchors('ANCHOR_CAMERA_FOCUS','ANCHOR_ENTRY_N','ANCHOR_ENTRY_S','ANCHOR_ENTRY_E','ANCHOR_ENTRY_W','ANCHOR_WORK_01','ANCHOR_WORK_02','ANCHOR_WORK_03','ANCHOR_WORK_04','ANCHOR_COMMAND_TABLE'),reuse:'single hero core'}),
  companyStudio:asset('AW_CompanyStudio','architecture',{width:5.4,height:1.9,depth:4.0},{anchors:anchors('ANCHOR_CAMERA_FOCUS','ANCHOR_ENTRY','ANCHOR_WORK_01','ANCHOR_WORK_02','ANCHOR_WORK_03','ANCHOR_WORK_04','ANCHOR_DISPLAY_WALL'),reuse:'SSG/SWT/SHI with runtime accent materials'}),
  reviewGallery:asset('AW_ReviewGallery','architecture',{width:4,height:1.8,depth:4},{anchors:anchors('ANCHOR_ENTRY','ANCHOR_EXIT','ANCHOR_REVIEW_01','ANCHOR_REVIEW_02','ANCHOR_CAMERA_FOCUS','ANCHOR_SCREEN_MAIN')}),
  deliveryBay:asset('AW_DeliveryBay','architecture',{width:4.3,height:1.6,depth:3},{anchors:anchors('ANCHOR_ENTRY','ANCHOR_DELIVERY_01','ANCHOR_DELIVERY_02','ANCHOR_CAMERA_FOCUS','ANCHOR_SCREEN_MAIN')}),
  recoveryLab:asset('AW_RecoveryLab','architecture',{width:4.1,height:1.9,depth:3},{anchors:anchors('ANCHOR_ENTRY','ANCHOR_RECOVERY_01','ANCHOR_RECOVERY_02','ANCHOR_CAMERA_FOCUS','ANCHOR_DIAGNOSTIC_SCREEN')}),
  compatibilityLab:asset('AW_CompatibilityLab','architecture',{width:2.8,height:1.5,depth:2.2},{anchors:anchors('ANCHOR_ENTRY','ANCHOR_WORK_01','ANCHOR_WORK_02','ANCHOR_CAMERA_FOCUS'),reuse:'PFW compatibility only'}),
  bridgeStraight:asset('AW_Bridge_Straight','bridge',{width:4,height:.7,depth:1.1},{anchors:anchors('ANCHOR_START','ANCHOR_END'),reuse:'stretch/rotate between landings'}),
  bridgeCurved:asset('AW_Bridge_Curved','bridge',{width:4.2,height:.7,depth:1.1},{anchors:anchors('ANCHOR_START','ANCHOR_CURVE_MID','ANCHOR_END')}),
  bridgeJunction:asset('AW_Bridge_Junction','bridge',{width:2.4,height:.7,depth:2.4},{anchors:anchors('ANCHOR_START','ANCHOR_END')}),
  robotV2:asset('AW_Robot_V2','robot',{width:.96,height:1.48,depth:.72},{nodes:anchors('RobotRoot','Body','Head','FaceGlass','Eyes','StatusLight','Shoulder_L','Shoulder_R','Arm_L','Arm_R','Hand_L','Hand_R'),animations:Object.freeze([]),reuse:'one shared scene graph cloned per executable agent; clips deferred'}),
  ...Object.fromEntries(['Research','Writing','Creative','Automation','Publishing','Approval','Recovery','Command'].map(name=>[`workstation${name}`,asset(`AW_WS_${name}`,'workstation',{width:1.8,height:1.3,depth:.9},{workstationType:name.toLowerCase(),anchors:anchors('ANCHOR_AGENT_INTERACT','ANCHOR_CAMERA_FOCUS'),screens})])),
});

export function getAgentWorldAsset(key){return AGENT_WORLD_ASSETS[key]||null;}
