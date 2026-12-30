import test from 'node:test';
import assert from 'node:assert/strict';
import { CANDIDATE_LINKS } from '../lib/growth-v2/legacy-campaign-coverage.mjs';
import { auditPublishedLinks } from '../lib/growth-v2/shadow-compatibility.mjs';

// Candidate examples are only an illustrative coverage sample, not a live
// inventory of URLs published on social platforms or partner sites.
test('sample inventory exposes legacy vs V2 compatibility gaps', () => {
  const result = auditPublishedLinks(CANDIDATE_LINKS);
  assert.equal(result.total, 6);
  assert.equal(result.compatible, 3);
  assert.equal(result.reviewRequired, 3);
  assert.equal(result.unverified, 0);
});
test('compatibility report does not expose query strings or user tokens', () => {
  const result = auditPublishedLinks(CANDIDATE_LINKS);
  assert.ok(result.rows.every(row => !('link' in row) && !('url' in row)));
  assert.ok(!JSON.stringify(result).includes('utm_source='));
});
test('approval is not inferred from V1 vocabulary alone', () => {
  const result = auditPublishedLinks(CANDIDATE_LINKS);
  const review = result.rows.filter(row => row.status === 'review_required');
  assert.equal(review.length, 3);
  assert.ok(review.every(row => row.path === '/challenge'));
});
