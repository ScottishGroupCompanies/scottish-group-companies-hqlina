import { httpClient } from './httpClient.js';

export function createOperationsApi(client = httpClient) {
  return Object.freeze({
    getSnapshot: options => client.get('/hq/snapshot', options),
    getOverview: options => client.get('/overview', options),
    getAgents: options => client.get('/agents', options),
    getTeams: options => client.get('/teams', options),
    getTasks: options => client.get('/tasks', options),
    getApprovals: options => client.get('/approvals', options),
    getAutomations: options => client.get('/automations', options),
    getCosts: options => client.get('/costs', options),
    getActivity: options => client.get('/activity', options),
    getContentRuns: options => client.get('/content-runs', options),
    getSystemHealth: options => client.get('/system-health', options),
  });
}

export const operationsApi = createOperationsApi();
