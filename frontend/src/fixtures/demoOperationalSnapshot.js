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
  ]),
  pipelines: Object.freeze([]),
  contentRuns: Object.freeze([]),
  outputs: Object.freeze([]),
  systemHealth: Object.freeze({ environment: 'demo' }),
  sourceStatuses: Object.freeze([]),
});
