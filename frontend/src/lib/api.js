/**
 * Thin fetch wrapper for the canonical FastAPI backend.
 * All routes are GET (read-only); POST actions are no-ops until a real endpoint exists.
 *
 * Uses centralized API_BASE from utils/api.js
 */

import { apiFetch, apiFetchJSON } from '../utils/api.js';

async function get(path, opts = {}) {
  return apiFetchJSON(path, { signal: opts.signal });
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
  overview:        () => safeGet('/overview'),
  contentRuns:     () => safeGet('/content-runs'),
  costs:           () => safeGet('/costs'),
  systemHealth:    () => safeGet('/system-health'),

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

export async function getOutputsForTask(taskId) {
  try {
    const res = await apiFetch(`/outputs/by-task/${encodeURIComponent(taskId)}`);
    if (!res.ok) return { outputs: [], task: null };
    return await res.json();
  } catch (e) {
    return { outputs: [], task: null };
  }
}
