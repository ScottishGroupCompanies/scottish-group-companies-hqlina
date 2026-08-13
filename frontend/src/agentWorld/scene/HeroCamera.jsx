import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

const PRESETS = Object.freeze({
  default: Object.freeze({ position:[11.8,7.15,15.6], target:[0,.82,.25], fov:32 }),
  ssg: Object.freeze({ position:[-6.0,7.4,12.25], target:[-5.55,1.55,-2.7], fov:31 }),
  swt: Object.freeze({ position:[13.25,8.2,7.55], target:[5.1,1.6,-2.35], fov:30 }),
  shi: Object.freeze({ position:[-13.35,5.95,10.85], target:[-5.25,1.15,2.55], fov:34 }),
  'approval-room': Object.freeze({ position:[12.6,5.85,9.65], target:[5.0,1.12,1.55], fov:33 }),
  troubleshooting: Object.freeze({ position:[13.5,7.1,7.0], target:[3.0,1.05,4.35], fov:34 }),
  'pfw-compatibility-lab': Object.freeze({ position:[14.1,4.45,10.15], target:[7.7,.7,4.2], fov:32 }),
  attention: Object.freeze({ position:[10.9,6.45,14.2], target:[3.85,1.0,3.1], fov:34 }),
});

const SELECTED_OFFSETS = Object.freeze({
  ssg:[-8.8,5.6,-9.0], swt:[8.8,5.6,-9.0], shi:[-8.6,5.4,9.0],
  'approval-room':[8.4,5.2,8.7], troubleshooting:[7.8,5.2,9.2],
  'pfw-compatibility-lab':[7.8,5.0,8.5], 'shared-operations':[8.4,5.6,9.8],
  'delivery-qa':[-7.6,5.2,9.0],
});

const toVector = values => new THREE.Vector3(...values);

function resolveComposition({ focusZoneId, selectedZoneId, selectedTarget, attentionOnly }) {
  if (selectedTarget) {
    const offset=SELECTED_OFFSETS[selectedZoneId]||[5.8,3.8,6.5];
    return {
      position:new THREE.Vector3(selectedTarget.x+offset[0],selectedTarget.y+offset[1],selectedTarget.z+offset[2]),
      target:new THREE.Vector3(selectedTarget.x,selectedTarget.y+.68,selectedTarget.z),
      fov:33,
      key:`selected:${selectedZoneId}`,
    };
  }
  const key=attentionOnly?'attention':(focusZoneId||'default');
  const preset=PRESETS[key]||PRESETS.default;
  return { position:toVector(preset.position),target:toVector(preset.target),fov:preset.fov,key };
}

export default function HeroCamera({focusZoneId,selectedZoneId,selectedTarget,attentionOnly,reducedMotion}) {
  const { camera }=useThree();
  const controls=useRef();
  const transition=useRef(true);
  const composition=useMemo(
    ()=>resolveComposition({focusZoneId,selectedZoneId,selectedTarget,attentionOnly}),
    [attentionOnly,focusZoneId,selectedTarget,selectedZoneId],
  );

  useEffect(()=>{transition.current=true;},[composition.key,composition.position,composition.target]);

  useFrame((_,delta)=>{
    if(!controls.current)return;
    if(reducedMotion){
      if(!transition.current)return;
      camera.position.copy(composition.position);
      controls.current.target.copy(composition.target);
      camera.fov=composition.fov;
      camera.updateProjectionMatrix();
      controls.current.update();
      transition.current=false;
      return;
    }
    if(!transition.current)return;
    const positionEase=1-Math.exp(-delta*2.15);
    const targetEase=1-Math.exp(-delta*2.65);
    camera.position.lerp(composition.position,positionEase);
    controls.current.target.lerp(composition.target,targetEase);
    camera.fov=THREE.MathUtils.lerp(camera.fov,composition.fov,targetEase);
    camera.updateProjectionMatrix();
    controls.current.update();
    if(camera.position.distanceTo(composition.position)<.025&&controls.current.target.distanceTo(composition.target)<.012&&Math.abs(camera.fov-composition.fov)<.02){
      camera.position.copy(composition.position);
      controls.current.target.copy(composition.target);
      camera.fov=composition.fov;
      camera.updateProjectionMatrix();
      controls.current.update();
      transition.current=false;
    }
  });

  return <OrbitControls ref={controls} makeDefault enableDamping={!reducedMotion} dampingFactor={.06} enablePan panSpeed={.4} rotateSpeed={.32} zoomSpeed={.5} minDistance={6.4} maxDistance={26} minPolarAngle={.66} maxPolarAngle={1.24} minAzimuthAngle={-Math.PI} maxAzimuthAngle={Math.PI}/>;
}
