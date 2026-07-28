/**
 * hqDataSource.js — Phase G data-access abstraction.
 *
 * The visual layer consumes one normalized HQViewModel.
 * It must not know which source is active.
 *
 * HQViewModel shape:
 * {
 *   mode,           // 'live' | 'demo' | 'offline'
 *   connStatus,     // 'live' | 'updating' | 'stale' | 'offline' | 'demo'
 *   lastUpdated,    // ISO string or null
 *   apiBase,        // string — for display only
 *   agents,         // normalized agent[]
 *   teams,          // team[]
 *   tasks,          // task[]
 *   approvals,      // approval[]
 *   deliverables,   // deliverable[]
 *   activity,       // event[]
 *   automations,    // automation[]
 *   counters,       // { working, needsApproval, blocked, total, ... }
 *   workflows,      // SSG blog pipeline workflows[]
 * }
 *
 * Normalized agent shape:
 * {
 *   id, displayName, role, status, currentTaskTitle,
 *   currentTaskType, currentStage, completedToday,
 *   lastActivity, color, isPrimary, teamId,
 * }
 */

import { taskToDept } from './taskDeptMap.js';
import { API_BASE, apiFetch } from '../utils/api.js';

// Strip raw filesystem paths from any string value before exposing to frontend
function sanitize(val) {
  if (typeof val !== 'string') return val;
  // Remove /tmp/*, /Users/*, ~/.hermes/*, /var/*, /home/* paths
  if (/^(?:\/tmp|\/Users|\/home|\/var\/|~\/)/.test(val)) return null;
  // Truncate lines that contain embedded paths (e.g. last_activity log lines)
  return val.replace(/\s*\|\s*\/(?:tmp|Users|home|var|root)\/\S+/g, '').trim() || null;
}

// ── Agent normalizer (raw backend → canonical shape) ────────────────────────
function normalizeAgent(raw, { teamId = null } = {}) {
  return {
    id:               raw.profile_id || raw.id || '',
    displayName:      raw.display_name || raw.displayName || raw.id || '',
    role:             raw.role || raw.division || '',
    status:           (raw.current_status || raw.status || 'idle').toLowerCase(),
    currentTaskTitle: raw.current_task_title || raw.currentTaskTitle || null,
    currentTaskType:  raw.current_task_type  || raw.currentTaskType  || null,
    currentStage:     raw.current_stage      || raw.currentStage     || null,
    completedToday:   raw.completed_tasks    || raw.completedToday   || 0,
    lastActivity:     sanitize(raw.last_activity || raw.lastActivity || null),
    color:            raw.color || '#4f46e5',
    isPrimary:        raw._is_primary !== false && !teamId,
    teamId,
    dept: taskToDept(
      raw.current_task_type  || '',
      raw.current_stage      || '',
      raw.current_status     || '',
    ),
  };
}

// ── Task normalizer ──────────────────────────────────────────────────────────
// Priority for department mapping:
// 1. explicit backend department_id
// 2. explicit workflow_stage or pipeline metadata
// 3. assigned-agent team prefix
// 4. task_type / category
// 5. unclassified (never defaults to publishing)
function resolveTaskDept(raw) {
  // Level 1: explicit backend field (future — when backend persists it)
  if (raw.department_id) return { dept: raw.department_id, source: 'explicit', confidence: 1.0 };

  // Level 2: pipeline/workflow stage
  const stage = (raw.current_stage || raw.workflow_stage || '').toLowerCase();
  if (stage) {
    const d = taskToDept('', stage, '');
    if (d !== 'unclassified') return { dept: d, source: 'pipeline', confidence: 0.9 };
  }

  // Level 3: agent/team prefix
  const assignee = (raw.assignee || '').toLowerCase();
  if (assignee.startsWith('ssg-classes-keyword'))  return { dept: 'research',     source: 'agent', confidence: 0.8 };
  if (assignee.startsWith('ssg-classes-blog-w'))   return { dept: 'writing',      source: 'agent', confidence: 0.8 };
  if (assignee.startsWith('ssg-classes-hero'))      return { dept: 'image_studio', source: 'agent', confidence: 0.8 };
  if (assignee.startsWith('ssg-classes-seo-qa') || assignee.startsWith('ssg-classes-editorial')) {
    return { dept: 'qa', source: 'agent', confidence: 0.8 };
  }
  if (assignee.startsWith('ssg-classes-blog-pub') || assignee.startsWith('pfwks-')) {
    return { dept: 'publishing', source: 'agent', confidence: 0.7 };
  }

  // Level 4: task_type / category
  const type = (raw.task_type || raw.type || '').toLowerCase();
  if (type && type !== 'general') {
    const d = taskToDept(type, '', '');
    if (d !== 'unclassified') return { dept: d, source: 'category', confidence: 0.7 };
  }

  // Level 5: unclassified — flag for review, never route to Publishing
  const reason = type === 'general' ? 'generic task_type=general' : `no mapping for type=${type}`;
  return { dept: 'unclassified', source: 'fallback', confidence: 0.0, reason };
}

function normalizeTask(raw) {
  const { dept, source, confidence, reason } = resolveTaskDept(raw);
  return {
    id:           raw.task_id || raw.id || '',
    title:        raw.title   || raw.task_type || '',
    assignee:     raw.assignee || '',
    status:       (raw.status || 'unknown').toLowerCase(),
    type:         raw.task_type   || '',
    stage:        raw.current_stage || raw.workflow_stage || '',
    createdAt:    raw.created_at  || null,
    updatedAt:    raw.updated_at  || null,
    // Enriched department mapping
    dept,
    departmentId:    dept,
    workflowStage:   raw.workflow_stage || raw.current_stage || null,
    assignedTeam:    raw.assigned_team  || null,
    mappingSource:   source,
    mappingConfidence: confidence,
    unclassifiedReason: reason || null,
  };
}

// ── Deliverable normalizer ───────────────────────────────────────────────────
function normalizeDeliverable(raw) {
  const url = raw.url || raw.public_url || raw.link || null;
  // Only expose https:// URLs — strip filesystem paths
  const safeUrl = url && /^https?:\/\//.test(url) ? url : null;
  const title = raw.title || raw.filename || '';
  return {
    id:       raw.output_id || raw.id || '',
    type:     raw.output_type || 'unknown',
    title:    sanitize(title) || title,          // strip embedded paths from title
    url:      safeUrl,
    status:   raw.status || '',
    agentId:  raw.agent_id || '',
    createdAt: raw.created_at || null,
    // internalPath omitted intentionally — never expose raw filesystem paths
  };
}

// ── Approval normalizer ──────────────────────────────────────────────────────
function normalizeApproval(raw) {
  return {
    id:         raw.id || raw.approval_id || '',
    title:      raw.title || raw.task_title || '',
    agentId:    raw.agent_id || raw.assignee || '',
    status:     raw.status || 'pending',
    requestedAt: raw.created_at || null,
    workflowId: raw.workflow_id || null,
    source:     raw._source || 'primary',
  };
}

// ── Build full normalized view model ─────────────────────────────────────────
function buildViewModel(mode, connStatus, lastUpdated, raw) {
  const { snapshot, teams, approvalData, activityData, workflows, countersData } = raw;

  // Primary agents (not team workers)
  const primaryAgents = (snapshot?.agents || [])
    .filter(a => a._is_primary !== false)
    .map(a => normalizeAgent(a));

  // Team workers (deduped — never counted as primary)
  const workers = [];
  for (const team of (teams?.teams || [])) {
    for (const w of (team.workers || [])) {
      workers.push(normalizeAgent(w, { teamId: team.id }));
    }
  }

  const allAgents = [...primaryAgents, ...workers];
  const summary   = snapshot?.summary || {};
  // Merge explicit counters endpoint if available (Phase G.4)
  const explicitCounters = countersData || {};

  return {
    mode,
    connStatus,
    lastUpdated,
    apiBase: API_BASE || '(same-origin)',
    agents:  allAgents,
    teams:   teams?.teams || [],
    tasks:   (snapshot?.tasks || []).map(normalizeTask),
    approvals: [
      ...(approvalData?.approvals || []).map(a => normalizeApproval({ ...a, _source: 'primary' })),
      // SSG blog pipeline workflows waiting approval
      ...(workflows || [])
        .filter(w => w.status === 'waiting_approval' || w.status === 'needs_approval')
        .map(w => normalizeApproval({
          id: w.workflow_id || w.id,
          title: w.title || w.article_title || 'SSG Blog Article',
          status: 'pending',
          workflow_id: w.workflow_id || w.id,
          _source: 'ssg-pipeline',
        })),
    ],
    deliverables: [
      ...[
        snapshot?.outputs?.latest_blog,
        snapshot?.outputs?.latest_facebook,
        snapshot?.outputs?.latest_instagram,
      ]
        .filter(Boolean)
        .map(o => normalizeDeliverable(o)),
    ],
    activity:    (activityData?.events || []),
    automations: snapshot?.cron_jobs || [],
    counters: {
      // Phase G.4: explicit separated counters — prefer /api/hq/counters data
      total:                explicitCounters.total_primary_agents ?? summary.primary_agents ?? primaryAgents.length,
      active_primary_agents: explicitCounters.active_primary_agents ?? summary.active_primary_agents ?? 0,
      nested_team_workers:  explicitCounters.nested_team_workers  ?? summary.pipeline_workers ?? workers.length,
      working:              explicitCounters.working    ?? summary.working       ?? 0,
      needsApproval:        explicitCounters.waiting_approval ?? summary.needsApproval ?? 0,
      blocked:              explicitCounters.blocked    ?? summary.blocked       ?? 0,
      failed:               summary.failed              ?? 0,
      completedToday:       summary.completedToday      ?? 0,
      lastSnapshot:         snapshot?.snapshot_mdt      || null,
    },
    workflows: workflows || [],
  };
}

// ════════════════════════════════════════════════════════════════════════════
// LIVE DATA SOURCE
// ════════════════════════════════════════════════════════════════════════════

export class LiveHQDataSource {
  constructor() {
    this._controllers = [];
  }

  _fetch(path, signal) {
    return apiFetch(path, { signal })
      .then(r => { if (!r.ok) throw new Error(`${r.status} ${r.url}`); return r.json(); });
  }

  async load() {
    const ctrl = new AbortController();
    this._controllers.push(ctrl);
    const sig = ctrl.signal;

    try {
      const [snapshot, teams, approvalData, activityData, workflowData, countersData] = await Promise.all([
        this._fetch('/hq/snapshot',  sig),
        this._fetch('/teams',        sig),
        this._fetch('/approvals',    sig),
        this._fetch('/activity?limit=20', sig),
        this._fetch('/ssg-blog-pipeline/workflows', sig).catch(() => ({ workflows: [] })),
        // Phase G.4: explicit separated counters (active_primary_agents, nested_team_workers)
        this._fetch('/hq/counters',  sig).catch(() => null),
      ]);
      
      // Connection status based on data freshness
      let connStatus = 'live';
      let dataAge = null;
      
      if (snapshot?.as_of) {
        const asOf = new Date(snapshot.as_of);
        const now = new Date();
        const ageMinutes = (now - asOf) / 1000 / 60;
        dataAge = ageMinutes;
        
        // Stale if > 2 hours old (crons run multiple times per day)
        if (ageMinutes > 120) {
          connStatus = 'stale';
        }
      } else if (snapshot?.data_source === 'static-fallback') {
        connStatus = 'connected';  // Static mode but available
      }
      
      const mode = snapshot?.data_source === 'live-kv' ? 'live' : 'static';
      const lastUpdated = snapshot?.as_of || new Date().toISOString();
      
      return buildViewModel(mode, connStatus, lastUpdated, {
        snapshot, teams, approvalData, activityData,
        workflows: workflowData?.workflows || [],
        countersData,
      });
    } catch (e) {
      if (e.name === 'AbortError') return null;  // cancelled — not an error
      throw e;
    } finally {
      this._controllers = this._controllers.filter(c => c !== ctrl);
    }
  }

  cancel() {
    this._controllers.forEach(c => c.abort());
    this._controllers = [];
  }
}

// ════════════════════════════════════════════════════════════════════════════
// DEMO DATA SOURCE  (deterministic, no backend required)
// ════════════════════════════════════════════════════════════════════════════

const DEMO_SNAPSHOT = {
  summary: { primary_agents: 10, working: 1, needsApproval: 0, blocked: 0, failed: 0, completedToday: 3 },
  agents: [
    { profile_id: 'sgc-director',    display_name: 'Scottish Group Director', current_status: 'IDLE',  color: '#6366f1', _is_primary: true },
    { profile_id: 'seo-content',     display_name: 'SEO & Content',          current_status: 'IDLE',  color: '#3b82f6', _is_primary: true },
    { profile_id: 'web-builder',     display_name: 'Web Builder',            current_status: 'IDLE',  color: '#8b5cf6', _is_primary: true },
    { profile_id: 'qa-controller',   display_name: 'Quality Control',        current_status: 'IDLE',  color: '#10b981', _is_primary: true },
    { profile_id: 'ssg-classes',     display_name: 'SSG Classes',            current_status: 'WORKING',
      current_task_title: 'SEO Blog Article', current_task_type: 'blog-writing',
      current_stage: 'keyword-research', color: '#ec4899', _is_primary: true },
  ],
  tasks: [
    { task_id: 'demo-001', title: 'SEO Blog: Stained Glass Classes', assignee: 'ssg-classes',
      status: 'working', task_type: 'blog-writing', current_stage: 'keyword-research' },
  ],
  cron_jobs: [],
  outputs: {},
};

const DEMO_TEAMS = {
  teams: [
    {
      id: 'ssg-classes-seo-blog', display_name: 'SSG Blog Team',
      workers: [
        { id: 'ssg-classes-keyword-research', display_name: 'Keyword Research', status: 'working',
          current_stage: 'keyword-research', current_task_type: 'keyword-research' },
        { id: 'ssg-classes-blog-writer',      display_name: 'Blog Writer',       status: 'idle' },
        { id: 'ssg-classes-hero-image',       display_name: 'Hero Image',        status: 'idle' },
        { id: 'ssg-classes-seo-qa',           display_name: 'SEO QA',            status: 'idle' },
      ],
    },
  ],
};

export class DemoHQDataSource {
  // demoState lets HQSceneView inject demo overrides (which step is active)
  constructor(demoState = null) {
    this._demoState = demoState;
  }

  async load() {
    // Merge demo overrides into snapshot
    const snap = JSON.parse(JSON.stringify(DEMO_SNAPSHOT));
    if (this._demoState) {
      const { dept, roomState } = this._demoState;
      // Update the relevant worker status so the map glows correctly
      const teams = JSON.parse(JSON.stringify(DEMO_TEAMS));
      for (const team of teams.teams) {
        for (const w of team.workers) {
          if (w.id.includes(dept?.replace('_studio', '').replace('_', '-'))) {
            w.status = roomState === 'working' ? 'working' : 'idle';
          }
        }
      }
      return buildViewModel('demo', 'demo', new Date().toISOString(), {
        snapshot: snap, teams, approvalData: { approvals: [] },
        activityData: { events: [] }, workflows: [],
      });
    }
    return buildViewModel('demo', 'demo', new Date().toISOString(), {
      snapshot: snap, teams: DEMO_TEAMS,
      approvalData: { approvals: [] }, activityData: { events: [] }, workflows: [],
    });
  }

  cancel() {}  // no-op — all data is synchronous
}
