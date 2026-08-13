const workstation = value => Object.freeze({
  rotation: 0,
  interactionPosition: Object.freeze({ x: value.position.x, y: .68, z: value.position.z + .62 }),
  displayStyle: 'standard',
  ...value,
  position: Object.freeze(value.position),
});

export const WORKSTATION_TYPES = Object.freeze({
  RESEARCH: 'research_station', WRITING: 'writing_station', CREATIVE: 'creative_station',
  AUTOMATION: 'automation_station', PUBLISHING: 'publishing_station', APPROVAL: 'approval_station',
  RECOVERY: 'recovery_station', COMMAND: 'command_station',
});

export const WORKSTATIONS = Object.freeze([
  workstation({ id:'command-orchestration', type:WORKSTATION_TYPES.COMMAND, zoneId:'shared-operations', organizationId:'sgc', position:{x:.2,z:.15}, rotation:-.2, statusLight:'#b78da3', displayStyle:'orchestration_table' }),
  workstation({ id:'ssg-research', type:WORKSTATION_TYPES.RESEARCH, zoneId:'ssg', companyId:'ssg', teamId:'ssg-classes', position:{x:-4.15,z:-2.28}, rotation:.18, statusLight:'#b98ba1', displayStyle:'multi_display' }),
  workstation({ id:'ssg-writing', type:WORKSTATION_TYPES.WRITING, zoneId:'ssg', companyId:'ssg', teamId:'ssg-classes', position:{x:-2.9,z:-1.62}, rotation:-.45, statusLight:'#b98ba1', displayStyle:'document' }),
  workstation({ id:'ssg-creative', type:WORKSTATION_TYPES.CREATIVE, zoneId:'ssg', companyId:'ssg', teamId:'ssg-classes', position:{x:-4.95,z:-1.16}, rotation:.65, statusLight:'#c28fa5', displayStyle:'viewport' }),
  workstation({ id:'swt-analysis', type:WORKSTATION_TYPES.RESEARCH, zoneId:'swt', companyId:'swt', teamId:'swt-operations', position:{x:4.05,z:-2.05}, rotation:-.25, statusLight:'#819daf', displayStyle:'multi_display' }),
  workstation({ id:'swt-automation', type:WORKSTATION_TYPES.AUTOMATION, zoneId:'swt', companyId:'swt', teamId:'swt-operations', position:{x:5.15,z:-1.12}, rotation:-.7, statusLight:'#819daf', displayStyle:'workflow' }),
  workstation({ id:'shi-content', type:WORKSTATION_TYPES.WRITING, zoneId:'shi', companyId:'shi', teamId:'shi-content-team', position:{x:-3.2,z:2.15}, rotation:.35, statusLight:'#9b7997', displayStyle:'document' }),
  workstation({ id:'shi-production', type:WORKSTATION_TYPES.AUTOMATION, zoneId:'shi', companyId:'shi', teamId:'shi-content-team', position:{x:-1.95,z:2.8}, rotation:-.35, statusLight:'#9b7997', displayStyle:'workflow' }),
  workstation({ id:'review-studio', type:WORKSTATION_TYPES.APPROVAL, zoneId:'approval-room', organizationId:'sgc', position:{x:2.55,z:2.18}, rotation:-.2, statusLight:'#ca8fa7', displayStyle:'review_surface' }),
  workstation({ id:'recovery-diagnostics', type:WORKSTATION_TYPES.RECOVERY, zoneId:'troubleshooting', organizationId:'sgc', position:{x:6.35,z:2.05}, rotation:-.65, statusLight:'#cb7280', displayStyle:'diagnostics' }),
  workstation({ id:'delivery-qa', type:WORKSTATION_TYPES.PUBLISHING, zoneId:'delivery-qa', organizationId:'sgc', position:{x:3.55,z:.15}, rotation:-.25, statusLight:'#83a9a5', displayStyle:'timeline' }),
  workstation({ id:'pfw-publishing', type:WORKSTATION_TYPES.PUBLISHING, zoneId:'pfw-compatibility-lab', operationalScopeId:'pfw', position:{x:-6.45,z:3.05}, rotation:.4, statusLight:'#8d728b', displayStyle:'timeline' }),
]);

const BY_ID = new Map(WORKSTATIONS.map(item => [item.id,item]));

export function getWorkstation(id) { return BY_ID.get(id) || null; }

export function resolveWorkstationForAgent(agent) {
  if (!agent) return null;
  if (agent.operationalScopeId === 'pfw') return getWorkstation('pfw-publishing');
  if (agent.state === 'waiting_approval') return getWorkstation('review-studio');
  if (agent.state === 'blocked' || agent.state === 'failed') return getWorkstation('recovery-diagnostics');
  if (agent.state === 'delivering') return getWorkstation('delivery-qa');
  if (!agent.companyId) return getWorkstation('command-orchestration');
  const token = `${agent.id} ${agent.task?.taskType || ''} ${agent.task?.title || ''}`.toLowerCase();
  if (agent.companyId === 'ssg') {
    if (/visual|image|creative|hero/.test(token)) return getWorkstation('ssg-creative');
    if (/research|keyword|seo.qa/.test(token)) return getWorkstation('ssg-research');
    return getWorkstation('ssg-writing');
  }
  if (agent.companyId === 'swt') return /automation|brand.lead|dependency/.test(token) ? getWorkstation('swt-automation') : getWorkstation('swt-analysis');
  if (agent.companyId === 'shi') return /operations|automation|production/.test(token) ? getWorkstation('shi-production') : getWorkstation('shi-content');
  return null;
}

export function getWorkstationOccupancy(agents) {
  const occupancy = new Map();
  for (const agent of agents || []) {
    const station = resolveWorkstationForAgent(agent);
    if (station && !occupancy.has(station.id)) occupancy.set(station.id, agent.id);
  }
  return occupancy;
}
