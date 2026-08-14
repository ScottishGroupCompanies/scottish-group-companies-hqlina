import { unsupportedOperation } from './apiErrors.js';
import { httpClient } from './httpClient.js';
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
export function createControlApi(client = httpClient) {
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

export const controlApi = createControlApi();
