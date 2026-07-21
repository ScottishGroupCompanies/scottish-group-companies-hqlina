/**
 * sceneManifest.js — Phase E HQ Scene System
 *
 * Defines every room, its visual states, asset paths, and hotspot layout
 * for the Full HQ map. The application selects the correct scene image
 * using real backend state — no fake activity.
 *
 * Asset convention:  /hq-scenes/<room>/<state>.webp
 * Placeholder:       null  → renders a styled gradient fallback card
 */

const BASE = '/hq-scenes/';

/* ── Room definitions ──────────────────────────────────────────────── */
export const ROOMS = {
  research: {
    id:    'research',
    label: 'Research & SEO',
    icon:  '🔍',
    color: '#3b82f6',
    agentIds: ['ssg-classes-keyword-research'],
    stages:   ['keyword-research', 'topic-strategy'],
    states: {
      idle:      { file: BASE + 'research/idle.webp',    label: 'Idle' },
      working:   { file: BASE + 'research/working.webp', label: 'Researching' },
      success:   { file: BASE + 'research/success.webp', label: 'Research Complete' },
      attention: { file: BASE + 'research/attention.webp', label: 'Needs Review' },
    },
    // Hotspot on the full-HQ map (% from top-left of map image)
    hotspot: { x: 22, y: 38, w: 14, h: 10 },
  },
  writing: {
    id:    'writing',
    label: 'Writing Studio',
    icon:  '✍️',
    color: '#8b5cf6',
    agentIds: ['ssg-classes-blog-writer'],
    stages:   ['blog-writing', 'content-editing'],
    states: {
      idle:      { file: BASE + 'writing/idle.webp',    label: 'Idle' },
      working:   { file: BASE + 'writing/working.webp', label: 'Writing' },
      success:   { file: BASE + 'writing/success.webp', label: 'Draft Complete' },
      attention: { file: BASE + 'writing/attention.webp', label: 'Review Needed' },
    },
    hotspot: { x: 38, y: 32, w: 14, h: 10 },
  },
  image_studio: {
    id:    'image_studio',
    label: 'Image Studio',
    icon:  '🎨',
    color: '#ec4899',
    agentIds: ['ssg-classes-hero-image'],
    stages:   ['image-generation', 'image-editing'],
    states: {
      idle:      { file: BASE + 'image-studio/idle.webp',    label: 'Idle' },
      working:   { file: BASE + 'image-studio/working.webp', label: 'Generating' },
      success:   { file: BASE + 'image-studio/success.webp', label: 'Image Ready' },
      attention: { file: BASE + 'image-studio/attention.webp', label: 'Regenerating' },
    },
    hotspot: { x: 54, y: 38, w: 14, h: 10 },
  },
  qa: {
    id:    'qa',
    label: 'QA Review',
    icon:  '✅',
    color: '#10b981',
    agentIds: ['ssg-classes-seo-qa', 'ssg-classes-editorial-qa'],
    stages:   ['seo-qa', 'editorial-qa'],
    states: {
      idle:      { file: BASE + 'qa/idle.webp',    label: 'Idle' },
      working:   { file: BASE + 'qa/working.webp', label: 'Reviewing' },
      success:   { file: BASE + 'qa/success.webp', label: 'QA Passed' },
      attention: { file: BASE + 'qa/attention.webp', label: 'Issues Found' },
    },
    hotspot: { x: 66, y: 32, w: 14, h: 10 },
  },
  approval: {
    id:    'approval',
    label: 'Approval Room',
    icon:  '🔔',
    color: '#f59e0b',
    agentIds: [],
    stages:   ['waiting_approval', 'needs_approval'],
    states: {
      idle:     { file: BASE + 'approval/idle.webp',     label: 'No Pending Items' },
      waiting:  { file: BASE + 'approval/waiting.webp',  label: 'Awaiting Approval' },
      approved: { file: BASE + 'approval/approved.webp', label: 'Approved' },
      rejected: { file: BASE + 'approval/rejected.webp', label: 'Rejected' },
    },
    hotspot: { x: 78, y: 26, w: 14, h: 10 },
  },
  publishing: {
    id:    'publishing',
    label: 'Publishing',
    icon:  '🚀',
    color: '#06b6d4',
    agentIds: ['ssg-classes-blog-publisher'],
    stages:   ['publishing', 'published'],
    states: {
      idle:    { file: BASE + 'publishing/idle.webp',    label: 'Idle' },
      working: { file: BASE + 'publishing/working.webp', label: 'Publishing' },
      success: { file: BASE + 'publishing/success.webp', label: 'Published' },
    },
    hotspot: { x: 84, y: 20, w: 12, h: 10 },
  },
  director: {
    id:    'director',
    label: 'Director Office',
    icon:  '🏛️',
    color: '#6366f1',
    agentIds: ['sgc-director'],
    stages:   [],
    states: {
      idle:    { file: BASE + 'director/idle.webp',    label: 'Available' },
      working: { file: BASE + 'director/working.webp', label: 'Active' },
      success: { file: BASE + 'director/success.webp', label: 'Complete' },
    },
    hotspot: { x: 10, y: 20, w: 12, h: 10 },
  },
  automation: {
    id:    'automation',
    label: 'Automation',
    icon:  '⚙️',
    color: '#64748b',
    agentIds: [],
    stages:   ['scheduled'],
    states: {
      idle:    { file: BASE + 'automation/idle.webp',    label: 'Scheduled' },
      working: { file: BASE + 'automation/working.webp', label: 'Running' },
      success: { file: BASE + 'automation/success.webp', label: 'Complete' },
    },
    hotspot: { x: 6, y: 56, w: 12, h: 10 },
  },
  troubleshooting: {
    id:    'troubleshooting',
    label: 'Troubleshooting',
    icon:  '🔧',
    color: '#ef4444',
    agentIds: [],
    stages:   ['blocked', 'failed'],
    states: {
      idle:    { file: BASE + 'troubleshooting/idle.webp',    label: 'Clear' },
      working: { file: BASE + 'troubleshooting/working.webp', label: 'Investigating' },
      success: { file: BASE + 'troubleshooting/success.webp', label: 'Resolved' },
    },
    hotspot: { x: 50, y: 62, w: 12, h: 10 },
  },
};

/* ── Workflow route: which rooms the SSG Blog pipeline flows through ── */
export const SSG_WORKFLOW = [
  'research', 'writing', 'image_studio', 'qa', 'approval', 'publishing',
];

/* ── State resolver — maps real backend data → room visual state ────── */
export function resolveRoomState(roomId, { primaryAgents = [], ssgTeam = null, approvals = [] } = {}) {
  const room = ROOMS[roomId];
  if (!room) return 'idle';

  // Approval room: driven by approval queue
  if (roomId === 'approval') {
    if (approvals.some(a => a.status === 'rejected')) return 'rejected';
    if (approvals.length > 0) return 'waiting';
    return 'idle';
  }

  // Find any agent assigned to this room that is currently active
  const workers = ssgTeam?.workers || [];
  const allAgents = [...primaryAgents, ...workers];

  for (const agentId of room.agentIds) {
    const agent = allAgents.find(a => (a.profile_id || a.id) === agentId);
    if (!agent) continue;
    const status = (agent.current_status || agent.status || 'idle').toLowerCase();
    const stage  = (agent.current_stage  || '').toLowerCase();

    if (status === 'working' || room.stages.some(s => stage.includes(s))) return 'working';
    if (status === 'needs_approval' || status === 'waiting_approval') return 'attention';
    if (status === 'blocked' || status === 'failed') return 'attention';
    if (status === 'success') return 'success';
  }

  return 'idle';
}

/* ── Resolve which room a given stage/status maps to ─────────────────  */
export function resolveActiveRoom(stage = '', status = '') {
  const s = stage.toLowerCase();
  const st = status.toLowerCase();
  if (st === 'needs_approval' || st === 'waiting_approval') return 'approval';
  if (st === 'blocked' || st === 'failed') return 'troubleshooting';
  for (const [id, room] of Object.entries(ROOMS)) {
    if (room.stages.some(rs => s.includes(rs) || rs.includes(s))) return id;
  }
  return null;
}

/* ── Count active agents per room ────────────────────────────────────── */
export function roomAgentCounts(primaryAgents = [], ssgTeam = null) {
  const counts = {};
  const workers = ssgTeam?.workers || [];
  const all = [...primaryAgents, ...workers];
  for (const [id, room] of Object.entries(ROOMS)) {
    counts[id] = { total: room.agentIds.length, active: 0 };
    for (const agentId of room.agentIds) {
      const a = all.find(x => (x.profile_id || x.id) === agentId);
      if (!a) continue;
      const st = (a.current_status || a.status || 'idle').toLowerCase();
      if (st !== 'idle') counts[id].active++;
    }
  }
  return counts;
}
