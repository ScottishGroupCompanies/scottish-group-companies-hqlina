/**
 * stationMap.js — Maps agents to home stations and routes task types to target stations.
 *
 * Every primary agent has:
 *   - homeStation: {gx, gy} — where they sit when idle
 *   - color: identity halo color (from backend config)
 *   - initials: 2-char label
 *
 * Task routing:
 *   Given a task type or workflow stage, return the correct station {gx, gy}.
 */

/** Primary agent home stations on the iso grid */
export const AGENT_HOME = {
  'sgc-director':              { gx: 2,  gy: 1,  label: 'Director',    initials: 'SD', color: '#10b981' },
  'ssg-brand-lead':            { gx: 7,  gy: 1,  label: 'SSG Brand',   initials: 'SB', color: '#0ea5e9' },
  'ssg-classes':               { gx: 7,  gy: 0,  label: 'SSG Classes', initials: 'SC', color: '#6366f1' },
  'ssg-church-restoration':    { gx: 8,  gy: 1,  label: 'Church',      initials: 'CR', color: '#84cc16' },
  'swt-brand-lead':            { gx: 12, gy: 0,  label: 'Window Film', initials: 'WF', color: '#06b6d4' },
  'shi-brand-lead':            { gx: 12, gy: 1,  label: 'Home Impr.',  initials: 'HI', color: '#8b5cf6' },
  'picture-framing-brand-lead':{ gx: 17, gy: 1,  label: 'PFW',         initials: 'PF', color: '#9333ea' },
  'web-builder':               { gx: 17, gy: 5,  label: 'Web Dev',     initials: 'WB', color: '#14b8a6' },
  'content-seo':               { gx: 6,  gy: 0,  label: 'SEO Content', initials: 'CS', color: '#f59e0b' },
  'qa-controller':             { gx: 10, gy: 5,  label: 'QA Control',  initials: 'QA', color: '#ef4444' },
};

/** Pipeline worker home stations */
export const WORKER_HOME = {
  'ssg-classes-keyword-research':   { gx: 5,  gy: 0,  initials: '🔍', color: '#3b82f6' },
  'ssg-classes-content-strategist': { gx: 6,  gy: 1,  initials: '📋', color: '#8b5cf6' },
  'ssg-classes-blog-writer':        { gx: 11, gy: 0,  initials: '✍', color: '#6366f1' },
  'ssg-classes-hero-image':         { gx: 15, gy: 2,  initials: '🎨', color: '#a855f7' },
  'ssg-classes-seo-qa':             { gx: 9,  gy: 5,  initials: '🔎', color: '#f59e0b' },
  'ssg-classes-editorial-qa':       { gx: 10, gy: 5,  initials: '📝', color: '#f59e0b' },
  'ssg-classes-blog-publisher':     { gx: 7,  gy: 8,  initials: '🚀', color: '#10b981' },
  'ssg-classes-reporting':          { gx: 8,  gy: 9,  initials: '📊', color: '#64748b' },
  'pfwks-seo-creator':              { gx: 13, gy: 0,  initials: '✍', color: '#9333ea' },
  'pfwks-hero-generator':           { gx: 16, gy: 2,  initials: '🎨', color: '#ec4899' },
  'pfwks-fb-poster':                { gx: 7,  gy: 9,  initials: '📘', color: '#1877f2' },
  'pfwks-ig-poster':                { gx: 8,  gy: 8,  initials: '📸', color: '#e1306c' },
  'pfwks-pin-poster':               { gx: 9,  gy: 8,  initials: '📌', color: '#e60023' },
  'pfwks-video-producer':           { gx: 6,  gy: 5,  initials: '🎬', color: '#8b5cf6' },
};

/** Named stations for task routing (independent of who uses them) */
export const NAMED_STATIONS = {
  research_1:    { gx: 5,  gy: 0 },
  research_2:    { gx: 6,  gy: 1 },
  strategy:      { gx: 7,  gy: 1 },
  writing_1:     { gx: 11, gy: 0 },
  writing_2:     { gx: 13, gy: 0 },
  image_studio:  { gx: 16, gy: 2 },
  qa_1:          { gx: 9,  gy: 5 },
  qa_2:          { gx: 10, gy: 5 },
  approval:      { gx: 2,  gy: 8 },
  publishing:    { gx: 7,  gy: 8 },
  deliverables:  { gx: 12, gy: 8 },
  web_dev:       { gx: 6,  gy: 5 },
  server:        { gx: 17, gy: 5 },
  troubleshoot:  { gx: 3,  gy: 6 },
  collab:        { gx: 6,  gy: 4 },
  director:      { gx: 2,  gy: 1 },
};

/**
 * Given a backend agent status, task type, or workflow stage,
 * return the target station {gx, gy} for that agent to walk to.
 * Returns null = stay at home station.
 */
export function resolveTargetStation(agentId, status, stage, taskType) {
  const s = (status || '').toLowerCase();
  const stg = (stage || '').toLowerCase();
  const tt = (taskType || '').toLowerCase();

  // Blocked → troubleshoot corner
  if (s === 'blocked' || s === 'failed') return NAMED_STATIONS.troubleshoot;

  // Waiting for approval → approval room
  if (s === 'waiting_approval' || stg.includes('approval') || stg.includes('manual publish'))
    return NAMED_STATIONS.approval;

  // Working — route by stage or task type
  if (s === 'working') {
    if (stg.includes('keyword') || tt.includes('keyword') || tt.includes('research'))
      return NAMED_STATIONS.research_1;
    if (stg.includes('strategy') || stg.includes('brief') || tt.includes('strategy'))
      return NAMED_STATIONS.strategy;
    if (stg.includes('writ') || tt.includes('blog') || tt.includes('writing'))
      return NAMED_STATIONS.writing_1;
    if (stg.includes('image') || stg.includes('higgsfield') || tt.includes('image'))
      return NAMED_STATIONS.image_studio;
    if (stg.includes('seo qa') || stg.includes('editorial') || stg.includes('qa'))
      return NAMED_STATIONS.qa_1;
    if (stg.includes('publish') || tt.includes('publish'))
      return NAMED_STATIONS.publishing;
    if (tt.includes('web') || tt.includes('build') || tt.includes('deploy'))
      return NAMED_STATIONS.web_dev;
    if (tt.includes('report') || tt.includes('analysis'))
      return NAMED_STATIONS.qa_2;
    // Generic working → collab table
    return NAMED_STATIONS.collab;
  }

  // Scheduled → stay home
  return null;
}
