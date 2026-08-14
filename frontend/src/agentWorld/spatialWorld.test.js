import assert from 'node:assert/strict';
import test from 'node:test';

import { buildAgentRoute, buildSpatialWorld, getAttentionFocus, stationSlot } from './spatialWorld.js';

const working = Object.freeze({ id: 'ssg-agent', organizationId: 'sgc', companyId: 'ssg', operationalScopeId: null, zoneId: 'ssg', state: 'working', compatibility: false });
const waiting = Object.freeze({ ...working, id: 'waiting-agent', zoneId: 'approval-room', state: 'waiting_approval' });
const pfw = Object.freeze({ id: 'pfw-agent', organizationId: null, companyId: null, operationalScopeId: 'pfw', zoneId: 'pfw-compatibility-lab', state: 'working', compatibility: true });

test('station slots are stable and deterministic', () => assert.deepEqual(stationSlot('a', 'ssg'), stationSlot('a', 'ssg')));
test('working agent travels from the shared core to its explicit company destination', () => { const route=buildAgentRoute(working); assert.equal(route.destinationZoneId,'ssg'); assert.ok(route.points.length>2); });
test('waiting agent receives a path to approval', () => { const route=buildAgentRoute(waiting); assert.equal(route.destinationZoneId,'approval-room'); assert.ok(route.points.length>2); });
test('PFW route remains inside compatibility lab', () => { const route=buildAgentRoute(pfw); assert.equal(route.homeZoneId,'pfw-compatibility-lab'); assert.equal(route.destinationZoneId,'pfw-compatibility-lab'); });
test('reduced motion resolves directly to destination', () => assert.equal(buildAgentRoute(waiting,{reducedMotion:true}).points.length,1));
test('unknown ownership remains unresolved without a fabricated position', () => assert.equal(buildAgentRoute({id:'x',zoneId:null}).unresolved,true));
test('spatial derivation does not mutate agents', () => { const before=JSON.stringify([working]); buildSpatialWorld([working]); assert.equal(JSON.stringify([working]),before); });
test('attention focus sorts failed ahead of blocked and waiting', () => { const focus=getAttentionFocus({attentionItems:[{agentId:'w',state:'waiting_approval',zoneId:'approval-room'},{agentId:'f',state:'failed',zoneId:'troubleshooting'}]}); assert.deepEqual(focus.map(x=>x.agentId),['f','w']); });
