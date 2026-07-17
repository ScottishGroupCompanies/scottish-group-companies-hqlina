/**
 * Thin fetch wrapper for the canonical FastAPI backend.
 * All routes are GET (read-only); POST actions are no-ops until a real endpoint exists.
 */

const BASE = '/api';

async function get(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, { signal: opts.signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} on ${path}`);
  return res.json();
}

/** Safe variant that returns null on failure (used by polling hook). */
export async function safeGet(path) {
  try { return await get(path); }
  catch (e) {
    console.warn(`[SGC HQ] GET ${path} failed:`, e.message);
    return null;
  }
}

/* ── Canonical endpoints (already working in the FastAPI backend) ── */
export const Api = {
  health:          () => safeGet('/health'),
  cronHealth:      () => safeGet('/cron-health'),
  office:          () => safeGet('/office'),
  agents:          () => safeGet('/agents'),
  agent:           (id) => safeGet(`/agents/${encodeURIComponent(id)}`),
  tasks:           (q = {}) => safeGet(`/tasks?${new URLSearchParams(q).toString()}`),
  task:            (id) => safeGet(`/tasks/${encodeURIComponent(id)}`),
  activity:        (q = {}) => safeGet(`/activity?${new URLSearchParams(q).toString()}`),
  approvals:       () => safeGet('/approvals'),
  automations:     () => safeGet('/automations'),
  automationsAll:  () => safeGet('/automations/all'),
  aiTasks:         () => safeGet('/ai-tasks'),
  companies:       () => safeGet('/companies'),
  metrics:         () => safeGet('/metrics'),
};

/**
 * Stub for operational actions (Pause / Resume / Cancel / Retry / Assign).
 * The canonical backend currently exposes only GET endpoints; POST calls
 * would 405 against the existing routes. This wrapper surfaces that fact
 * honestly instead of pretending an action succeeded.
 */
export async function performAgentAction(_agentId, _action, _payload) {
  return {
    ok: false,
    reason: 'Backend connection required',
    detail: 'No POST endpoint exists in the canonical FastAPI backend. The action is shown disabled in the UI until one is added.',
  };
}

export async function createTask(_payload) {
  return {
    ok: false,
    reason: 'Backend connection required',
    detail: 'No POST endpoint exists for task creation. The form is shown disabled in the UI.',
  };
}