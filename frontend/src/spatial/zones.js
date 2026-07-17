/**
 * Zone definitions for the modernized spatial HQ.
 * Each zone has a logical position in the office floor (0..1 normalized),
 * color, and the company name that owns it.
 */
export const ZONES = [
  { id: 'sgc-director',  label: 'Director',            company: 'Scottish Group Companies',  cx: 0.50, cy: 0.18, w: 0.22, h: 0.18, color: '#2E6B30' },
  { id: 'ssg-brand',     label: 'Stained Glass',       company: 'Scottish Stained Glass',     cx: 0.18, cy: 0.18, w: 0.18, h: 0.16, color: '#7B4F9E' },
  { id: 'cr',            label: 'Church Restoration',  company: 'Scottish Stained Glass',     cx: 0.18, cy: 0.42, w: 0.18, h: 0.14, color: '#8B6914' },
  { id: 'ssg-classes',   label: 'Classes',             company: 'Scottish Stained Glass',     cx: 0.18, cy: 0.62, w: 0.18, h: 0.14, color: '#a855f7' },
  { id: 'swt',           label: 'Window Tinting',      company: 'Scottish Window Tinting',    cx: 0.82, cy: 0.20, w: 0.18, h: 0.16, color: '#0369A1' },
  { id: 'shi',           label: 'Home Improvements',   company: 'Scottish Home Improvements', cx: 0.82, cy: 0.42, w: 0.18, h: 0.14, color: '#B45309' },
  { id: 'pfw',           label: 'Picture Framing',     company: 'Picture Framing Workshop',   cx: 0.82, cy: 0.64, w: 0.18, h: 0.16, color: '#BE185D' },
  { id: 'web',           label: 'Web Dev',             company: 'Shared Operations',          cx: 0.34, cy: 0.78, w: 0.16, h: 0.14, color: '#1D4ED8' },
  { id: 'seo',           label: 'SEO & Research',      company: 'Shared Operations',          cx: 0.50, cy: 0.78, w: 0.16, h: 0.14, color: '#7c3aed' },
  { id: 'qa',            label: 'Quality Control',     company: 'Shared Operations',          cx: 0.66, cy: 0.78, w: 0.16, h: 0.14, color: '#0e7490' },
  { id: 'approval',      label: 'Approval Desk',       company: 'Shared Operations',          cx: 0.50, cy: 0.46, w: 0.22, h: 0.16, color: '#f59e0b' },
  { id: 'delivery',      label: 'Delivery & Publishing', company: 'Shared Operations',       cx: 0.50, cy: 0.62, w: 0.22, h: 0.12, color: '#10b981' },
  { id: 'troubleshooting', label: 'Troubleshooting',   company: 'Shared Operations',          cx: 0.50, cy: 0.30, w: 0.22, h: 0.10, color: '#ef4444' },
];

/** Map an agent profile_id to a zone id */
export function agentZoneId(profileId) {
  switch (profileId) {
    case 'sgc-director':                return 'sgc-director';
    case 'ssg-brand-lead':              return 'ssg-brand';
    case 'ssg-church-restoration':      return 'cr';
    case 'ssg-classes':                 return 'ssg-classes';
    case 'swt-brand-lead':              return 'swt';
    case 'shi-brand-lead':              return 'shi';
    case 'picture-framing-brand-lead':  return 'pfw';
    case 'web-builder':                 return 'web';
    case 'content-seo':                 return 'seo';
    case 'qa-controller':               return 'qa';
    /* PFW sub-agents all sit in the PFW room */
    case 'pfwks-seo-creator':
    case 'pfwks-hero-generator':
    case 'pfwks-fb-poster':
    case 'pfwks-ig-poster':
    case 'pfwks-pin-poster':
    case 'pfwks-video-producer':        return 'pfw';
    default:                            return 'approval';
  }
}

export function zoneById(id) {
  return ZONES.find(z => z.id === id);
}