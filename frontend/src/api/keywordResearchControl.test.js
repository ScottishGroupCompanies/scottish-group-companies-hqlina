import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { API_ERROR_CATEGORIES, ApiError } from './apiErrors.js';
import { configuredControlBase, createControlApi } from './controlApi.js';
import {
  CONTEXT_MAX_LENGTH,
  createIdempotencyKey,
  KEYWORD_RESEARCH_AGENT_ID,
  safeControlError,
  TOPIC_MAX_LENGTH,
  validateKeywordResearchInput,
} from './keywordResearchControl.js';

test('keyword research input is required and bounded', () => {
  assert.equal(validateKeywordResearchInput(' ').valid, false);
  assert.equal(validateKeywordResearchInput('x'.repeat(TOPIC_MAX_LENGTH + 1)).field, 'topic');
  assert.equal(validateKeywordResearchInput('safe topic', 'x'.repeat(CONTEXT_MAX_LENGTH + 1)).field, 'research_context');
  assert.deepEqual(validateKeywordResearchInput('  safe topic  ', '  class intent  '), {
    valid: true, topic: 'safe topic', researchContext: 'class intent',
  });
});

test('each intentional submission receives a unique bounded idempotency key', () => {
  const first = createIdempotencyKey();
  const second = createIdempotencyKey();
  assert.notEqual(first, second);
  assert.match(first, /^hq-keyword-research-[A-Za-z0-9-]+$/);
});

test('control API sends only the fixed payload and user bearer token', async () => {
  const calls = [];
  const client = { post: async (...args) => { calls.push(args); return { accepted: true, task_id: 't_1' }; } };
  const result = await createControlApi(client).requestKeywordResearch({
    topic: 'glass class projects', researchContext: 'Beginner intent',
    accessToken: 'user-jwt', idempotencyKey: 'unique-request-key',
  });
  assert.deepEqual(result, { accepted: true, task_id: 't_1' });
  assert.deepEqual(calls, [[
    '/control/keyword-research',
    { agent_id: KEYWORD_RESEARCH_AGENT_ID, topic: 'glass class projects', research_context: 'Beginner intent' },
    { headers: { Authorization: 'Bearer user-jwt', 'Idempotency-Key': 'unique-request-key' } },
  ]]);
});

test('control API represents omitted optional context as null', async () => {
  const calls = [];
  const client = { post: async (...args) => { calls.push(args); return { accepted: true }; } };
  await createControlApi(client).requestKeywordResearch({
    topic: 'glass class projects', accessToken: 'user-jwt', idempotencyKey: 'unique-request-key',
  });
  assert.equal(calls[0][1].research_context, null);
});

test('control API base is separate, absolute, and HTTPS in production', () => {
  assert.equal(configuredControlBase({
    PROD: true,
    VITE_API_BASE_URL: '/api',
    VITE_CONTROL_API_BASE_URL: 'https://control.example.test',
  }), 'https://control.example.test');
  assert.equal(configuredControlBase({ PROD: true, VITE_API_BASE_URL: '/api' }), null);
  assert.equal(configuredControlBase({ PROD: true, VITE_CONTROL_API_BASE_URL: 'http://control.example.test' }), null);
  assert.equal(configuredControlBase({ PROD: false, VITE_CONTROL_API_BASE_URL: '/api' }), null);
  assert.equal(configuredControlBase({ PROD: false, VITE_CONTROL_API_BASE_URL: 'ftp://control.example.test' }), null);
  assert.equal(configuredControlBase({ PROD: false, VITE_CONTROL_API_BASE_URL: 'http://127.0.0.1:8765' }), 'http://127.0.0.1:8765');
});

test('authentication and backend failures are safe and never imply working state', () => {
  assert.equal(safeControlError(new ApiError('raw', { category: API_ERROR_CATEGORIES.HTTP, status: 401 })).state, 'authentication_error');
  assert.equal(safeControlError(new ApiError('raw', { category: API_ERROR_CATEGORIES.UNAVAILABLE, status: 503 })).state, 'backend_failure');
  assert.equal(safeControlError(new Error('internal filesystem path')).state, 'backend_rejection');
});

test('frontend control source contains no local token or privileged Supabase key handling', async () => {
  const sources = await Promise.all([
    'controlApi.js', 'keywordResearchControl.js', '../components/KeywordResearchDialog.jsx',
    '../auth/AuthProvider.jsx', '../auth/supabaseClient.js',
  ].map(path => readFile(new URL(path, import.meta.url), 'utf8')));
  const source = sources.join('\n');
  const forbidden = new RegExp([
    'X-Local-Token', 'HQ_LOCAL_TOKEN', ['sb', 'secret'].join('_'),
    ['service', 'role'].join('_'), ['JWT', 'SECRET'].join('_'),
  ].join('|'), 'i');
  assert.equal(forbidden.test(source), false);
  assert.equal(/signUp\s*\(/.test(source), false);
});

test('legacy browser control and command queue are absent from the active runtime', async () => {
  const sources = await Promise.all([
    '../shell/ModernHQ.jsx', '../components/AgentInspector.jsx', '../lib/api.js',
    '../visual/AgentIntelligenceDrawer.jsx',
  ].map(path => readFile(new URL(path, import.meta.url), 'utf8')));
  const source = sources.join('\n');
  for (const forbidden of [
    'AgentControlView', 'agent-control', 'HQ_COMMAND_TOKEN', '/api/admin/commands',
    'performAgentAction', 'createTask(', '/agents/{profile_id}/{action}',
    '/approve', '/reject', '/mark-published', 'Mark Published',
  ]) assert.equal(source.includes(forbidden), false, `${forbidden} remains active`);

  await assert.rejects(readFile(new URL('../views/AgentControlView.jsx', import.meta.url), 'utf8'));
});
