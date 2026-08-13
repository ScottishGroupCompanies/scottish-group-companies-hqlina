import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { isInvitationUrl, sanitizedAuthUrl } from './authUrl.js';
import { markPasswordSetup, passwordSetupPending } from './invitationState.js';

test('Supabase invitation and recovery redirects are detected', () => {
  assert.equal(isInvitationUrl('http://127.0.0.1:5173/#access_token=user&type=invite'), true);
  assert.equal(isInvitationUrl('http://127.0.0.1:5173/?type=recovery&token_hash=value'), true);
  assert.equal(isInvitationUrl('http://127.0.0.1:5173/auth/confirm'), true);
  assert.equal(isInvitationUrl('http://127.0.0.1:5173/?operationsMode=live'), false);
});

test('all auth material is removed while unrelated query state is preserved', () => {
  const implicit = sanitizedAuthUrl('http://127.0.0.1:5173/?operationsMode=live#access_token=user-jwt&refresh_token=refresh&type=invite&expires_in=3600');
  const pkce = sanitizedAuthUrl('http://127.0.0.1:5173/?code=one-time-code&type=invite&operationsMode=live');
  assert.equal(implicit, '/?operationsMode=live');
  assert.equal(pkce, '/?operationsMode=live');
  assert.doesNotMatch(`${implicit}${pkce}`, /access_token|refresh_token|token_hash|code=|type=invite/);
});

test('password-setup marker survives refresh without storing a credential', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  assert.equal(passwordSetupPending(storage), false);
  markPasswordSetup(storage, true);
  assert.equal(passwordSetupPending(storage), true);
  assert.deepEqual([...values.values()], ['pending']);
  markPasswordSetup(storage, false);
  assert.equal(passwordSetupPending(storage), false);
});

test('Supabase client explicitly enables persistent refreshed URL sessions', async () => {
  const source = await readFile(new URL('./supabaseClient.js', import.meta.url), 'utf8');
  assert.match(source, /persistSession:\s*true/);
  assert.match(source, /autoRefreshToken:\s*true/);
  assert.match(source, /detectSessionInUrl:\s*true/);
});
