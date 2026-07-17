/**
 * Stations for the new unified Hero Office Scene.
 * Fewer, larger stations — one continuous floor, no boxed zones.
 *
 * Brand Row: a single back-wall cluster with three small sign+desk combos
 * (Window Film, Home Improvements, Stained Glass trio). One tight layout,
 * not three big rooms.
 */

export const STATIONS = [
  {
    id: 'director',
    label: 'Director',
    sublabel: 'Orchestrator',
    color: '#2E6B30',
    seats: [{ x: 220, y: 200, facing: 'N' }],
  },
  {
    id: 'content_seo',
    label: 'Content · SEO',
    sublabel: 'Brand team',
    color: '#7c3aed',
    seats: [
      { x: 420, y: 195, facing: 'N' },
      { x: 510, y: 195, facing: 'N' },
    ],
  },
  {
    id: 'web_dev',
    label: 'Web Dev',
    sublabel: 'Implementation',
    color: '#1d4ed8',
    seats: [{ x: 680, y: 200, facing: 'N' }],
  },
  {
    id: 'meeting',
    label: 'Collaboration Table',
    sublabel: 'Human handoffs',
    color: '#475569',
    seats: [],   // no agent — humans use this
  },
  {
    id: 'approval',
    label: 'Approval Desk',
    sublabel: 'Human review',
    color: '#f59e0b',
    seats: [],   // approval comes from a human
  },
  {
    id: 'qa',
    label: 'QA',
    sublabel: 'Verification',
    color: '#0e7490',
    seats: [{ x: 880, y: 200, facing: 'N' }],
  },
  {
    id: 'pfw_pod',
    label: 'Picture Framing Workshop',
    sublabel: 'Brand · Social · Video',
    color: '#be185d',
    seats: [
      { x: 1010, y: 175, facing: 'N' },
      { x: 1100, y: 175, facing: 'N' },
      { x: 1010, y: 245, facing: 'N' },
      { x: 1100, y: 245, facing: 'N' },
      { x: 1055, y: 210, facing: 'N' }, // team lead center
      { x: 1150, y: 175, facing: 'N' },
      { x: 1150, y: 245, facing: 'N' },
    ],
  },
  {
    id: 'publishing',
    label: 'Publishing · Delivery',
    sublabel: 'Cron jobs publish here',
    color: '#10b981',
    seats: [],   // automation, no agent
  },
  {
    id: 'kanban_wall',
    label: 'Kanban Wall',
    sublabel: 'Live status board',
    color: '#0f766e',
    seats: [],
  },
  {
    id: 'server_rack',
    label: 'Server Rack',
    sublabel: 'Cron jobs · agents',
    color: '#475569',
    seats: [],
  },
  {
    id: 'brand_row',
    label: 'Brand Row',
    sublabel: 'SWT · SHI · SSG · CR · Classes',
    color: '#a855f7',
    seats: [
      { x: 220, y: 470, facing: 'N' }, // SWT
      { x: 380, y: 470, facing: 'N' }, // SHI
      { x: 540, y: 470, facing: 'N' }, // SSG
      { x: 700, y: 470, facing: 'N' }, // Church Restoration
      { x: 860, y: 470, facing: 'N' }, // Classes
    ],
  },
];

const MAP = {
  'sgc-director':               'director',
  'content-seo':                'content_seo',
  'web-builder':                'web_dev',
  'qa-controller':              'qa',
  'picture-framing-brand-lead': 'pfw_pod',
  'pfwks-seo-creator':          'pfw_pod',
  'pfwks-hero-generator':       'pfw_pod',
  'pfwks-fb-poster':            'pfw_pod',
  'pfwks-ig-poster':            'pfw_pod',
  'pfwks-pin-poster':           'pfw_pod',
  'pfwks-video-producer':       'pfw_pod',
  'swt-brand-lead':             'brand_row',
  'shi-brand-lead':             'brand_row',
  'ssg-brand-lead':             'brand_row',
  'ssg-church-restoration':     'brand_row',
  'ssg-classes':                'brand_row',
};

export function agentStationId(profileId) {
  return MAP[profileId] || 'approval';
}

export function stationById(id) {
  return STATIONS.find(s => s.id === id);
}