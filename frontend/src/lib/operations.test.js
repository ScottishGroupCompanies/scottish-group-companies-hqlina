import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateUsage, normalizeUsageRow, primaryDisplayName, sanitizeOperationalError } from './operations.js';

test('normalizes legacy team IDs without changing attribution', () => {
  const row = normalizeUsageRow({
    business_unit: 'SSG',
    team_id: 'ssg-content-seo',
    agent_id: 'ssg-blog-writer',
    actual_cost_usd: 0.25,
    total_tokens: 100,
  });
  assert.equal(row.normalized_team_id, 'ssg-classes-team');
  assert.equal(row.normalized_company_id, 'ssg-classes');
});

test('aggregates actual costs while preserving unavailable cost', () => {
  const rows = aggregateUsage([
    { team_id: 'pfw-content-publishing', agent_id: 'pfw-video-producer', actual_cost_usd: 0.1, total_tokens: 10 },
    { team_id: 'pfw-content-publishing', agent_id: 'pfw-video-producer', actual_cost_usd: null, total_tokens: 20 },
  ], 'normalized_team_id');
  assert.equal(rows[0].key, 'pfw-content-team');
  assert.equal(rows[0].cost, 0.1);
  assert.equal(rows[0].total_tokens, 30);
  assert.equal(rows[0].requests, 2);
});

test('sanitizes errors and uses canonical primary display names', () => {
  assert.equal(primaryDisplayName({ profile_id: 'sgc-director', display_name: 'old' }), 'SGC Director');
  const safe = sanitizeOperationalError('failed at /Users/karel/.hermes/logs/agent.log token=secret');
  assert.ok(!safe.includes('/Users/'));
  assert.ok(!safe.includes('.hermes'));
  assert.match(safe, /REDACTED/);
});
