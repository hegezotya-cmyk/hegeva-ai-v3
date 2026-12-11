import { isExactLegacyShortCampaign } from './legacy-short-campaigns.mjs';
// HEGEVA offline integration adapter — no browser storage, network calls, or repo writes.
import { createCampaignRegistry, validateCampaign } from './campaign-registry.mjs';

const PARAMS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
const FIELDS = ['source', 'medium', 'campaign', 'content'];
const MAX_QUERY_LENGTH = 2048;

// Only the *exact* approved 4-tuple can be attributed, not the Cartesian
// product of four separate lists. Existing V1 tracking can remain unchanged
// until this adapter is integrated and migration-tested.
export function resolveApprovedCampaign(search, approved) {
  if (typeof search !== 'string' || search.length > MAX_QUERY_LENGTH) return null;
  const registry = createCampaignRegistry(approved);
  if (search && !search.startsWith('?')) return null;
  let params;
  try { params = new URLSearchParams(search); } catch { return null; }
  // Reject unknown UTM keys and case variants; allow unrelated URL parameters.
  if ([...params.keys()].some(key => /^utm_/i.test(key) && !PARAMS.includes(key))) return null;
  // The seven existing short-link redirects have exactly three UTM fields.
  // Only their exact historical triples are accepted: no invented content.
  if (params.getAll('utm_content').length === 0) {
    if (PARAMS.slice(0, 3).some(p => params.getAll(p).length !== 1)) return null;
    const [source, medium, campaign] = PARAMS.slice(0, 3).map(p => params.get(p));
    return isExactLegacyShortCampaign(source, medium, campaign)
      ? Object.freeze({ campaign_source: source, campaign_medium: medium, campaign_name: campaign })
      : null;
  }
  if (PARAMS.some(p => params.getAll(p).length !== 1)) return null;
  let campaign;
  try {
    campaign = validateCampaign(Object.fromEntries(FIELDS.map((f, i) => [f, params.get(PARAMS[i])])));
  } catch { return null; }
  const id = `${campaign.source}:${campaign.medium}:${campaign.campaign}:${campaign.content}`;
  return registry.has(id) ? Object.freeze({
    campaign_source: campaign.source,
    campaign_medium: campaign.medium,
    campaign_name: campaign.campaign,
    campaign_content: campaign.content,
  }) : null;
}

// Only a consented and exact approved campaign may be persisted as four
// non-personal, well-bounded labels. The caller owns consent and storage.
export function consentedAttribution(search, approved, consentGranted) {
  return consentGranted === true ? resolveApprovedCampaign(search, approved) : null;
}
