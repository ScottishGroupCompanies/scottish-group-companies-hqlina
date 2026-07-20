/**
 * stationMap.js — Agent home positions and task→zone routing.
 * All coordinates match the new 16×10 floorPlan.js grid.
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

/** Named target stations for task routing */
export const NAMED_STATIONS = {
  research:      { gx: 2,  gy: 1  },
  strategy:      { gx: 3,  gy: 1  },
  writing:       { gx: 5,  gy: 1  },
  image_studio:  { gx: 7,  gy: 1  },
  qa_seo:        { gx: 11, gy: 1  },
  qa_editorial:  { gx: 12, gy: 1  },
  approval:      { gx: 12, gy: 5  },
  publishing:    { gx: 14, gy: 1  },
  deliverables:  { gx: 15, gy: 2  },
  web_dev:       { gx: 9,  gy: 1  },
  collab:        { gx: 3,  gy: 4  },
  troubleshoot:  { gx: 8,  gy: 5  },
  director:      { gx: 1,  gy: 1  },
  pfw_writing:   { gx: 0,  gy: 5  },
  pfw_social:    { gx: 2,  gy: 5  },
  server:        { gx: 1,  gy: 8  },
};

/**
 * Given agent status + task details, return target station.
 * Returns null = stay at home station.
 */
export function resolveTargetStation(agentId, status, stage, taskType) {
  const s   = (status   || '').toLowerCase().replace(' ','_');
  const stg = (stage    || '').toLowerCase();
  const tt  = (taskType || '').toLowerCase();

  if (s === 'blocked' || s === 'failed')           return NAMED_STATIONS.troubleshoot;
  if (s === 'waiting_approval' || s === 'needs_approval'
      || stg.includes('approval') || stg.includes('manual publish'))
                                                   return NAMED_STATIONS.approval;

  if (s === 'working' || s === 'active') {
    if (stg.includes('keyword') || tt.includes('keyword') || tt.includes('research'))
      return NAMED_STATIONS.research;
    if (stg.includes('strateg') || tt.includes('strateg') || tt.includes('brief'))
      return NAMED_STATIONS.strategy;
    if (stg.includes('writ')   || tt.includes('blog')   || tt.includes('writ'))
      return NAMED_STATIONS.writing;
    if (stg.includes('image')  || stg.includes('higgsfield') || tt.includes('image'))
      return NAMED_STATIONS.image_studio;
    if (stg.includes('seo qa') || tt.includes('seo qa'))
      return NAMED_STATIONS.qa_seo;
    if (stg.includes('editorial') || stg.includes('qa'))
      return NAMED_STATIONS.qa_editorial;
    if (stg.includes('publish') || tt.includes('publish'))
      return NAMED_STATIONS.publishing;
    if (tt.includes('web') || tt.includes('build') || tt.includes('deploy'))
      return NAMED_STATIONS.web_dev;
    if (tt.includes('report') || tt.includes('deliverable'))
      return NAMED_STATIONS.deliverables;
    if (tt.includes('social') || tt.includes('facebook') || tt.includes('instagram'))
      return NAMED_STATIONS.pfw_social;
    return NAMED_STATIONS.collab;
  }

  return null; // idle/scheduled → home station
}
