import { unsupportedOperation } from './apiErrors.js';

function unavailable(operation) {
  return async function controlOperationNotConfigured() {
    throw unsupportedOperation(operation);
  };
}

/**
 * Interface-only control plane. These methods deliberately do not call the
 * legacy browser-token command queue or direct workflow mutation endpoints.
 */
export function createControlApi() {
  return Object.freeze({
    createTask: unavailable('createTask'),
    runAgentAction: unavailable('runAgentAction'),
    submitApprovalDecision: unavailable('submitApprovalDecision'),
    runAutomation: unavailable('runAutomation'),
    retryCommand: unavailable('retryCommand'),
  });
}

export const controlApi = createControlApi();
