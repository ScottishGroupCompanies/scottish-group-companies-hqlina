export default function GlassShell({ width, depth, accent, enclosure=.68, recovery=false }) {
  const panels=Math.max(5,Math.round(width*1.3));
  return <group position={[0,.16,-depth*.22]}>
    {Array.from({length:panels},(_,index)=>{const t=panels===1?0:index/(panels-1);const x=(t-.5)*(width-.6);const curve=Math.pow(Math.abs(t-.5)*2,2)*depth*.18;const rotation=(t-.5)*-.42;return <group key={index} position={[x,.74,curve]} rotation={[0,rotation,0]}>
      <mesh><boxGeometry args={[Math.max(.28,(width-.55)/panels-.08),1.38,.045]} /><meshPhysicalMaterial color={recovery?'#231d29':'#162b3a'} transparent opacity={enclosure*.25} roughness={.18} metalness={.12} transmission={.5} /></mesh>
      <mesh position={[0,.72,0]}><boxGeometry args={[Math.max(.3,(width-.55)/panels),.045,.065]} /><meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={.2} /></mesh>
    </group>;})}
    {[-1,1].map(side=><mesh key={side} position={[side*(width/2-.22),.72,depth*.03]}><boxGeometry args={[.075,1.52,depth*.52]} /><meshStandardMaterial color="#53636d" metalness={.62} roughness={.36} /></mesh>)}
  </group>;
}
