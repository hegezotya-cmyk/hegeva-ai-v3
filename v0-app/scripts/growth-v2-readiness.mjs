/** Additive-only Growth V2 pre-integration check. No network access or writes. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { APPROVED_CAMPAIGNS } from '../lib/growth-v2/approved-campaigns.mjs';
import { campaignAttributionV2 } from '../lib/growth-v2/consent-safe-campaign.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../lib/growth-v2');
for (const file of ['consent-safe-campaign.mjs', 'campaign-attribution-v2.mjs', 'shadow-check.mjs']) {
  const source = readFileSync(resolve(root, file), 'utf8');
  assert.doesNotMatch(source, /(?:fetch\s*\(|XMLHttpRequest|sendBeacon\s*\(|\bgtag\s*\(|posthog\.capture\s*\()/);
  assert.doesNotMatch(source, /(?:from\s*['"]|import\s*\()['"][^'"]*(?:conversion-tracking|analytics-consent)/);
}
assert.ok(APPROVED_CAMPAIGNS.length > 0);
assert.equal(new Set(APPROVED_CAMPAIGNS.map(row => JSON.stringify(row))).size, APPROVED_CAMPAIGNS.length);
const storage = new Map();
const session = { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k,v), removeItem: (k) => storage.delete(k) };
const query = '?utm_source=facebook&utm_medium=organic_social&utm_campaign=hegeva_growth_2026&utm_content=challenge_share';
assert.deepEqual(campaignAttributionV2(query, 'denied', session), {});
assert.equal(storage.size, 0);
assert.equal(campaignAttributionV2(query, 'granted', session).campaign_source, 'facebook');
assert.ok(storage.has('hegeva:campaign:v2'));
assert.ok(!storage.has('hegeva:campaign:v1'));
assert.deepEqual(campaignAttributionV2('?utm_source=unknown', 'granted', session), {});
assert.equal(storage.size, 0);
console.log('HEGEVA Growth V2 readiness: PASS (inactive overlay; V1 unchanged)');
