import { isExactLegacyShortCampaign } from './legacy-short-campaigns.mjs';
import { resolveApprovedCampaign } from './campaign-attribution-v2.mjs';
import { APPROVED_CAMPAIGNS } from './approved-campaigns.mjs';

const CONSENT_KEY = 'hegeva:analytics-consent:v1';
const STORAGE_KEY = 'hegeva:campaign:v2';
const LEGACY_KEY = 'hegeva:campaign:v1';
const MAP_KEYS = ['campaign_source', 'campaign_medium', 'campaign_name', 'campaign_content'];

function exactMatch(labels) {
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) return null;
  const entries = Object.entries(labels);
  if (entries.some(([key, value]) => !MAP_KEYS.includes(key) || typeof value !== 'string')) return null;
  const keys = Object.keys(labels);
  const shortKeys = MAP_KEYS.slice(0, 3);
  if (keys.length === 3 && shortKeys.every(key => keys.includes(key))) {
    return isExactLegacyShortCampaign(labels.campaign_source, labels.campaign_medium, labels.campaign_name)
      ? { ...labels } : null;
  }
  if (keys.length !== 4 || !MAP_KEYS.every(key => keys.includes(key))) return null;
  const fields = { source: labels.campaign_source, medium: labels.campaign_medium, campaign: labels.campaign_name, content: labels.campaign_content };
  return APPROVED_CAMPAIGNS.some(approved => Object.keys(fields).every(field => approved[field] === fields[field])) ? { ...labels } : null;
}

// Designed to be called from existing conversion-tracking.ts after explicit consent.
// No network, arbitrary URL, identities or mutation of the source app.
export function campaignAttributionV2(search, consent, sessionStorage, options = {}) {
  if (consent !== 'granted') {
    // Remove V2 attribution when consent is withdrawn; never touch V1 storage.
    try { sessionStorage?.removeItem(STORAGE_KEY); } catch { /* blocked storage */ }
    return {};
  }
  const approved = resolveApprovedCampaign(search, APPROVED_CAMPAIGNS);
  if (approved) {
    try {
      if (!sessionStorage) return {};
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(approved));
      return approved;
    } catch { return {}; }
  }
  // Never silently reinterpret an *explicit but invalid* UTM link as the previous campaign.
  // URLSearchParams decodes encoded parameter names. Reject any explicit UTM-like
  // parameter (including malformed/unknown keys) rather than replaying old attribution.
  try {
    if (typeof search === 'string' && [...new URLSearchParams(search).keys()].some(key => /^utm_/i.test(key))) {
      // Invalid explicit campaign attempts invalidate previously saved attribution.
      // Otherwise a later clean navigation would silently revive a stale source.
      try { sessionStorage?.removeItem(STORAGE_KEY); } catch { /* storage may be blocked */ }
      return {};
    }
  } catch { return {}; }
  try {
    const raw = sessionStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      // Legacy V1 attribution is read only when the owner explicitly enables a
      // bounded migration. This never modifies the V1 key or sends events.
      if (options.migrateLegacy !== true) return {};
      const legacyRaw = sessionStorage?.getItem(LEGACY_KEY);
      if (!legacyRaw || legacyRaw.length >= 512) return {};
      const legacySaved = JSON.parse(legacyRaw);
      const legacy = legacySaved && typeof legacySaved === 'object' && !Array.isArray(legacySaved) && Object.keys(legacySaved).length === 4
        ? { campaign_source: legacySaved.utm_source, campaign_medium: legacySaved.utm_medium, campaign_name: legacySaved.utm_campaign, campaign_content: legacySaved.utm_content }
        : null;
      return exactMatch(legacy) || {};
    }
    if (raw.length >= 512) return {};
    const saved = JSON.parse(raw);
    return exactMatch(saved) || {};
  } catch { return {}; }
}

export function browserCampaignAttributionV2(win, localStorage, sessionStorage) {
  // A failed consent read is never proof of permission. Best-effort cleanup
  // of V2 only; the existing V1 campaign remains untouched.
  let consent;
  try { consent = localStorage?.getItem(CONSENT_KEY); }
  catch { consent = null; }
  let search = '';
  try { search = win?.location?.search ?? ''; }
  catch { search = ''; }
  return campaignAttributionV2(search, consent, sessionStorage);
}
