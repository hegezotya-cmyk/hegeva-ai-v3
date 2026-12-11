import { APPROVED_CAMPAIGNS } from './approved-campaigns.mjs';
// Offline prototype. No external API calls or repository writes.
const SOURCES = new Set(['facebook', 'instagram', 'tiktok', 'linkedin', 'reddit', 'youtube', 'snapchat', 'share', 'referral', 'organic_social']);
const MEDIUMS = new Set(['social', 'organic_social', 'organic', 'referral', 'email']);
const CLEAN = /^[a-z][a-z0-9_]{2,39}$/;
const SENSITIVE = /(email|phone|password|token|secret|address|@|\+\d|\d{7,})/i;
const MAX_CAMPAIGNS = 100;

export function validateCampaign(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Campaign object required');
  const keys = ['source', 'medium', 'campaign', 'content'];
  if (Object.keys(input).some(k => !keys.includes(k))) throw new Error('Unexpected campaign field');
  for (const key of keys) {
    if (typeof input[key] !== 'string' || !CLEAN.test(input[key]) || SENSITIVE.test(input[key])) throw new Error(`Invalid ${key}`);
  }
  if (!SOURCES.has(input.source) || !MEDIUMS.has(input.medium)) throw new Error('Unapproved source or medium');
  return Object.freeze(Object.fromEntries(keys.map(k => [k, input[k]])));
}

export function createCampaignRegistry(items = []) {
  if (!Array.isArray(items) || items.length > MAX_CAMPAIGNS) throw new Error('Invalid campaign collection');
  const result = new Map();
  for (const item of items) {
    const safe = validateCampaign(item);
    const id = `${safe.source}:${safe.medium}:${safe.campaign}:${safe.content}`;
    if (result.has(id)) throw new Error('Duplicate campaign');
    result.set(id, safe);
  }
  return result;
}

export function campaignUrl(base, input) {
  const safe = validateCampaign(input);
  // Never generate campaign links the attribution layer will silently reject.
  const id = `${safe.source}:${safe.medium}:${safe.campaign}:${safe.content}`;
  if (!createCampaignRegistry(APPROVED_CAMPAIGNS).has(id)) throw new Error('Unapproved campaign tuple');
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.hostname !== 'hegevaai.co.uk' || url.username || url.password || url.port) throw new Error('Unapproved destination');
  if (url.search || url.hash) throw new Error('Destination must not contain query or fragment');
  if (!['/challenge', '/free-tools', '/pricing', '/ai-for-small-business'].includes(url.pathname)) throw new Error('Unapproved landing page');
  url.searchParams.set('utm_source', safe.source);
  url.searchParams.set('utm_medium', safe.medium);
  url.searchParams.set('utm_campaign', safe.campaign);
  url.searchParams.set('utm_content', safe.content);
  return url.toString();
}

// Convert approved registry to the existing project's compile-time allowlist.
// This does not mutate the repository; owner reviews output before adopting it.
export function proposedAllowlist(items) {
  const registry = createCampaignRegistry(items);
  return Object.fromEntries([
    ['utm_source', 'source'], ['utm_medium', 'medium'], ['utm_campaign', 'campaign'], ['utm_content', 'content'],
  ].map(([utm, field]) => [utm, [...new Set([...registry.values()].map(item => item[field]))].sort()]));
}
