import { Html } from '@react-three/drei';
import ArchitecturalFloor from './ArchitecturalFloor.jsx';
import GlassShell from './GlassShell.jsx';

export default function CompanyStudio({ zone, onFocus }) {
  const {x,z}=zone.footprint;
  return <group position={[zone.position.x,zone.position.y,zone.position.z]} onClick={event=>{event.stopPropagation();onFocus(zone.id);}}>
    <ArchitecturalFloor footprint={zone.footprint} accent={zone.accent} />
    <mesh position={[0,.16,0]} scale={[x/2.15,1,z/2.15]}><cylinderGeometry args={[1,1,.16,64]} /><meshStandardMaterial color="#334f5d" roughness={.48} metalness={.3} /></mesh>
    <mesh position={[0,.265,0]} rotation={[Math.PI/2,0,0]} scale={[x/2.28,z/2.28,1]}><torusGeometry args={[1,.035,10,64]} /><meshStandardMaterial color={zone.accent} emissive={zone.accent} emissiveIntensity={.24} /></mesh>
    <GlassShell width={x} depth={z} accent={zone.accent} />
    <group position={[0,.2,-z*.27]}>
      <mesh position={[0,.58,0]}><boxGeometry args={[x*.62,1.02,.12]} /><meshStandardMaterial color="#102331" roughness={.28} metalness={.32} emissive={zone.accent} emissiveIntensity={.035} /></mesh>
      <mesh position={[0,.08,.12]}><boxGeometry args={[x*.7,.15,.42]} /><meshStandardMaterial color="#223b49" roughness={.44} /></mesh>
    </group>
    <mesh position={[0,.14,z*.14]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.68,1.0,48]} /><meshStandardMaterial color={zone.accent} emissive={zone.accent} emissiveIntensity={.16} transparent opacity={.55} /></mesh>
    <Html center position={[-x*.33,1.72,z*.16]} distanceFactor={15} zIndexRange={[3,0]}><button className="agent-world-plaque" type="button" onClick={()=>onFocus(zone.id)}>{zone.label}</button></Html>
  </group>;
}
