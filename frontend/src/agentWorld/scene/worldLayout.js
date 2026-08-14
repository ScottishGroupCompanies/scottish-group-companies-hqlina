const zone = value => Object.freeze({ ...value, position: Object.freeze(value.position), footprint: Object.freeze(value.footprint), entrance: Object.freeze(value.entrance) });

export const WORLD_LAYOUT = Object.freeze({
  'shared-operations': zone({ id:'shared-operations', label:'Command Core', kind:'command', position:{x:0,y:.72,z:0}, footprint:{x:6.4,z:5.2}, entrance:{x:0,y:.86,z:2.45}, accent:'#ad879b' }),
  ssg: zone({ id:'ssg', label:'SSG', kind:'company', companyId:'ssg', position:{x:-5.75,y:1.18,z:-2.85}, footprint:{x:5.5,z:3.85}, entrance:{x:-3.15,y:1.3,z:-1.7}, accent:'#b68a9f' }),
  swt: zone({ id:'swt', label:'SWT', kind:'company', companyId:'swt', position:{x:5.25,y:1.12,z:-2.5}, footprint:{x:5.3,z:3.75}, entrance:{x:3.05,y:1.24,z:-1.55}, accent:'#7e9db2' }),
  shi: zone({ id:'shi', label:'SHI', kind:'company', companyId:'shi', position:{x:-5.55,y:.42,z:2.75}, footprint:{x:5.15,z:3.55}, entrance:{x:-3.1,y:.62,z:1.5}, accent:'#98788f' }),
  'approval-room': zone({ id:'approval-room', label:'Review', kind:'review', position:{x:5.0,y:.62,z:1.45}, footprint:{x:3.75,z:3.05}, entrance:{x:3.25,y:.76,z:.9}, accent:'#be8ba1' }),
  'delivery-qa': zone({ id:'delivery-qa', label:'Delivery', kind:'delivery', position:{x:-2.35,y:.12,z:4.65}, footprint:{x:4.5,z:2.8}, entrance:{x:-1.25,y:.32,z:2.65}, accent:'#9385ba' }),
  troubleshooting: zone({ id:'troubleshooting', label:'Recovery', kind:'recovery', position:{x:3.25,y:.08,z:4.65}, footprint:{x:4.35,z:2.85}, entrance:{x:2.1,y:.3,z:2.7}, accent:'#b86c79' }),
  'pfw-compatibility-lab': zone({ id:'pfw-compatibility-lab', label:'PFW Lab', kind:'compatibility', position:{x:8.2,y:-.18,z:4.45}, footprint:{x:2.7,z:2.0}, entrance:{x:6.85,y:.02,z:3.9}, accent:'#8c718c' }),
});

export const BRIDGE_LAYOUT = Object.freeze([
  Object.freeze({ id:'command-ssg', from:'shared-operations', to:'ssg', width:1.15 }),
  Object.freeze({ id:'command-swt', from:'shared-operations', to:'swt', width:1.15 }),
  Object.freeze({ id:'command-shi', from:'shared-operations', to:'shi', width:1.1 }),
  Object.freeze({ id:'command-review', from:'shared-operations', to:'approval-room', width:1.05 }),
  Object.freeze({ id:'command-delivery', from:'shared-operations', to:'delivery-qa', width:1.05 }),
  Object.freeze({ id:'command-recovery', from:'shared-operations', to:'troubleshooting', width:1.05 }),
  Object.freeze({ id:'review-recovery', from:'approval-room', to:'troubleshooting', width:.82 }),
  Object.freeze({ id:'delivery-recovery', from:'delivery-qa', to:'troubleshooting', width:.88 }),
  Object.freeze({ id:'recovery-pfw', from:'troubleshooting', to:'pfw-compatibility-lab', width:.68, compatibility:true }),
]);

export const HERO_CAMERA = Object.freeze({ position:Object.freeze({x:10.2,y:9.35,z:13.65}), target:Object.freeze({x:0,y:.72,z:.45}), fov:34, minDistance:7, maxDistance:22 });

export function getWorldZone(id){ return WORLD_LAYOUT[id] || null; }
export function getBridgeEndpoints(bridge){ const from=getWorldZone(bridge.from); const to=getWorldZone(bridge.to); return from&&to?Object.freeze({from:from.entrance,to:to.entrance}):null; }
export function isPeripheralZone(id){ const zoneValue=getWorldZone(id); return zoneValue?.kind==='compatibility' && zoneValue.position.x>7; }
