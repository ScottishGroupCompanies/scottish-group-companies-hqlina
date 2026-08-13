import { RoundedBox } from '@react-three/drei';

export default function ArchitecturalFloor({ footprint, accent, kind='studio' }) {
  const {x,z}=footprint; const lowerRadius=kind==='command'?.2:.16;
  return <group>
    <RoundedBox args={[x+.42,.38,z+.42]} radius={lowerRadius} smoothness={5} position={[0,-.29,0]} castShadow receiveShadow><meshStandardMaterial color="#0c1b28" roughness={.58} metalness={.34} /></RoundedBox>
    <RoundedBox args={[x+.16,.16,z+.16]} radius={.075} smoothness={4} position={[0,-.04,0]} castShadow receiveShadow><meshStandardMaterial color="#1c3443" roughness={.46} metalness={.38} /></RoundedBox>
    <RoundedBox args={[x,.07,z]} radius={.03} smoothness={3} position={[0,.075,0]} receiveShadow><meshStandardMaterial color="#334d5b" roughness={.52} metalness={.24} /></RoundedBox>
    <RoundedBox args={[x-.28,.02,z-.28]} radius={.008} smoothness={2} position={[0,.122,0]}><meshStandardMaterial color="#405c69" roughness={.62} metalness={.15} /></RoundedBox>
    <mesh position={[0,.108,z/2-.1]}><boxGeometry args={[x-.65,.026,.052]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={.32} transparent opacity={.72} /></mesh>
  </group>;
}
