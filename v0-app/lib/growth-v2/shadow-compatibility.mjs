import { campaignAttributionV2 } from './consent-safe-campaign.mjs';
import { V1_VOCABULARY } from './legacy-campaign-coverage.mjs';

const KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
const OUT = ['campaign_source', 'campaign_medium', 'campaign_name', 'campaign_content'];
const SAFE_HOST = 'hegevaai.co.uk';
const PUBLIC_PATHS = new Set(['/', '/challenge', '/pricing', '/ai-for-small-business', '/ai-business-assistant', '/quote-and-invoice-software', '/ai-for-trades', '/ai-for-electricians', '/for-electricians', '/for-builders', '/for-plumbers', '/for-cleaners', '/for-property-maintenance', '/for-consultants', '/free-tools']);
const cleanPath = path => PUBLIC_PATHS.has(path) ? path : '[other_path]';

export function compareAttributionLocally(rawUrl) {
  let url;
  try { url = new URL(rawUrl); } catch { return { status: 'invalid_url' }; }
  if (url.protocol !== 'https:' || url.hostname !== SAFE_HOST || url.port || url.username || url.password) return { status: 'invalid_origin' };
  const path = cleanPath(url.pathname);
  const params = url.searchParams;
  // Recognise all UTM-prefixed parameters, including case variants and
  // unexpected keys. They must not disappear into the no-campaign bucket.
  const utmKeys = [...params.keys()].filter(key => /^utm_/i.test(key));
  if (utmKeys.length === 0) return { status: 'no_campaign', path };
  if (utmKeys.some(key => !KEYS.includes(key))) return { status: 'review_required', path };
  if (KEYS.some(key => params.getAll(key).length > 1)) return { status: 'duplicate_utm', path };
  const valid = KEYS.filter(key => V1_VOCABULARY[key].includes(params.get(key)));
  if (!valid.length) return { status: 'not_v1_attributable', path };
  if (valid.length !== KEYS.length) {
    // Seven historical three-field social redirects are intentionally
    // supported by the V2 adapter. Keep them visibly distinct from normal
    // four-field campaigns, without inventing campaign_content.
    if (valid.length === 3 && !params.has('utm_content')) {
      const legacy = campaignAttributionV2(url.search, 'granted', {getItem(){return null;},setItem(){}});
      if (Object.keys(legacy).length === 3) return { status: 'compatible_legacy_short', path, campaign: legacy };
    }
    return { status: 'partial_v1_attribution', path, validFieldCount: valid.length };
  }
  const values = KEYS.map(key => params.get(key));
  const v1 = Object.fromEntries(OUT.map((key, i) => [key, values[i]]));
  const storage = { getItem() { return null; }, setItem() {} };
  const v2 = campaignAttributionV2(url.search, 'granted', storage);
  return { status: Object.keys(v2).length ? 'compatible' : 'review_required', path, campaign: v1 };
}

export function auditPublishedLinks(urls) {
  if (!Array.isArray(urls)) throw new TypeError('Expected list of published URLs');
  const rows = urls.map(compareAttributionLocally);
  return {
    total: rows.length,
    compatible: rows.filter(row => ['compatible', 'compatible_legacy_short'].includes(row.status)).length,
    legacyShort: rows.filter(row => row.status === 'compatible_legacy_short').length,
    reviewRequired: rows.filter(row => ['review_required', 'partial_v1_attribution'].includes(row.status)).length,
    unverified: rows.filter(row => !['compatible', 'compatible_legacy_short', 'review_required', 'partial_v1_attribution'].includes(row.status)).length,
    rows,
  };
}
