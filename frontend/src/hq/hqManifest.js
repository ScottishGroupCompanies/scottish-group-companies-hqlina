/**
 * hqManifest.js — Phase H canonical AI Headquarters room definitions.
 *
 * Hotspot coordinates are NORMALIZED (0–100% of image dimensions).
 * x: percentage from left edge of the image
 * y: percentage from top edge of the image
 * w, h: percentage width/height of the clickable zone
 *
 * Source image: /public/hq-scenes/full-hq/headquarters.webp
 * Native resolution: 2752 × 1536 px (aspect ratio 1.792:1)
 *
 * Coordinates calibrated against the isometric layout visual analysis.
 * Agent IDs map to real backend profile_id values from /api/hq/snapshot.
 */

export const HQ_IMAGE = {
  webp: '/hq-scenes/full-hq/headquarters.webp',
  png:  '/hq-scenes/full-hq/headquarters.png',
  aspectRatio: 2752 / 1536,  // 1.7917
  nativeWidth: 2752,
  nativeHeight: 1536,
};

export const DEPARTMENTS = {
  director: {
    id:       'director',
    label:    'Director Office',
    icon:     '🏛',
    color:    '#f59e0b',
    agentIds: ['sgc-director'],
    stages:   [],
    // Normalized hotspot: center x%, y%, width%, height%
    hotspot:  { cx: 14, cy: 56, w: 16, h: 18 },
    description: 'Strategic oversight and orchestration',
  },
  research: {
    id:       'research',
    label:    'Research & SEO',
    icon:     '🔍',
    color:    '#3b82f6',
    agentIds: ['content-seo', 'ssg-classes'],
    stages:   ['keyword-research', 'topic-strategy', 'seo-research'],
    hotspot:  { cx: 38, cy: 18, w: 20, h: 16 },
    description: 'Data analysis, SEO research, keyword discovery',
  },
  writing: {
    id:       'writing',
    label:    'Writing Studio',
    icon:     '✍️',
    color:    '#8b5cf6',
    agentIds: ['ssg-brand-lead', 'ssg-classes', 'ssg-church-restoration'],
    stages:   ['blog-writing', 'content-editing', 'drafting'],
    hotspot:  { cx: 45, cy: 73, w: 20, h: 16 },
    description: 'Content creation, copywriting, editorial',
  },
  image_studio: {
    id:       'image_studio',
    label:    'Image Studio',
    icon:     '🎨',
    color:    '#ec4899',
    agentIds: ['swt-brand-lead', 'shi-brand-lead'],
    stages:   ['image-generation', 'image-editing'],
    hotspot:  { cx: 77, cy: 45, w: 18, h: 16 },
    description: 'Image generation, visual production',
  },
  qa: {
    id:       'qa',
    label:    'QA Review',
    icon:     '✅',
    color:    '#10b981',
    agentIds: ['qa-controller'],
    stages:   ['seo-qa', 'editorial-qa', 'review', 'quality-check'],
    hotspot:  { cx: 55, cy: 88, w: 16, h: 12 },
    description: 'Quality assurance, review, validation',
  },
  approval: {
    id:       'approval',
    label:    'Approval Room',
    icon:     '🔔',
    color:    '#f59e0b',
    agentIds: [],  // populated from /api/approvals
    stages:   ['waiting_approval', 'needs_approval'],
    hotspot:  { cx: 20, cy: 83, w: 16, h: 12 },
    description: 'Human review, approval queue',
  },
  publishing: {
    id:       'publishing',
    label:    'Publishing',
    icon:     '🚀',
    color:    '#22c55e',
    agentIds: ['picture-framing-brand-lead'],
    stages:   ['publishing', 'published', 'delivery'],
    hotspot:  { cx: 88, cy: 75, w: 12, h: 14 },
    description: 'Final publish, delivery, output',
  },
  operations: {
    id:       'operations',
    label:    'Operations',
    icon:     '⚙',
    color:    '#64748b',
    agentIds: ['web-builder'],
    stages:   ['automation', 'deployment', 'maintenance'],
    hotspot:  { cx: 53, cy: 42, w: 18, h: 14 },
    description: 'Automations, scheduled workflows, infrastructure',
  },
  troubleshooting: {
    id:       'troubleshooting',
    label:    'Troubleshooting',
    icon:     '🔧',
    color:    '#ef4444',
    agentIds: [],
    stages:   ['blocked', 'failed', 'error'],
    hotspot:  { cx: 90, cy: 40, w: 10, h: 12 },
    description: 'Blocked tasks, errors, incident response',
  },
};

// Ordered for workflow strip display
export const DEPT_ORDER = [
  'director', 'research', 'writing', 'image_studio',
  'qa', 'approval', 'publishing', 'operations', 'troubleshooting',
];

/**
 * Map a normalized agent status + stage to a department room state.
 * Returns: 'idle' | 'working' | 'waiting' | 'attention' | 'blocked'
 */
export function deptStateFromAgents(deptId, agents, approvals, tasks) {
  const dept = DEPARTMENTS[deptId];
  if (!dept) return 'idle';

  // Check approval room separately
  if (deptId === 'approval') {
    return (approvals?.length ?? 0) > 0 ? 'waiting' : 'idle';
  }

  // Check if any agent assigned to this dept is active
  const deptAgents = agents.filter(a =>
    dept.agentIds.includes(a.id || a.profile_id)
  );
  if (deptAgents.some(a => (a.current_status || a.status || '').toUpperCase() === 'BLOCKED'))
    return 'blocked';
  if (deptAgents.some(a => (a.current_status || a.status || '').toUpperCase() === 'WORKING'))
    return 'working';
  if (deptAgents.some(a => (a.current_status || a.status || '').toUpperCase() === 'NEEDS_APPROVAL'))
    return 'waiting';

  // Check tasks assigned to this dept
  const deptTasks = (tasks || []).filter(t => {
    const stage = (t.stage || t.current_stage || '').toLowerCase();
    const type  = (t.type  || t.task_type   || '').toLowerCase();
    return dept.stages.some(s => stage.includes(s) || type.includes(s));
  });
  if (deptTasks.some(t => ['running', 'working'].includes(t.status)))
    return 'working';

  return 'idle';
}

/** Visual config per room state */
export const STATE_CONFIG = {
  idle:     { glow: 'rgba(100,116,139,.2)',  pulse: false, ring: '#334155',  label: 'Idle' },
  working:  { glow: 'rgba(34,197,94,.5)',    pulse: true,  ring: '#22c55e',  label: 'Active' },
  waiting:  { glow: 'rgba(245,158,11,.5)',   pulse: true,  ring: '#f59e0b',  label: 'Waiting' },
  attention:{ glow: 'rgba(239,68,68,.4)',    pulse: true,  ring: '#ef4444',  label: 'Needs Attention' },
  blocked:  { glow: 'rgba(239,68,68,.55)',   pulse: true,  ring: '#ef4444',  label: 'Blocked' },
};
