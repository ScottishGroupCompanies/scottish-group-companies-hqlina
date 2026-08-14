import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { API_ERROR_CATEGORIES, ApiError } from './apiErrors.js';
import { createControlApi } from './controlApi.js';
import { buildApiUrl, createHttpClient, normalizeApiBase } from './httpClient.js';
import { createOperationsApi } from './operationsApi.js';

function jsonResponse(value, init = {}) {
  return new Response(JSON.stringify(value), {
    status: init.status || 200,
    headers: { 'content-type': 'application/json', ...(init.headers || {}) },
  });
}

test('API base normalization prevents duplicate /api segments', () => {
  assert.equal(normalizeApiBase('/api'), '/api');
  assert.equal(normalizeApiBase('/api/'), '/api');
  assert.equal(buildApiUrl('/api', '/api/agents'), '/api/agents');
  assert.equal(buildApiUrl('/api/', 'agents'), '/api/agents');
  assert.equal(buildApiUrl('', '/agents'), '/api/agents');
});

test('absolute base and endpoint URLs remain valid', () => {
  assert.equal(normalizeApiBase('https://backend.example.test'), 'https://backend.example.test/api');
  assert.equal(normalizeApiBase('https://backend.example.test/api/'), 'https://backend.example.test/api');
  assert.equal(buildApiUrl('https://backend.example.test/api', '/api/teams'), 'https://backend.example.test/api/teams');
  assert.equal(buildApiUrl('/api', 'https://external.example.test/data'), 'https://external.example.test/data');
});

test('GET query parameters are encoded and caller query is not mutated', async () => {
  const query = Object.freeze({ search: 'stained glass & art', tag: ['one', 'two'], optional: undefined });
  let observedUrl;
  const client = createHttpClient({
    baseUrl: '/api/',
    fetchImpl: async url => {
      observedUrl = url;
      return jsonResponse({ ok: true });
    },
  });

  await client.get('/agents?existing=yes', { query });
  assert.equal(observedUrl, '/api/agents?existing=yes&search=stained+glass+%26+art&tag=one&tag=two');
  assert.deepEqual(query, { search: 'stained glass & art', tag: ['one', 'two'], optional: undefined });
});

test('POST serializes JSON without mutating caller body or headers', async () => {
  const body = { nested: { title: 'Original' }, values: [1, 2] };
  const headers = { 'X-Custom': 'present' };
  const beforeBody = structuredClone(body);
  const beforeHeaders = structuredClone(headers);
  let request;
  const client = createHttpClient({
    fetchImpl: async (_url, options) => {
      request = options;
      return jsonResponse({ created: true });
    },
  });

  await client.post('/tasks', body, { headers });
  assert.deepEqual(body, beforeBody);
  assert.deepEqual(headers, beforeHeaders);
  assert.deepEqual(JSON.parse(request.body), body);
  assert.equal(request.headers.get('content-type'), 'application/json');
  assert.equal(request.headers.get('x-custom'), 'present');
});

test('successful JSON and intentionally empty success responses are distinct', async () => {
  const responses = [jsonResponse({ status: 'ok' }), new Response(null, { status: 204 }), new Response('', { status: 200 })];
  const client = createHttpClient({ fetchImpl: async () => responses.shift() });
  assert.deepEqual(await client.get('/health'), { status: 'ok' });
  assert.equal(await client.get('/empty-204'), null);
  assert.equal(await client.get('/empty-200'), null);
});

test('HTTP errors preserve status, safe endpoint, and response request ID', async () => {
  const client = createHttpClient({
    fetchImpl: async () => jsonResponse({ detail: 'unsafe backend detail' }, {
      status: 404,
      headers: { 'x-request-id': 'server-request-1' },
    }),
  });

  await assert.rejects(client.get('/agents?token=secret'), error => {
    assert.equal(error.category, API_ERROR_CATEGORIES.HTTP);
    assert.equal(error.status, 404);
    assert.equal(error.endpoint, '/agents');
    assert.equal(error.requestId, 'server-request-1');
    assert.equal(error.message.includes('unsafe backend detail'), false);
    assert.equal(error.message.includes('secret'), false);
    return true;
  });
});

test('service-unavailable HTTP responses are explicit', async () => {
  const client = createHttpClient({ fetchImpl: async () => new Response('', { status: 503 }) });
  await assert.rejects(client.get('/system-health'), error => {
    assert.equal(error.category, API_ERROR_CATEGORIES.UNAVAILABLE);
    assert.equal(error.status, 503);
    return true;
  });
});

test('invalid JSON is an explicit response error', async () => {
  const client = createHttpClient({ fetchImpl: async () => new Response('<html>not json</html>') });
  await assert.rejects(client.get('/overview'), error => {
    assert.equal(error.category, API_ERROR_CATEGORIES.INVALID_RESPONSE);
    assert.equal(error.status, 200);
    return true;
  });
});

test('network failures remain distinguishable from HTTP failures', async () => {
  const cause = new TypeError('socket exposed unsafe details');
  const client = createHttpClient({ fetchImpl: async () => { throw cause; } });
  await assert.rejects(client.get('/agents'), error => {
    assert.equal(error.category, API_ERROR_CATEGORIES.NETWORK);
    assert.equal(error.status, null);
    assert.equal(error.cause, cause);
    assert.equal(error.message.includes('socket'), false);
    return true;
  });
});

test('timeout and external abort failures are distinguishable', async () => {
  const pendingFetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
  });
  const timedClient = createHttpClient({ fetchImpl: pendingFetch, timeoutMs: 5 });
  await assert.rejects(timedClient.get('/slow'), error => error.category === API_ERROR_CATEGORIES.TIMEOUT);

  const controller = new AbortController();
  const abortClient = createHttpClient({ fetchImpl: pendingFetch, timeoutMs: 1_000 });
  const request = abortClient.get('/cancelled', { signal: controller.signal });
  controller.abort();
  await assert.rejects(request, error => error.category === API_ERROR_CATEGORIES.ABORTED);
});

test('injected fetch implementation receives custom method and headers', async () => {
  const calls = [];
  const client = createHttpClient({
    baseUrl: 'https://backend.example.test/api/',
    fetchImpl: async (...args) => {
      calls.push(args);
      return jsonResponse({ accepted: true });
    },
  });
  const result = await client.request('/custom', { method: 'POST', body: { value: 1 }, headers: { 'X-Test': 'yes' } });
  assert.deepEqual(result, { accepted: true });
  assert.equal(calls[0][0], 'https://backend.example.test/api/custom');
  assert.equal(calls[0][1].headers.get('x-test'), 'yes');
});

test('Operations API delegates semantic reads and never invents failure data', async () => {
  const requested = [];
  const client = {
    get: async endpoint => {
      requested.push(endpoint);
      if (endpoint === '/tasks') throw new ApiError('Unavailable', { category: API_ERROR_CATEGORIES.UNAVAILABLE, endpoint });
      return { endpoint };
    },
  };
  const api = createOperationsApi(client);
  assert.deepEqual(await api.getSnapshot(), { endpoint: '/hq/snapshot' });
  assert.deepEqual(await api.getTeams(), { endpoint: '/teams' });
  await assert.rejects(api.getTasks(), error => error.category === API_ERROR_CATEGORIES.UNAVAILABLE);
  assert.deepEqual(requested, ['/hq/snapshot', '/teams', '/tasks']);
});

test('all control operations fail explicitly without browser prompt credentials', async () => {
  const api = createControlApi();
  for (const [name, operation] of Object.entries(api).filter(([name]) => name !== 'requestKeywordResearch')) {
    await assert.rejects(operation({ token: 'ignored' }), error => {
      assert.equal(error.category, API_ERROR_CATEGORIES.NOT_CONFIGURED);
      assert.equal(error.endpoint, `control:${name}`);
      return true;
    });
  }
  const source = await readFile(new URL('./controlApi.js', import.meta.url), 'utf8');
  assert.equal(/\bprompt\s*\(/.test(source), false);
  assert.equal(/HQ_COMMAND_TOKEN|X-Local-Token|HQ_LOCAL_TOKEN/.test(source), false);
});
