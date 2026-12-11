import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readRepositoryInventory, summarizeInventory } from './growth-v2-existing-link-inventory.mjs';

test('inventory discovers 7 short, 31 distribution and 1 share campaign routes',()=>{
  const links=readRepositoryInventory();
  assert.equal(links.filter(x=>x.kind==='short').length,7);
  assert.equal(links.filter(x=>x.kind==='go').length,31);
  assert.equal(links.filter(x=>x.kind==='share').length,1);
});
test('code-defined routes are covered but legacy short links require staging approval',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.equal(report.total,39);
  assert.equal(report.compatible,39);
  assert.equal(report.reviewRequired,0);
  assert.equal(report.legacyPartial,7);
});
test('audit output does not expose UTM URLs or query parameters',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.ok(report.rows.every(row=>!('destination' in row)&&!('url' in row)));
  assert.equal(JSON.stringify(report).includes('utm_source='),false);
});

test('all code-defined complete-UTM distribution and share routes are covered',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.equal(report.rows.filter(r=>r.kind==='go'&&r.v2Compatible).length,31);
  assert.equal(report.rows.filter(r=>r.kind==='share'&&r.v2Compatible).length,1);
});
test('seven partial-UTM short routes are exactly attributed but remain release-blocked',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.equal(report.rows.filter(r=>r.kind==='short'&&r.v2Compatible).length,7);
  assert.equal(report.reviewRequired,0);
  assert.equal(report.legacyPartial,7);
});

test('activation check fails closed with seven legacy short-link exceptions',()=>{
  const script=fileURLToPath(new URL('./growth-v2-existing-link-inventory.mjs', import.meta.url));
  const run=spawnSync(process.execPath,[script],{
    encoding:'utf8',timeout:10000,
    env:{...process.env,HEGEVA_GROWTH_V2_ACTIVATE_CHECK:'1'}
  });
  assert.ifError(run.error);
  assert.equal(run.status,1);
  assert.match(run.stderr,/BLOCKED: existing campaigns need compatibility or legacy-shortlink staging approval/);
  const result=JSON.parse(run.stdout);
  assert.equal(result.total,39);
  assert.equal(result.compatible,39);
  assert.equal(result.legacyPartial,7);
  assert.equal(result.reviewRequired,0);
  assert.ok(!run.stdout.includes('utm_source='));
});
test('read-only inventory reports coverage without activating V2',()=>{
  const script=fileURLToPath(new URL('./growth-v2-existing-link-inventory.mjs', import.meta.url));
  const run=spawnSync(process.execPath,[script],{
    encoding:'utf8',timeout:10000,
    env:{...process.env,HEGEVA_GROWTH_V2_ACTIVATE_CHECK:'0'}
  });
  assert.ifError(run.error);
  assert.equal(run.status,0);
  const result=JSON.parse(run.stdout);
  assert.equal(result.total,39);
  assert.equal(result.legacyPartial,7);
});
