/**
 * Thin fetch wrapper for the canonical FastAPI backend.
 * All routes are GET (read-only); POST actions are no-ops until a real endpoint exists.
 *
 * BASE resolution:
 *   - VITE_API_BASE_URL set (e.g. Quick Tunnel) → use that + /api
 *   - empty / unset → same-origin /api (local dev with Vite proxy)
 */

const _VITE_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const BASE = _VITE_BASE ? `${_VITE_BASE}/api` : '/api';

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
  outputs:         (q = {}) => safeGet(`/outputs?${new URLSearchParams(q).toString()}`),
  outputsForTask:  (id) => safeGet(`/outputs/by-task/${encodeURIComponent(id)}`),
  tasksByDay:      (days = 14) => safeGet(`/tasks/by-day?days=${days}`),
  usageReal:       (days = 7) => safeGet(`/usage/real?days=${days}`),
  hqSnapshot:      () => safeGet('/hq/snapshot'),

  // Phase J.2 — OpenRouter Cost Intelligence (read-only, dev ledger)
  openrouterSummary:      () => safeGet('/openrouter/summary'),
  openrouterByDay:        () => safeGet('/openrouter/usage/by-day'),
  openrouterByModel:      () => safeGet('/openrouter/usage/by-model'),
  openrouterByAgent:      () => safeGet('/openrouter/usage/by-agent'),
  openrouterByPolicy:     () => safeGet('/openrouter/usage/by-policy'),
  openrouterFallbacks:    () => safeGet('/openrouter/fallback-events'),
  openrouterFailures:     () => safeGet('/openrouter/failures'),
  openrouterUnattributed: () => safeGet('/openrouter/unattributed'),
  openrouterLedger:       (limit = 200) => safeGet(`/openrouter/ledger?limit=${limit}`),
};

/**
 * Stub for operational actions (Pause / Resume / Cancel / Retry / Assign).
 * Wires to the canonical FastAPI POST /api/agents/{id}/{action} which records
 * a `command` task_event in kanban.db so the dispatcher can react.
 */
export async function performAgentAction(agentId, action, payload) {
  try {
    const res = await fetch(`/api/agents/${encodeURIComponent(agentId)}/${encodeURIComponent(action)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, reason: json.detail || `Backend returned ${res.status}`, detail: json };
    }
    return { ok: true, action, task_id: json.task_id, detail: json.detail };
  } catch (e) {
    return { ok: false, reason: e.message, detail: 'Network error calling backend' };
  }
}

export async function createTask(payload) {
  try {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, reason: json.detail || `Backend returned ${res.status}`, detail: json };
    }
    return { ok: true, task: json };
  } catch (e) {
    return { ok: false, reason: e.message, detail: 'Network error calling backend' };
  }
}

export async function getOutputsForTask(taskId) {
  try {
    const res = await fetch(`/api/outputs/by-task/${encodeURIComponent(taskId)}`);
    if (!res.ok) return { outputs: [], task: null };
    return await res.json();
  } catch (e) {
    return { outputs: [], task: null };
  }
}