import test from 'node:test';
import assert from 'node:assert/strict';
import { APPROVED_CAMPAIGNS } from '../lib/growth-v2/approved-campaigns.mjs';
import { createCampaignRegistry, campaignUrl } from '../lib/growth-v2/campaign-registry.mjs';
import { resolveApprovedCampaign } from '../lib/growth-v2/campaign-attribution-v2.mjs';
import { campaignAttributionV2, browserCampaignAttributionV2 } from '../lib/growth-v2/consent-safe-campaign.mjs';
import { compareAttributionLocally } from '../lib/growth-v2/shadow-compatibility.mjs';
import { reviewCampaignLinks } from '../lib/growth-v2/shadow-check.mjs';
const good = '?utm_source=facebook&utm_medium=organic_social&utm_campaign=hegeva_growth_2026&utm_content=challenge_share';
function store() { const data = new Map(); return { data, getItem(k){ return data.get(k)??null;}, setItem(k,v){data.set(k,v);},removeItem(k){data.delete(k);} }; }
test('the approved registry has unique exact tuples', () => assert.equal(createCampaignRegistry(APPROVED_CAMPAIGNS).size,APPROVED_CAMPAIGNS.length));
test('approved tuple resolves', () => assert.equal(resolveApprovedCampaign(good,APPROVED_CAMPAIGNS)?.campaign_source,'facebook'));
test('mixed tuple is not approved', () => assert.equal(resolveApprovedCampaign(good.replace('utm_source=facebook','utm_source=instagram'),APPROVED_CAMPAIGNS),null));
test('unknown UTM fields cannot be attributed', () => assert.equal(resolveApprovedCampaign(good+'&utm_user=123',APPROVED_CAMPAIGNS),null));
test('duplicate UTM source cannot be attributed', () => assert.equal(resolveApprovedCampaign(good+'&utm_source=facebook',APPROVED_CAMPAIGNS),null));
test('denied consent neither attributes nor writes', () => { const s=store(); assert.deepEqual(campaignAttributionV2(good,'denied',s),{});assert.equal(s.data.size,0); });
test('granted consent writes only V2 key', () => { const s=store(); assert.equal(campaignAttributionV2(good,'granted',s).campaign_source,'facebook'); assert.deepEqual([...s.data.keys()],['hegeva:campaign:v2']); });
test('invalid explicit UTM clears V2 but preserves V1', () => { const s=store();s.setItem('hegeva:campaign:v1','legacy');campaignAttributionV2(good,'granted',s);assert.deepEqual(campaignAttributionV2('?utm_source=invalid','granted',s),{});assert.equal(s.getItem('hegeva:campaign:v2'),null);assert.equal(s.getItem('hegeva:campaign:v1'),'legacy'); });
test('normal navigation reuses approved saved attribution', () => { const s=store(); campaignAttributionV2(good,'granted',s);assert.equal(campaignAttributionV2('?ref=home','granted',s).campaign_source,'facebook'); });
test('legacy key is never modified by default', () => { const s=store();s.setItem('hegeva:campaign:v1','legacy');assert.deepEqual(campaignAttributionV2('', 'granted',s),{});assert.equal(s.getItem('hegeva:campaign:v1'),'legacy'); });
test('outbound links can use only first-party HTTPS targets', () => assert.throws(()=>campaignUrl('https://evil.example/challenge',APPROVED_CAMPAIGNS[0])));
test('shadow audit does not emit campaign query parameters', () => {const result=compareAttributionLocally('https://hegevaai.co.uk/challenge'+good);assert.ok(!JSON.stringify(result).includes('utm_source='));});
test('case-altered UTM parameter is rejected', () => assert.equal(resolveApprovedCampaign(good+'&UTM_source=tiktok',APPROVED_CAMPAIGNS),null));
test('non-UTM query parameters remain permitted', () => assert.equal(resolveApprovedCampaign(good+'&ref=homepage',APPROVED_CAMPAIGNS)?.campaign_source,'facebook'));

test('withdrawing consent clears existing V2 data but preserves V1', () => { const s=store(); s.setItem('hegeva:campaign:v1','legacy'); campaignAttributionV2(good,'granted',s); assert.ok(s.getItem('hegeva:campaign:v2')); assert.deepEqual(campaignAttributionV2('', 'denied',s),{}); assert.equal(s.getItem('hegeva:campaign:v2'),null); assert.equal(s.getItem('hegeva:campaign:v1'),'legacy'); });
test('withdrawn consent does not resurrect stale attribution', () => {const s=store();campaignAttributionV2(good,'granted',s);campaignAttributionV2('', 'denied',s); assert.deepEqual(campaignAttributionV2('', 'granted',s),{});});

test('blocked consent storage clears V2 but preserves V1', () => {
  const s=store();s.setItem('hegeva:campaign:v1','legacy');
  campaignAttributionV2(good,'granted',s);
  const inaccessible={getItem(){throw new Error('Storage blocked')}};
  assert.deepEqual(browserCampaignAttributionV2({location:{search:''}},inaccessible,s),{});
  assert.equal(s.getItem('hegeva:campaign:v2'),null);
  assert.equal(s.getItem('hegeva:campaign:v1'),'legacy');
});
test('missing consent storage does not attribute campaigns', () => {
  const s=store();campaignAttributionV2(good,'granted',s);
  assert.deepEqual(browserCampaignAttributionV2({location:{search:good}},null,s),{});
  assert.equal(s.getItem('hegeva:campaign:v2'),null);
});

test('shadow flags case-altered UTM rather than no-campaign', () => {
  const result = compareAttributionLocally('https://hegevaai.co.uk/challenge?UTM_source=facebook');
  assert.equal(result.status, 'review_required');
  assert.equal(JSON.stringify(result).includes('UTM_source='),false);
});
test('shadow flags unexpected UTM parameters for review', () => {
  const result = compareAttributionLocally('https://hegevaai.co.uk/challenge?utm_tracking_id=private');
  assert.equal(result.status, 'review_required');
  assert.equal(JSON.stringify(result).includes('private'),false);
});

test('campaign URL generator refuses unapproved tuple', () => {
  const proposed = {...APPROVED_CAMPAIGNS[0], content:'unapproved_v2'};
  assert.throws(()=>campaignUrl('https://hegevaai.co.uk/challenge',proposed),/Unapproved campaign tuple/);
});
test('campaign URL generator accepts exact registered tuple', () => {
  const url=campaignUrl('https://hegevaai.co.uk/challenge',APPROVED_CAMPAIGNS[0]);
  assert.ok(resolveApprovedCampaign(new URL(url).search,APPROVED_CAMPAIGNS));
});

test('seven exact historical short redirects accept three labels only', () => {
  for (const source of ['facebook','instagram','linkedin','snapchat','tiktok','youtube','reddit']) {
    const result = resolveApprovedCampaign('?utm_source='+source+'&utm_medium=organic&utm_campaign=hegeva_growth_2026', APPROVED_CAMPAIGNS);
    assert.deepEqual(result,{campaign_source:source,campaign_medium:'organic',campaign_name:'hegeva_growth_2026'});
    assert.equal('campaign_content' in result,false);
  }
});
test('legacy exception rejects invented content and unknown source', () => {
  assert.equal(resolveApprovedCampaign('?utm_source=chatgpt&utm_medium=organic&utm_campaign=hegeva_growth_2026',APPROVED_CAMPAIGNS),null);
  assert.equal(resolveApprovedCampaign('?utm_source=facebook&utm_medium=social&utm_campaign=hegeva_growth_2026',APPROVED_CAMPAIGNS),null);
  assert.equal(resolveApprovedCampaign('?utm_source=facebook&utm_medium=organic&utm_campaign=other',APPROVED_CAMPAIGNS),null);
});
test('legacy exception rejects duplicate or unexpected UTM parameters', () => {
  const q='?utm_source=facebook&utm_medium=organic&utm_campaign=hegeva_growth_2026';
  assert.equal(resolveApprovedCampaign(q+'&utm_source=facebook',APPROVED_CAMPAIGNS),null);
  assert.equal(resolveApprovedCampaign(q+'&UTM_source=facebook',APPROVED_CAMPAIGNS),null);
  assert.equal(resolveApprovedCampaign(q+'&utm_content=',APPROVED_CAMPAIGNS),null);
});
test('approved three-label attribution persists safely and respects consent', () => {
  const s=store();
  const q='?utm_source=facebook&utm_medium=organic&utm_campaign=hegeva_growth_2026';
  const v=campaignAttributionV2(q,'granted',s);
  assert.equal(Object.keys(v).length,3);
  assert.deepEqual(campaignAttributionV2('','granted',s),v);
  assert.deepEqual(campaignAttributionV2('','denied',s),{});
  assert.equal(s.getItem('hegeva:campaign:v2'),null);
});
test('legacy three-label attribution does not permit synthetic new campaign URLs', () => {
  assert.throws(()=>campaignUrl('https://hegevaai.co.uk/challenge',{source:'facebook',medium:'organic',campaign:'hegeva_growth_2026'}));
});

test('shadow audit reports exact historical short campaign as compatible legacy type', () => {
  const url='https://hegevaai.co.uk/?utm_source=facebook&utm_medium=organic&utm_campaign=hegeva_growth_2026';
  const report=compareAttributionLocally(url);
  assert.equal(report.status,'compatible_legacy_short');
  assert.equal(Object.keys(report.campaign).length,3);
  assert.ok(!('campaign_content' in report.campaign));
  assert.equal(JSON.stringify(report).includes('utm_source='),false);
});
test('shadow audit rejects nonregistered three-field mixtures', () => {
  const url='https://hegevaai.co.uk/?utm_source=linkedin&utm_medium=social&utm_campaign=hegeva_growth_2026';
  assert.equal(compareAttributionLocally(url).status,'partial_v1_attribution');
});

test('batch shadow report counts legacy short links as compatible without losing review flags', () => {
  const short='https://hegevaai.co.uk/?utm_source=facebook&utm_medium=organic&utm_campaign=hegeva_growth_2026';
  const result=reviewCampaignLinks([short,'https://hegevaai.co.uk/challenge'+good,'https://hegevaai.co.uk/?utm_source=facebook&utm_medium=social&utm_campaign=hegeva_growth_2026']);
  assert.equal(result.total,3);
  assert.equal(result.compatible,2);
  assert.equal(result.legacyShort,1);
  assert.equal(result.reviewRequired,1);
  assert.equal(result.unknown,0);
});
