import { findPath } from '../sim/pathfinding.js';
import { WORLD_LAYOUT } from './scene/worldLayout.js';

export const WORLD_STATIONS = Object.freeze({
  'shared-operations': Object.freeze({ gx: 8, gy: 4, elevation: 0.35 }),
  ssg: Object.freeze({ gx: 4, gy: 2, elevation: 0.9 }),
  swt: Object.freeze({ gx: 12, gy: 2, elevation: 0.72 }),
  shi: Object.freeze({ gx: 5, gy: 6, elevation: 0.58 }),
  'approval-room': Object.freeze({ gx: 10, gy: 6, elevation: 1.15 }),
  troubleshooting: Object.freeze({ gx: 14, gy: 6, elevation: 0.2 }),
  'delivery-qa': Object.freeze({ gx: 11, gy: 4, elevation: 0.48 }),
  'pfw-compatibility-lab': Object.freeze({ gx: 1, gy: 7, elevation: 0.42 }),
});

const HOME_ZONE_BY_AGENT = Object.freeze({
  sgc: 'shared-operations',
  ssg: 'ssg',
  swt: 'swt',
  shi: 'shi',
  pfw: 'pfw-compatibility-lab',
});

function hash(id, seed = 19) {
  let value = seed;
  for (const char of String(id)) value = (value * 31 + char.charCodeAt(0)) % 104729;
  return value;
}

export function getAgentHomeZone(agent) {
  if (agent.operationalScopeId === 'pfw') return HOME_ZONE_BY_AGENT.pfw;
  return HOME_ZONE_BY_AGENT[agent.companyId || agent.organizationId] || null;
}

export function stationSlot(agentId, stationId) {
  const station = WORLD_STATIONS[stationId];
  const zone = WORLD_LAYOUT[stationId];
  if (!station || !zone) return null;
  const index = hash(agentId) % 6;
  const angle = (index / 6) * Math.PI * 2;
  const radius = stationId === 'shared-operations' ? 1.15 : 0.82;
  return Object.freeze({
    x: zone.position.x + Math.cos(angle) * radius,
    y: zone.position.y + 0.66,
    z: zone.position.z + Math.sin(angle) * radius * 0.62,
  });
}

export function buildAgentRoute(agent, { reducedMotion = false } = {}) {
  const homeZoneId = getAgentHomeZone(agent);
  const destinationZoneId = agent.zoneId || homeZoneId;
  const home = WORLD_STATIONS[homeZoneId];
  const destination = WORLD_STATIONS[destinationZoneId];
  if (!home || !destination) return Object.freeze({ homeZoneId, destinationZoneId: null, points: Object.freeze([]), unresolved: true });
  const target = stationSlot(agent.id, destinationZoneId);
  if (reducedMotion || agent.state === 'idle') {
    return Object.freeze({ homeZoneId, destinationZoneId, points: Object.freeze([target]), unresolved: false });
  }
  const originZoneId = homeZoneId === destinationZoneId && agent.state === 'working'
    ? 'shared-operations'
    : homeZoneId;
  const origin = WORLD_STATIONS[originZoneId];
  const path = findPath(origin.gx, origin.gy, destination.gx, destination.gy);
  const start = stationSlot(agent.id, originZoneId);
  const steps = path.slice(1,-1).map((_,index) => {
    const t=(index+1)/Math.max(1,path.length-1);
    return Object.freeze({ x:start.x+(target.x-start.x)*t, y:start.y+(target.y-start.y)*t, z:start.z+(target.z-start.z)*t });
  });
  const points = [start, ...steps, target];
  return Object.freeze({ homeZoneId, destinationZoneId, points: Object.freeze(points), unresolved: false });
}

export function buildSpatialWorld(agents, options = {}) {
  return Object.freeze((agents || []).map(agent => Object.freeze({
    agentId: agent.id,
    state: agent.state,
    companyId: agent.companyId,
    compatibility: agent.compatibility,
    route: buildAgentRoute(agent, options),
  })));
}

export function getAttentionFocus(worldModel) {
  return Object.freeze((worldModel?.attentionItems || []).map(item => Object.freeze({
    agentId: item.agentId,
    zoneId: item.zoneId,
    severity: item.state === 'failed' ? 3 : item.state === 'blocked' ? 2 : 1,
  })).sort((left, right) => right.severity - left.severity || left.agentId.localeCompare(right.agentId)));
}
