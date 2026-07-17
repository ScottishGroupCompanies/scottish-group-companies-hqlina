/**
 * Station positions for the miniature office scene.
 * Coordinates are in scene pixels (1280×720 canvas, axonometric).
 *
 * Each station has:
 *   id, label, x/y (top-down screen pos for the station desk centre),
 *   seats: [{ x, y, facing }]   (where an agent character stands/sits)
 *
 * `facing`: one of 'N','S','E','W' (the side their monitor faces, for screen glow).
 */

export const STATIONS = [
  {
    id: 'director',
    label: 'Director',
    sublabel: 'Orchestrator',
    x: 230, y: 220,
    color: '#2E6B30',
    accent: '#1f5022',
    seats: [{ x: 230, y: 215, facing: 'N' }],
  },
  {
    id: 'content_seo',
    label: 'Content & SEO',
    sublabel: 'Brand team',
    x: 470, y: 200,
    color: '#7c3aed',
    accent: '#5b21b6',
    seats: [{ x: 470, y: 195, facing: 'N' }],
  },
  {
    id: 'web_dev',
    label: 'Web Dev',
    sublabel: 'Implementation',
    x: 720, y: 220,
    color: '#1d4ed8',
    accent: '#1e3a8a',
    seats: [{ x: 720, y: 215, facing: 'N' }],
  },
  {
    id: 'approval',
    label: 'Approval Desk',
    sublabel: 'Human review',
    x: 990, y: 220,
    color: '#f59e0b',
    accent: '#b45309',
    seats: [{ x: 990, y: 215, facing: 'N' }],
  },
  {
    id: 'pfw_pod',
    label: 'Picture Framing',
    sublabel: 'Brand · Social · Video',
    x: 1080, y: 470,
    color: '#be185d',
    accent: '#9d174d',
    seats: [
      { x: 1000, y: 470, facing: 'N' },
      { x: 1080, y: 470, facing: 'N' },
      { x: 1160, y: 470, facing: 'N' },
      { x: 1080, y: 510, facing: 'N' },
      { x: 1000, y: 510, facing: 'N' },
      { x: 1160, y: 510, facing: 'N' },
      { x: 1080, y: 440, facing: 'N' },
    ],
  },
  {
    id: 'qa',
    label: 'QA Review',
    sublabel: 'Verification',
    x: 820, y: 470,
    color: '#0e7490',
    accent: '#155e75',
    seats: [{ x: 820, y: 465, facing: 'N' }],
  },
  {
    id: 'publishing',
    label: 'Publishing',
    sublabel: 'Delivery',
    x: 560, y: 470,
    color: '#10b981',
    accent: '#047857',
    seats: [{ x: 560, y: 465, facing: 'N' }],
  },
  {
    id: 'window_film',
    label: 'Window Film',
    sublabel: 'SWT',
    x: 250, y: 470,
    color: '#0369a1',
    accent: '#075985',
    seats: [{ x: 250, y: 465, facing: 'N' }],
  },
  {
    id: 'home_improvements',
    label: 'Home Improvements',
    sublabel: 'SHI',
    x: 380, y: 470,
    color: '#b45309',
    accent: '#92400e',
    seats: [{ x: 380, y: 465, facing: 'N' }],
  },
  {
    id: 'ssg_studio',
    label: 'Stained Glass Studio',
    sublabel: 'SSG · CR · Classes',
    x: 150, y: 600,
    color: '#a855f7',
    accent: '#7e22ce',
    seats: [
      { x: 100, y: 595, facing: 'N' },
      { x: 175, y: 595, facing: 'N' },
      { x: 250, y: 595, facing: 'N' },
    ],
  },
  {
    id: 'automation_rack',
    label: 'Automation / Server Rack',
    sublabel: 'Cron jobs',
    x: 720, y: 600,
    color: '#475569',
    accent: '#334155',
    seats: [],   // no human agent — servers run themselves
  },
  {
    id: 'kanban_wall',
    label: 'Kanban Wall',
    sublabel: 'Status board',
    x: 990, y: 600,
    color: '#0f766e',
    accent: '#115e59',
    seats: [],
  },
];

/** Map agent profile_id → station id (matches the seats list) */
export function agentStationId(profileId) {
  switch (profileId) {
    case 'sgc-director':               return 'director';
    case 'content-seo':                return 'content_seo';
    case 'web-builder':                return 'web_dev';
    case 'qa-controller':              return 'qa';
    case 'picture-framing-brand-lead': return 'pfw_pod';
    case 'pfwks-seo-creator':          return 'pfw_pod';
    case 'pfwks-hero-generator':       return 'pfw_pod';
    case 'pfwks-fb-poster':            return 'pfw_pod';
    case 'pfwks-ig-poster':            return 'pfw_pod';
    case 'pfwks-pin-poster':           return 'pfw_pod';
    case 'pfwks-video-producer':       return 'pfw_pod';
    case 'swt-brand-lead':             return 'window_film';
    case 'shi-brand-lead':             return 'home_improvements';
    case 'ssg-brand-lead':             return 'ssg_studio';
    case 'ssg-church-restoration':     return 'ssg_studio';
    case 'ssg-classes':                return 'ssg_studio';
    default:                            return 'approval';
  }
}

export function stationById(id) {
  return STATIONS.find(s => s.id === id);
}