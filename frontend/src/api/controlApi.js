import { unsupportedOperation } from './apiErrors.js';
import { createHttpClient } from './httpClient.js';
import { KEYWORD_RESEARCH_AGENT_ID } from './keywordResearchControl.js';

function unavailable(operation) {
  return async function controlOperationNotConfigured() {
    throw unsupportedOperation(operation);
  };
}

/**
 * Interface-only control plane. These methods deliberately do not call the
 * legacy browser-token command queue or direct workflow mutation endpoints.
 */
export function createControlApi(client) {
  return Object.freeze({
    requestKeywordResearch: ({ topic, researchContext = '', accessToken, idempotencyKey }) => client.post(
      '/control/keyword-research',
      { agent_id: KEYWORD_RESEARCH_AGENT_ID, topic, research_context: researchContext || null },
      { headers: { Authorization: `Bearer ${accessToken}`, 'Idempotency-Key': idempotencyKey } },
    ),
    createTask: unavailable('createTask'),
    runAgentAction: unavailable('runAgentAction'),
    submitApprovalDecision: unavailable('submitApprovalDecision'),
    runAutomation: unavailable('runAutomation'),
    retryCommand: unavailable('retryCommand'),
  });
}

export function configuredControlBase(environment = import.meta.env) {
  const value = String(environment?.VITE_CONTROL_API_BASE_URL || '').trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.protocol !== 'https:' && environment?.PROD) return null;
    return value;
  } catch {
    return null;
  }
}

function createConfiguredControlApi(environment = import.meta.env) {
  const baseUrl = configuredControlBase(environment);
  if (!baseUrl) return createControlApi({ post: unavailable('requestKeywordResearch') });
  return createControlApi(createHttpClient({ baseUrl }));
}

export const controlApi = createConfiguredControlApi();
