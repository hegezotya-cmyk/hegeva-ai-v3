/**
 * HEGEVA Growth Engine V2 pre-PR gate.
 * Run: node v0-app/scripts/growth-v2-offline-gate.mjs
 * Offline, read-only; does not invoke npm, external network, GitHub Actions or deploy.
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const moduleRoot = join(appRoot, 'lib/growth-v2');
const cases = [
  'growth-v2-campaign-safety.test.mjs',
  'growth-v2-seo-health-monitor.test.mjs',
  'growth-v2-legacy-link-coverage.test.mjs',
  'growth-v2-existing-link-inventory.test.mjs',
  'growth-v2-browser-consent-contract.test.mjs',
];
const offlineModules = [
  'approved-campaigns.mjs',
  'campaign-attribution-v2.mjs',
  'campaign-registry.mjs',
  'consent-safe-campaign.mjs',
  'legacy-campaign-coverage.mjs',
  'legacy-short-campaigns.mjs',
  'seo-health-monitor.mjs',
  'shadow-check.mjs',
  'shadow-compatibility.mjs',
];
const forbidden = [
  /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/,
  /\b(?:sendBeacon|gtag)\s*\(/,
  /\b(?:posthog\.capture)\s*\(/,
  /from\s*['"][^'"]*(?:conversion-tracking|analytics-consent)/,
];
for (const name of offlineModules) {
  const source = readFileSync(join(moduleRoot, name), 'utf8');
  for (const pattern of forbidden) {
    assert.doesNotMatch(source, pattern, `Unsafe side effect or V1 import in ${name}`);
  }
}
for (const name of cases) {
  assert.ok(existsSync(join(appRoot, 'scripts', name)), `Missing test: ${name}`);
}
const readiness = join(appRoot, 'scripts/growth-v2-readiness.mjs');
assert.ok(existsSync(readiness), 'Missing readiness script');
const out = spawnSync(process.execPath, ['--test', ...cases.map(x => join(appRoot, 'scripts', x))], {
  cwd: appRoot, encoding: 'utf8', timeout: 30000, env: {...process.env, CI: 'true'},
});
if (out.error) throw out.error;
process.stdout.write(out.stdout);
process.stderr.write(out.stderr);
assert.equal(out.status, 0, 'Offline tests failed');
const ready = spawnSync(process.execPath, [readiness], { cwd: appRoot, encoding:'utf8',timeout: 10000 });
if (ready.error) throw ready.error;
process.stdout.write(ready.stdout);
process.stderr.write(ready.stderr);
assert.equal(ready.status, 0, 'Readiness check failed');
console.log('Growth Engine V2 offline gate: PASS; no workflows, deployment or network calls performed');
