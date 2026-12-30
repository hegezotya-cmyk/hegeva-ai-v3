import test from 'node:test';
import assert from 'node:assert/strict';
import { browserCampaignAttributionV2 } from '../lib/growth-v2/consent-safe-campaign.mjs';

const full='?utm_source=facebook&utm_medium=organic_social&utm_campaign=hegeva_growth_2026&utm_content=challenge_share';
const legacy='?utm_source=facebook&utm_medium=organic&utm_campaign=hegeva_growth_2026';
const consentKey='hegeva:analytics-consent:v1';
const v1Key='hegeva:campaign:v1';
const v2Key='hegeva:campaign:v2';
function storage() {
  const map=new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),removeItem:k=>map.delete(k)};
}
function browser(search, local, session) {
  return browserCampaignAttributionV2({location:{search}},local,session);
}
test('browser simulation: consent denied blocks V2 storage and attribution',()=>{
  const local=storage(),session=storage();
  local.setItem(consentKey,'denied');
  session.setItem(v1Key,'untouched-v1-value');
  assert.deepEqual(browser(full,local,session),{});
  assert.equal(session.getItem(v2Key),null);
  assert.equal(session.getItem(v1Key),'untouched-v1-value');
});
test('browser simulation: granting consent records approved full campaign only in V2',()=>{
  const local=storage(),session=storage();
  local.setItem(consentKey,'granted');
  session.setItem(v1Key,'untouched-v1-value');
  assert.equal(Object.keys(browser(full,local,session)).length,4);
  assert.equal(session.getItem(v1Key),'untouched-v1-value');
  assert.equal(Object.keys(JSON.parse(session.getItem(v2Key))).length,4);
});
test('browser simulation: revocation clears V2 and cannot replay previous values',()=>{
  const local=storage(),session=storage();
  local.setItem(consentKey,'granted');
  assert.equal(Object.keys(browser(legacy,local,session)).length,3);
  local.setItem(consentKey,'denied');
  assert.deepEqual(browser('',local,session),{});
  assert.equal(session.getItem(v2Key),null);
  local.setItem(consentKey,'granted');
  assert.deepEqual(browser('',local,session),{});
});
test('browser simulation: blocked local consent access fails closed',()=>{
  const session=storage();
  session.setItem(v1Key,'existing-v1');
  const local={getItem(){throw Error('SecurityError');}};
  assert.deepEqual(browser(full,local,session),{});
  assert.equal(session.getItem(v2Key),null);
  assert.equal(session.getItem(v1Key),'existing-v1');
});
test('browser simulation: blocked session storage cannot attribute a campaign',()=>{
  const local=storage();
  local.setItem(consentKey,'granted');
  const blocked={getItem(){throw Error('SecurityError');},setItem(){throw Error('SecurityError');},removeItem(){throw Error('SecurityError');}};
  assert.deepEqual(browser(full,local,blocked),{});
});
test('browser simulation: unknown explicit UTM clears only V2 attribution',()=>{
  const local=storage(),session=storage();
  local.setItem(consentKey,'granted');
  session.setItem(v1Key,'existing-v1');
  browser(full,local,session);
  assert.deepEqual(browser('?utm_source=unknown&utm_medium=organic&utm_campaign=hegeva_growth_2026',local,session),{});
  assert.equal(session.getItem(v2Key),null);
  assert.equal(session.getItem(v1Key),'existing-v1');
});
