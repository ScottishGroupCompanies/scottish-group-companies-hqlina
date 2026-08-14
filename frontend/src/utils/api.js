/**
 * api.js — Centralized API utilities
 * 
 * Provides a single `apiFetch` function that correctly handles API_BASE prefix.
 * All components should use this instead of raw `fetch`.
 */

// API base resolution — same as hqDataSource.js
const CONFIGURED_BASE = import.meta.env.VITE_API_BASE_URL || '';
export const API_BASE = CONFIGURED_BASE.replace(/\/$/, '');
export const API_ROOT = API_BASE.endsWith('/api') ? API_BASE : `${API_BASE}/api`;

/**
 * Fetch wrapper that automatically prepends API_BASE.
 * 
 * Usage:
 *   apiFetch('/agents')          → GET ${API_BASE}/agents
 *   apiFetch('/tasks', {...})    → POST ${API_BASE}/tasks
 * 
 * @param {string} path - API path (e.g. '/agents', '/tasks?limit=10')
 * @param {RequestInit} options - Fetch options (method, headers, body, etc.)
 * @returns {Promise<Response>}
 */
export function apiFetch(path, options = {}) {
  const url = `${API_ROOT}${path}`;
  return fetch(url, options);
}

/**
 * Convenience wrapper that auto-parses JSON and throws on HTTP errors.
 * 
 * @param {string} path
 * @param {RequestInit} options
 * @returns {Promise<any>} - Parsed JSON response
 * @throws {Error} - On HTTP error or JSON parse failure
 */
export async function apiFetchJSON(path, options = {}) {
  const res = await apiFetch(path, options);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on ${path}`);
  }
  return res.json();
}
