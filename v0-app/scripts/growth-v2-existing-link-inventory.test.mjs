import test from 'node:test';
import assert from 'node:assert/strict';
import { readRepositoryInventory, summarizeInventory } from './growth-v2-existing-link-inventory.mjs';

test('inventory discovers 7 short, 31 distribution and 1 share campaign routes',()=>{
  const links=readRepositoryInventory();
  assert.equal(links.filter(x=>x.kind==='short').length,7);
  assert.equal(links.filter(x=>x.kind==='go').length,31);
  assert.equal(links.filter(x=>x.kind==='share').length,1);
});
test('code-defined routes are not ready for direct V2 activation',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.equal(report.total,39);
  assert.equal(report.compatible,32);
  assert.equal(report.reviewRequired,7);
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
test('seven partial-UTM short routes remain blocked for activation',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.equal(report.rows.filter(r=>r.kind==='short'&&!r.v2Compatible).length,7);
  assert.equal(report.reviewRequired,7);
});
