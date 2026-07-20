/**
 * stations.js — ground truth for all seat positions in the HeroOfficeScene.
 *
 * Scene viewport: 1400 × 800 SVG units.
 *
 * Zone layout (left→right, top→bottom):
 *   Row A (y≈240–300):  Director | Content/SEO | Web Dev | QA | PFW Creative Pod
 *   Row B (y≈420–480):  Brand Row (5 agents)   | Kanban  | Publishing
 *   Row C (y≈600–660):  Meeting Table           | Server  | Troubleshooting
 *
 * Every agent has exactly ONE home seat. No two seats share the same (x,y).
 */

/* ── Station definitions (id, label, color, seats) ──────────────────── */

export const STATIONS = [
  {
    id: 'director',
    label: 'Director',
    sublabel: 'Orchestrator',
    color: '#2E6B30',
    seats: [
      { x: 130, y: 255 },
    ],
  },
  {
    id: 'content_seo',
    label: 'Content · SEO',
    sublabel: 'Research & writing',
    color: '#7c3aed',
    seats: [
      { x: 360, y: 248 },
      { x: 460, y: 248 },
    ],
  },
  {
    id: 'web_dev',
    label: 'Web Dev',
    sublabel: 'Implementation',
    color: '#1d4ed8',
    seats: [
      { x: 660, y: 252 },
    ],
  },
  {
    id: 'qa',
    label: 'QA Review',
    sublabel: 'Verification',
    color: '#dc2626',
    seats: [
      { x: 870, y: 248 },
    ],
  },
  {
    id: 'pfw_pod',
    label: 'Picture Framing',
    sublabel: 'Brand · Social · Video',
    color: '#be185d',
    seats: [
      { x: 1090, y: 220 },  // picture-framing-brand-lead
      { x: 1190, y: 220 },  // pfwks-seo-creator
      { x: 1090, y: 300 },  // pfwks-hero-generator
      { x: 1190, y: 300 },  // pfwks-video-producer
      { x: 1290, y: 220 },  // extra seat
      { x: 1290, y: 300 },  // extra seat
      { x: 1340, y: 258 },  // extra seat
    ],
  },
  {
    id: 'brand_row',
    label: 'Brand Row',
    sublabel: 'SWT · SHI · SSG · CR · Classes',
    color: '#a855f7',
    seats: [
      { x: 150, y: 470 },  // swt-brand-lead
      { x: 310, y: 470 },  // shi-brand-lead
      { x: 470, y: 470 },  // ssg-brand-lead
      { x: 630, y: 470 },  // ssg-church-restoration
      { x: 790, y: 470 },  // ssg-classes
    ],
  },
  {
    id: 'publishing',
    label: 'Publishing · Delivery',
    sublabel: 'FB · IG · Pinterest',
    color: '#10b981',
    seats: [
      { x: 1060, y: 470 },  // pfwks-fb-poster
      { x: 1180, y: 470 },  // pfwks-ig-poster
      { x: 1300, y: 470 },  // pfwks-pin-poster
    ],
  },
  {
    id: 'approval',
    label: 'Approval Desk',
    sublabel: 'Human review required',
    color: '#f59e0b',
    seats: [
      { x: 730, y: 620 },
    ],
  },
  {
    id: 'meeting',
    label: 'Collaboration',
    sublabel: 'Cross-team handoffs',
    color: '#475569',
    seats: [],
  },
  {
    id: 'kanban_wall',
    label: 'Kanban Wall',
    sublabel: 'Live task board',
    color: '#0f766e',
    seats: [],
  },
  {
    id: 'server_rack',
    label: 'Automation Rack',
    sublabel: 'Cron · Dispatch',
    color: '#334155',
    seats: [],
  },
  {
    id: 'troubleshoot',
    label: 'Troubleshooting',
    sublabel: 'Blocked · Failed',
    color: '#ef4444',
    seats: [
      { x: 1250, y: 630 },
    ],
  },
];

/* ── Static home station map ─────────────────────────────────────────── */

const HOME_MAP = {
  'sgc-director':               'director',
  'content-seo':                'content_seo',
  'web-builder':                'web_dev',
  'qa-controller':              'qa',
  'picture-framing-brand-lead': 'pfw_pod',
  'pfwks-seo-creator':          'pfw_pod',
  'pfwks-hero-generator':       'pfw_pod',
  'pfwks-video-producer':       'pfw_pod',
  'pfwks-fb-poster':            'publishing',
  'pfwks-ig-poster':            'publishing',
  'pfwks-pin-poster':           'publishing',
  'swt-brand-lead':             'brand_row',
  'shi-brand-lead':             'brand_row',
  'ssg-brand-lead':             'brand_row',
  'ssg-church-restoration':     'brand_row',
  'ssg-classes':                'brand_row',
};

/* ── Task-type → workstation override ───────────────────────────────── */

const TASK_TYPE_STATION = {
  'pfwks-seo-creator':    { blog_writing: 'content_seo', seo: 'content_seo', research: 'content_seo' },
  'content-seo':          { blog_writing: 'content_seo', seo: 'content_seo', research: 'content_seo' },
  'pfwks-fb-poster':      { social_post: 'publishing', publish: 'publishing' },
  'pfwks-ig-poster':      { social_post: 'publishing', publish: 'publishing' },
  'pfwks-pin-poster':     { social_post: 'publishing', publish: 'publishing' },
  'pfwks-hero-generator': { image_generation: 'pfw_pod', video_production: 'pfw_pod' },
  'pfwks-video-producer': { video_production: 'pfw_pod', image_generation: 'pfw_pod' },
  'qa-controller':        { qa_review: 'qa', general: 'qa' },
  'web-builder':          { website_update: 'web_dev', general: 'web_dev' },
  'sgc-director':         { general: 'director' },
};

/* ── Public helpers ──────────────────────────────────────────────────── */

export function agentStationId(profileId) {
  return HOME_MAP[profileId] || 'brand_row';
}

export function homeStation(profileId) {
  return HOME_MAP[profileId] || agentStationId(profileId);
}

export function stationById(id) {
  return STATIONS.find(s => s.id === id);
}

export function currentStationForTask(profileId, status, taskType) {
  const s = (status || 'IDLE').toUpperCase();
  if (s === 'BLOCKED')                                           return 'troubleshoot';
  if (s === 'FAILED')                                            return 'troubleshoot';
  if (s === 'NEEDS_APPROVAL' || s === 'KAREL_APPROVAL')         return 'approval';
  if (s === 'WORKING' && taskType) {
    const override = (TASK_TYPE_STATION[profileId] || {})[taskType];
    if (override) return override;
  }
  return homeStation(profileId);
}

export const STATION_LABELS = {
  director:     'Director',
  content_seo:  'Content & SEO',
  web_dev:      'Web Dev',
  qa:           'QA Review',
  pfw_pod:      'Picture Framing',
  brand_row:    'Brand Row',
  publishing:   'Publishing & Delivery',
  approval:     'Approval Desk',
  meeting:      'Collaboration Table',
  kanban_wall:  'Kanban Wall',
  server_rack:  'Automation Rack',
  troubleshoot: 'Troubleshooting',
};
