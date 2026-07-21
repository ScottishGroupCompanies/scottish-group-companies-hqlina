/**
 * stationMap.js — Agent home positions, task→zone routing, slot spread.
 * All coordinates match the 16×9 floorPlan.js grid.
 */

/** Primary agent home stations */
export const AGENT_HOME = {
  'sgc-director':              { gx: 1,  gy: 1,  label: 'Director',    initials: 'SD', color: '#10b981' },
  'ssg-brand-lead':            { gx: 3,  gy: 0,  label: 'SSG Brand',   initials: 'SB', color: '#0ea5e9' },
  'ssg-classes':               { gx: 4,  gy: 1,  label: 'SSG Classes', initials: 'SC', color: '#6366f1' },
  'ssg-church-restoration':    { gx: 3,  gy: 1,  label: 'Church',      initials: 'CR', color: '#84cc16' },
  'swt-brand-lead':            { gx: 5,  gy: 0,  label: 'Window Film', initials: 'WF', color: '#06b6d4' },
  'shi-brand-lead':            { gx: 6,  gy: 1,  label: 'Home Impr.',  initials: 'HI', color: '#8b5cf6' },
  'picture-framing-brand-lead':{ gx: 1,  gy: 5,  label: 'PFW Lead',    initials: 'PF', color: '#9333ea' },
  'web-builder':               { gx: 9,  gy: 0,  label: 'Web Dev',     initials: 'WB', color: '#14b8a6' },
  'content-seo':               { gx: 2,  gy: 0,  label: 'SEO Content', initials: 'CS', color: '#f59e0b' },
  'qa-controller':             { gx: 11, gy: 0,  label: 'QA Control',  initials: 'QA', color: '#ef4444' },
};

/** Pipeline worker homes */
export const WORKER_HOME = {
  'ssg-classes-keyword-research':   { gx: 2,  gy: 1,  initials: '🔍', color: '#3b82f6', label: 'Keyword Research' },
  'ssg-classes-content-strategist': { gx: 3,  gy: 1,  initials: '📋', color: '#8b5cf6', label: 'Content Strategy' },
  'ssg-classes-blog-writer':        { gx: 5,  gy: 1,  initials: '✍',  color: '#6366f1', label: 'Blog Writer'      },
  'ssg-classes-hero-image':         { gx: 7,  gy: 1,  initials: '🎨', color: '#a855f7', label: 'Hero Image'       },
  'ssg-classes-seo-qa':             { gx: 11, gy: 1,  initials: '🔎', color: '#f59e0b', label: 'SEO QA'           },
  'ssg-classes-editorial-qa':       { gx: 12, gy: 1,  initials: '📝', color: '#f97316', label: 'Editorial QA'     },
  'ssg-classes-blog-publisher':     { gx: 14, gy: 1,  initials: '🚀', color: '#10b981', label: 'Publisher'        },
  'ssg-classes-reporting':          { gx: 15, gy: 1,  initials: '📊', color: '#64748b', label: 'Reporting'        },
  'pfwks-seo-creator':              { gx: 0,  gy: 5,  initials: '✍',  color: '#9333ea', label: 'PFW Writer'       },
  'pfwks-hero-generator':           { gx: 1,  gy: 5,  initials: '🎨', color: '#ec4899', label: 'PFW Image'        },
  'pfwks-fb-poster':                { gx: 2,  gy: 5,  initials: '📘', color: '#1877f2', label: 'Facebook'         },
  'pfwks-ig-poster':                { gx: 3,  gy: 5,  initials: '📸', color: '#e1306c', label: 'Instagram'        },
  'pfwks-pin-poster':               { gx: 0,  gy: 6,  initials: '📌', color: '#e60023', label: 'Pinterest'        },
  'pfwks-video-producer':           { gx: 5,  gy: 5,  initials: '🎬', color: '#8b5cf6', label: 'Video'            },
};

/**
 * STATION_SLOTS — ordered list of actual tile positions per station.
 * Multiple agents targeting the same station walk to different desks,
 * preventing clustering on one tile. Slot 0 is the "primary" position.
 */
export const STATION_SLOTS = {
  research:      [{gx:2,gy:1},{gx:3,gy:0},{gx:2,gy:0},{gx:4,gy:0}],
  strategy:      [{gx:3,gy:1},{gx:3,gy:0}],
  writing:       [{gx:5,gy:1},{gx:5,gy:0},{gx:6,gy:0}],
  image_studio:  [{gx:7,gy:0},{gx:7,gy:1}],
  qa_seo:        [{gx:11,gy:0},{gx:11,gy:1}],
  qa_editorial:  [{gx:12,gy:0},{gx:12,gy:1}],
  approval:      [{gx:12,gy:5},{gx:11,gy:4},{gx:11,gy:5},{gx:10,gy:5}],
  publishing:    [{gx:14,gy:1},{gx:14,gy:0},{gx:14,gy:4}],
  deliverables:  [{gx:15,gy:2},{gx:15,gy:1}],
  web_dev:       [{gx:9,gy:0},{gx:9,gy:1},{gx:10,gy:0}],
  collab:        [{gx:3,gy:4},{gx:2,gy:4},{gx:4,gy:4},{gx:5,gy:4}],
  troubleshoot:  [{gx:8,gy:5},{gx:9,gy:5},{gx:8,gy:4},{gx:9,gy:4}],
  director:      [{gx:1,gy:1},{gx:0,gy:2}],
  pfw_writing:   [{gx:0,gy:5},{gx:1,gy:5},{gx:2,gy:5}],
  pfw_social:    [{gx:2,gy:5},{gx:3,gy:5},{gx:4,gy:5}],
  server:        [{gx:1,gy:8},{gx:0,gy:8},{gx:3,gy:8}],
};

/** Default named target (first slot) — kept for backward compat */
export const NAMED_STATIONS = Object.fromEntries(
  Object.entries(STATION_SLOTS).map(([k, slots]) => [k, slots[0]])
);

/**
 * Resolve target station key + default position from agent state.
 * Returns { key: string, gx, gy } or null (idle → home).
 */
export function resolveTargetInfo(agentId, status, stage, taskType) {
  const s   = (status   || '').toLowerCase().replace(' ','_');
  const stg = (stage    || '').toLowerCase();
  const tt  = (taskType || '').toLowerCase();

  let key = null;

  if (s === 'blocked' || s === 'failed')                                           key = 'troubleshoot';
  else if (s === 'waiting_approval' || s === 'needs_approval'
      || stg.includes('approval') || stg.includes('manual publish'))               key = 'approval';
  else if (s === 'working' || s === 'active') {
    if      (stg.includes('keyword') || tt.includes('keyword') || tt.includes('research')) key = 'research';
    else if (stg.includes('strateg') || tt.includes('strateg') || tt.includes('brief'))    key = 'strategy';
    else if (stg.includes('writ')    || tt.includes('blog')    || tt.includes('writ'))     key = 'writing';
    else if (stg.includes('image')   || stg.includes('higgsfield') || tt.includes('image'))key = 'image_studio';
    else if (stg.includes('seo qa')  || tt.includes('seo qa'))                             key = 'qa_seo';
    else if (stg.includes('editorial') || stg.includes('qa'))                              key = 'qa_editorial';
    else if (stg.includes('publish') || tt.includes('publish'))                            key = 'publishing';
    else if (tt.includes('web') || tt.includes('build') || tt.includes('deploy'))          key = 'web_dev';
    else if (tt.includes('report') || tt.includes('deliverable'))                          key = 'deliverables';
    else if (tt.includes('social') || tt.includes('facebook') || tt.includes('instagram')) key = 'pfw_social';
    else                                                                                    key = 'collab';
  }

  if (!key) return null;
  const pos = STATION_SLOTS[key]?.[0] || NAMED_STATIONS[key];
  return pos ? { key, ...pos } : null;
}

/** Legacy shim used by existing code */
export function resolveTargetStation(agentId, status, stage, taskType) {
  const info = resolveTargetInfo(agentId, status, stage, taskType);
  return info ? { gx: info.gx, gy: info.gy } : null;
}
