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
  assert.equal(report.compatible,0);
  assert.equal(report.reviewRequired,39);
});
test('audit output does not expose UTM URLs or query parameters',()=>{
  const report=summarizeInventory(readRepositoryInventory());
  assert.ok(report.rows.every(row=>!('destination' in row)&&!('url' in row)));
  assert.equal(JSON.stringify(report).includes('utm_source='),false);
});
