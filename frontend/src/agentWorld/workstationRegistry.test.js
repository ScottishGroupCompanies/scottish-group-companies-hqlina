import assert from 'node:assert/strict';
import test from 'node:test';

import { getWorkstationOccupancy, resolveWorkstationForAgent, WORKSTATIONS } from './workstationRegistry.js';

const agent=(overrides={})=>({id:'ssg-researcher',companyId:'ssg',teamId:'ssg-classes',operationalScopeId:null,state:'working',task:{taskType:'research',title:'Topic research'},...overrides});

test('workstation IDs and interaction positions are stable and unique',()=>{assert.equal(new Set(WORKSTATIONS.map(item=>item.id)).size,WORKSTATIONS.length);assert.ok(WORKSTATIONS.every(item=>Number.isFinite(item.interactionPosition.x)&&Number.isFinite(item.interactionPosition.z)));});
test('task semantics select meaningful company workstations',()=>{assert.equal(resolveWorkstationForAgent(agent()).id,'ssg-research');assert.equal(resolveWorkstationForAgent(agent({id:'visual',task:{taskType:'creative',title:'Hero image'}})).id,'ssg-creative');});
test('operational states take precedence over ordinary company stations',()=>{assert.equal(resolveWorkstationForAgent(agent({state:'waiting_approval'})).id,'review-studio');assert.equal(resolveWorkstationForAgent(agent({state:'failed'})).id,'recovery-diagnostics');assert.equal(resolveWorkstationForAgent(agent({state:'delivering'})).id,'delivery-qa');});
test('PFW remains assigned to its separated compatibility workstation',()=>assert.equal(resolveWorkstationForAgent(agent({companyId:null,teamId:'pfw-content-team',operationalScopeId:'pfw'})).id,'pfw-publishing'));
test('occupancy derivation is deterministic and does not mutate agents',()=>{const agents=[agent()];const before=JSON.stringify(agents);const occupancy=getWorkstationOccupancy(agents);assert.equal(occupancy.get('ssg-research'),'ssg-researcher');assert.equal(JSON.stringify(agents),before);});
