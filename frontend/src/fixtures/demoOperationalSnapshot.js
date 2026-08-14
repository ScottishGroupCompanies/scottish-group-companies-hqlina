/**
 * Explicit demo input for the canonical snapshot boundary.
 * These records describe a fictional training run, not production activity.
 */
export const DEMO_OPERATIONAL_SNAPSHOT = Object.freeze({
  schemaVersion: '2.0-demo',
  mode: 'demo',
  generatedAt: '2026-01-01T12:00:00.000Z',
  companies: Object.freeze([
    Object.freeze({ id: 'ssg', displayName: 'Scottish Stained Glass', status: 'demo' }),
  ]),
  teams: Object.freeze([
    Object.freeze({ id: 'ssg-classes', status: 'demo' }),
  ]),
  agents: Object.freeze([
    Object.freeze({ id: 'ssg-editorial-review-stage', status: 'waiting_approval' }),
    Object.freeze({ id: 'ssg-classes-keyword-research', status: 'working' }),
    Object.freeze({ id: 'ssg-classes-blog-writer', status: 'waiting_approval' }),
    Object.freeze({ id: 'ssg-classes-hero-image', status: 'working' }),
    Object.freeze({ id: 'ssg-classes-seo-qa', status: 'delivering' }),
    Object.freeze({ id: 'swt-brand-lead', status: 'blocked' }),
    Object.freeze({ id: 'swt-content-agent', status: 'working' }),
    Object.freeze({ id: 'shi-brand-lead', status: 'failed' }),
    Object.freeze({ id: 'shi-operations-agent', status: 'idle' }),
    Object.freeze({ id: 'sgc-director', status: 'idle' }),
    Object.freeze({ id: 'pfw-seo-writer', status: 'working' }),
  ]),
  tasks: Object.freeze([
    Object.freeze({
      id: 'demo-task-editorial-review',
      companyId: 'ssg',
      teamId: 'ssg-classes',
      assigneeAgentId: 'ssg-editorial-review-stage',
      title: 'Demo editorial review',
      status: 'waiting_approval',
      taskType: 'demo_training',
    }),
    Object.freeze({ id: 'demo-task-research', companyId: 'ssg', teamId: 'ssg-classes', assigneeAgentId: 'ssg-classes-keyword-research', title: 'Research decorative glass topics', status: 'working', taskType: 'research' }),
    Object.freeze({ id: 'demo-task-writing', companyId: 'ssg', teamId: 'ssg-classes', assigneeAgentId: 'ssg-classes-blog-writer', title: 'Review class article draft', status: 'waiting_approval', taskType: 'editorial' }),
    Object.freeze({ id: 'demo-task-visual', companyId: 'ssg', teamId: 'ssg-classes', assigneeAgentId: 'ssg-classes-hero-image', title: 'Create lead visual', status: 'working', taskType: 'creative' }),
    Object.freeze({ id: 'demo-task-delivery', companyId: 'ssg', teamId: 'ssg-classes', assigneeAgentId: 'ssg-classes-seo-qa', title: 'Prepare approved output', status: 'delivering', taskType: 'publishing' }),
    Object.freeze({ id: 'demo-task-swt', companyId: 'swt', teamId: 'swt-operations', assigneeAgentId: 'swt-brand-lead', title: 'Check automation dependency', status: 'blocked', taskType: 'automation' }),
    Object.freeze({ id: 'demo-task-swt-content', companyId: 'swt', teamId: 'swt-operations', assigneeAgentId: 'swt-content-agent', title: 'Draft tinting campaign', status: 'working', taskType: 'content' }),
    Object.freeze({ id: 'demo-task-shi', companyId: 'shi', teamId: 'shi-content-team', assigneeAgentId: 'shi-brand-lead', title: 'Recover content run', status: 'failed', taskType: 'content' }),
    Object.freeze({ id: 'demo-task-pfw', operationalScopeId: 'pfw', teamId: 'pfw-content-team', assigneeAgentId: 'pfw-seo-writer', title: 'Compatibility content check', status: 'working', taskType: 'compatibility' }),
  ]),
  approvals: Object.freeze([
    Object.freeze({
      id: 'demo-approval-editorial-review',
      companyId: 'ssg',
      teamId: 'ssg-classes',
      subjectType: 'task',
      subjectId: 'demo-task-editorial-review',
      status: 'pending',
    }),
    Object.freeze({ id: 'demo-approval-writing', companyId: 'ssg', teamId: 'ssg-classes', subjectType: 'task', subjectId: 'demo-task-writing', status: 'pending', requestedByAgentId: 'ssg-classes-blog-writer' }),
  ]),
  automations: Object.freeze([]),
  costs: Object.freeze([
    Object.freeze({
      id: 'demo-cost-unavailable',
      companyId: 'ssg',
      teamId: 'ssg-classes',
      agentId: 'ssg-editorial-review-stage',
      actualCostUsd: null,
    }),
    Object.freeze({ id: 'demo-cost-research', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-classes-keyword-research', actualCostUsd: 0.1847 }),
    Object.freeze({ id: 'demo-cost-writing', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-classes-blog-writer', actualCostUsd: null }),
  ]),
  activity: Object.freeze([
    Object.freeze({
      id: 'demo-activity-created',
      companyId: 'ssg',
      teamId: 'ssg-classes',
      agentId: 'ssg-editorial-review-stage',
      eventType: 'demo_created',
      message: 'Demo training task created',
      status: 'demo',
      timestamp: '2026-01-01T12:00:00.000Z',
    }),
    Object.freeze({ id: 'demo-activity-research', companyId: 'ssg', teamId: 'ssg-classes', agentId: 'ssg-classes-keyword-research', eventType: 'task_started', message: 'Research task started', status: 'working', timestamp: '2026-01-01T11:58:00.000Z' }),
  ]),
  pipelines: Object.freeze([]),
  contentRuns: Object.freeze([]),
  outputs: Object.freeze([]),
  systemHealth: Object.freeze({ environment: 'demo' }),
  sourceStatuses: Object.freeze([]),
});
