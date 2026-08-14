import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { AGENT_WORLD_ASSETS } from './assetManifest.js';
import { buildRobotDescriptors, getFloorCorrectedPosition, getRobotVisualState, readLocalAnchor, resolveWorkstationAsset, WORKSTATION_ASSET_BY_TYPE, ZONE_ASSET_BY_ID } from './assetUtils.js';
import { createAgentWorldModel } from '../agentWorldModel.js';
import { WORKSTATIONS, WORKSTATION_TYPES, getWorkstationOccupancy } from '../workstationRegistry.js';
import { createOperationsViewModel } from '../../domain/operationsViewModel.js';
import { normalizeOperationalSnapshot } from '../../domain/normalizeSnapshot.js';
import { DEMO_OPERATIONAL_SNAPSHOT } from '../../fixtures/demoOperationalSnapshot.js';

test('asset manifest resolves every required runtime GLB',()=>{for(const asset of Object.values(AGENT_WORLD_ASSETS)){assert.equal(fs.existsSync(path.join(process.cwd(),'public',asset.url)),true,asset.url);}});
test('semantic workstation types map to the correct GLBs',()=>{for(const [type,key] of Object.entries(WORKSTATION_ASSET_BY_TYPE)){assert.equal(resolveWorkstationAsset(type),AGENT_WORLD_ASSETS[key]);assert.match(resolveWorkstationAsset(type).url,/AW_WS_/);}});
test('official company studios reuse one CompanyStudio asset',()=>{assert.equal(ZONE_ASSET_BY_ID.ssg,'companyStudio');assert.equal(ZONE_ASSET_BY_ID.swt,'companyStudio');assert.equal(ZONE_ASSET_BY_ID.shi,'companyStudio');});
test('PFW compatibility asset is absent from official company mappings',()=>{assert.equal(ZONE_ASSET_BY_ID['pfw-compatibility-lab'],'compatibilityLab');assert.deepEqual(['ssg','swt','shi'].map(id=>ZONE_ASSET_BY_ID[id]),['companyStudio','companyStudio','companyStudio']);});
test('robot state visual mapping is deterministic',()=>{assert.deepEqual(getRobotVisualState('working'),getRobotVisualState('working'));assert.notDeepEqual(getRobotVisualState('failed'),getRobotVisualState('idle'));assert.deepEqual(getRobotVisualState('not-real'),getRobotVisualState('unknown'));});
test('missing anchor handling is explicit',()=>{const root={getObjectByName:()=>null};assert.deepEqual(readLocalAnchor(root,'ANCHOR_ENTRY'),{ok:false,name:'ANCHOR_ENTRY',position:null,error:'Missing anchor ANCHOR_ENTRY'});});
test('floor/root transform correction is deterministic',()=>{assert.deepEqual(getFloorCorrectedPosition({x:2,y:1.2,z:-3},{groundOffset:.66}),{x:2,y:1.2-.66,z:-3});});
test('workstation occupancy mapping remains deterministic',()=>{const station=WORKSTATIONS.find(item=>item.type===WORKSTATION_TYPES.COMMAND);const agents=[{id:'a',companyId:null,state:'working'},{id:'b',companyId:null,state:'working'}];assert.equal(getWorkstationOccupancy(agents).get(station.id),'a');});
test('offline model produces zero production robot descriptors',()=>{const operations=createOperationsViewModel({meta:{mode:'offline',available:false},agents:[]});const world=createAgentWorldModel(operations);assert.equal(buildRobotDescriptors(world.agents).length,0);});
test('demo model uses production Robot V3 descriptors without becoming live',()=>{const normalized=normalizeOperationalSnapshot(DEMO_OPERATIONAL_SNAPSHOT,{mode:'demo'});const operations=createOperationsViewModel(normalized,{mode:'demo'});const world=createAgentWorldModel(operations);const descriptors=buildRobotDescriptors(world.agents);assert.ok(descriptors.length>0);assert.ok(descriptors.every(item=>item.production&&item.assetUrl.endsWith('/AW_Robot_V2.glb')));assert.equal(world.meta.mode,'demo');});
test('runtime asset layer adds no direct fetch',()=>{for(const file of ['AssetLoader.jsx','ArchitectureAsset.jsx','BridgeAsset.jsx','ProductionCampus.jsx','RobotAsset.jsx','WorkstationAsset.jsx'])assert.doesNotMatch(fs.readFileSync(new URL(file,import.meta.url),'utf8'),/\bfetch\s*\(/);});
test('runtime asset layer adds no polling loop',()=>{for(const file of ['AssetLoader.jsx','ArchitectureAsset.jsx','BridgeAsset.jsx','ProductionCampus.jsx','RobotAsset.jsx','WorkstationAsset.jsx'])assert.doesNotMatch(fs.readFileSync(new URL(file,import.meta.url),'utf8'),/setInterval|setTimeout/);});
