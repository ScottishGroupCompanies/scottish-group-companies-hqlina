import { Html, RoundedBox } from '@react-three/drei';
import ArchitecturalFloor from './ArchitecturalFloor.jsx';

export default function CommandCore({ zone, onFocus }) {
  return <group position={[zone.position.x,zone.position.y,zone.position.z]} onClick={event=>{event.stopPropagation();onFocus(zone.id);}}>
    <ArchitecturalFloor footprint={zone.footprint} accent={zone.accent} kind="command" />
    <mesh position={[0,.12,0]}><cylinderGeometry args={[2.45,2.62,.24,64]} /><meshStandardMaterial color="#263f4d" roughness={.42} metalness={.42} /></mesh>
    <mesh position={[0,.27,0]}><cylinderGeometry args={[1.82,2.02,.18,64]} /><meshStandardMaterial color="#3a5260" roughness={.46} metalness={.3} /></mesh>
    <mesh position={[0,.38,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[2.12,.055,12,64]} /><meshStandardMaterial color={zone.accent} emissive={zone.accent} emissiveIntensity={.32} /></mesh>
    <mesh position={[0,.5,0]}><cylinderGeometry args={[.84,1.02,.28,48]} /><meshStandardMaterial color="#172c3a" roughness={.36} metalness={.52} /></mesh>
    <mesh position={[0,.66,0]} rotation={[Math.PI/2,0,0]}><torusGeometry args={[.68,.045,10,48]} /><meshStandardMaterial color="#c3a7b3" emissive="#c3a7b3" emissiveIntensity={.26} /></mesh>
    {Array.from({length:18},(_,i)=>{const a=(i/18)*Math.PI*2;return <group key={i} position={[Math.cos(a)*2.85,.72,Math.sin(a)*2.25]} rotation={[0,-a,0]}><mesh><boxGeometry args={[.065,1.12,.065]} /><meshStandardMaterial color="#66737c" metalness={.68} roughness={.32} /></mesh>{i%2===0&&<mesh position={[0,.45,0]}><boxGeometry args={[.34,.04,.05]} /><meshStandardMaterial color={zone.accent} emissive={zone.accent} emissiveIntensity={.16} /></mesh>}</group>;})}
    <mesh position={[0,.72,-2.12]}><boxGeometry args={[4.5,1.18,.045]} /><meshPhysicalMaterial color="#163041" transparent opacity={.18} roughness={.18} transmission={.56} /></mesh>
    <RoundedBox args={[1.7,.11,.72]} radius={.14} smoothness={4} position={[0,.74,0]}><meshStandardMaterial color="#294351" roughness={.35} metalness={.46} /></RoundedBox>
    <Html center position={[0,1.42,1.55]} distanceFactor={15} zIndexRange={[3,0]}><button className="agent-world-plaque" type="button" onClick={()=>onFocus(zone.id)}>Command Core</button></Html>
  </group>;
}
