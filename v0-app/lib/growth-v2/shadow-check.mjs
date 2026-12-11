import { compareAttributionLocally } from './shadow-compatibility.mjs';
// Offline only. NEVER call from user-facing request handlers or analytics callbacks.
export function reviewCampaignLinks(links) {
  if (!Array.isArray(links)) throw new TypeError('Expected array');
  if (links.length > 500) throw new RangeError('Maximum 500 entries');
  const results = links.map(compareAttributionLocally);
  return Object.freeze({
    total: results.length,
    compatible: results.filter(x => x.status === 'compatible').length,
    reviewRequired: results.filter(x => ['review_required', 'partial_v1_attribution'].includes(x.status)).length,
    unknown: results.filter(x => !['compatible','review_required','partial_v1_attribution'].includes(x.status)).length,
    results,
  });
}
