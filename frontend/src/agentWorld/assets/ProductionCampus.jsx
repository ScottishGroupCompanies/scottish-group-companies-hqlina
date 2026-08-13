import { useMemo } from 'react';
import ArchitectureAsset from './ArchitectureAsset.jsx';
import BridgeAsset from './BridgeAsset.jsx';
import WorkstationAsset from './WorkstationAsset.jsx';
import { BRIDGE_LAYOUT, WORLD_LAYOUT } from '../scene/worldLayout.js';
import { WORKSTATIONS, getWorkstationOccupancy } from '../workstationRegistry.js';

const ARCHITECTURE=Object.freeze([
  ['shared-operations','commandCore'],['ssg','companyStudio'],['swt','companyStudio'],['shi','companyStudio'],
  ['approval-room','reviewGallery'],['delivery-qa','deliveryBay'],['troubleshooting','recoveryLab'],
]);

export default function ProductionCampus({agents,showCompatibility,onFocusZone,onWorkstationAnchor}){
  const occupancy=useMemo(()=>getWorkstationOccupancy(agents),[agents]);
  const visibleStations=useMemo(()=>WORKSTATIONS.filter(station=>showCompatibility||station.operationalScopeId!=='pfw'),[showCompatibility]);
  return <group userData={{productionAssets:true}}>
    <pointLight position={[-5.1,3.4,-2.5]} intensity={3.6} distance={6.5} decay={2} color="#b891ad"/>
    <pointLight position={[5.0,3.2,-2.1]} intensity={3.8} distance={6.5} decay={2} color="#769fc0"/>
    <pointLight position={[-4.9,2.7,2.6]} intensity={3.3} distance={6} decay={2} color="#9c7fa6"/>
    {BRIDGE_LAYOUT.map(bridge=>(bridge.compatibility&&!showCompatibility)?null:<BridgeAsset key={bridge.id} bridge={bridge}/>)}
    {ARCHITECTURE.map(([zoneId,assetKey])=><ArchitectureAsset key={zoneId} assetKey={assetKey} zone={WORLD_LAYOUT[zoneId]} onFocus={onFocusZone}/>)}
    {showCompatibility&&<group position={[-.35,0,-.2]}><ArchitectureAsset assetKey="compatibilityLab" zone={WORLD_LAYOUT['pfw-compatibility-lab']} onFocus={onFocusZone} scale={.88}/><pointLight position={[8,2.1,4.2]} intensity={2.2} distance={4.5} decay={2} color="#8d789d"/></group>}
    {visibleStations.map(station=><WorkstationAsset key={station.id} station={station} occupiedBy={occupancy.get(station.id)||null} onAnchor={onWorkstationAnchor}/>)}
  </group>;
}
