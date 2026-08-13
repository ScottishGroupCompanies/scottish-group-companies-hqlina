import { useMemo } from 'react';
import BridgeSystem from './BridgeSystem.jsx';
import CommandCore from './CommandCore.jsx';
import CompanyStudio from './CompanyStudio.jsx';
import { CompatibilityLab, DeliveryBay, RecoveryLab, ReviewGallery } from './OperationalPods.jsx';
import { WORLD_LAYOUT } from '../worldLayout.js';

export default function CampusArchitecture({showCompatibility,onFocusZone}){const official=useMemo(()=>['ssg','swt','shi'].map(id=>WORLD_LAYOUT[id]),[]);return <group><BridgeSystem showCompatibility={showCompatibility}/><CommandCore zone={WORLD_LAYOUT['shared-operations']} onFocus={onFocusZone}/>{official.map(zone=><CompanyStudio key={zone.id} zone={zone} onFocus={onFocusZone}/>)}<ReviewGallery zone={WORLD_LAYOUT['approval-room']} onFocus={onFocusZone}/><DeliveryBay zone={WORLD_LAYOUT['delivery-qa']} onFocus={onFocusZone}/><RecoveryLab zone={WORLD_LAYOUT.troubleshooting} onFocus={onFocusZone}/>{showCompatibility&&<CompatibilityLab zone={WORLD_LAYOUT['pfw-compatibility-lab']} onFocus={onFocusZone}/>}</group>;}
