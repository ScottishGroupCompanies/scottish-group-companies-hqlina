import assert from 'node:assert/strict';
import test from 'node:test';
import { BRIDGE_LAYOUT, getBridgeEndpoints, HERO_CAMERA, isPeripheralZone, WORLD_LAYOUT } from './worldLayout.js';

test('official and operational zone coordinates are stable and unique',()=>{const positions=Object.values(WORLD_LAYOUT).map(zone=>`${zone.position.x}:${zone.position.y}:${zone.position.z}`);assert.equal(new Set(positions).size,positions.length);assert.deepEqual(Object.keys(WORLD_LAYOUT).slice(0,4),['shared-operations','ssg','swt','shi']);});
test('command core is the dominant footprint',()=>{const core=WORLD_LAYOUT['shared-operations'];assert.ok(Object.values(WORLD_LAYOUT).filter(zone=>zone.id!=='shared-operations').every(zone=>core.footprint.x*core.footprint.z>zone.footprint.x*zone.footprint.z));});
test('all bridge endpoints align with declared zone entrances',()=>{for(const bridge of BRIDGE_LAYOUT){const endpoints=getBridgeEndpoints(bridge);assert.deepEqual(endpoints.from,WORLD_LAYOUT[bridge.from].entrance);assert.deepEqual(endpoints.to,WORLD_LAYOUT[bridge.to].entrance);}});
test('PFW is peripheral and no official company is peripheral',()=>{assert.equal(isPeripheralZone('pfw-compatibility-lab'),true);assert.equal(isPeripheralZone('ssg'),false);});
test('hero camera preset is deterministic and immutable',()=>{assert.deepEqual(HERO_CAMERA.position,{x:10.2,y:9.35,z:13.65});assert.equal(HERO_CAMERA.fov,34);assert.throws(()=>{HERO_CAMERA.position.x=0;},TypeError);});
