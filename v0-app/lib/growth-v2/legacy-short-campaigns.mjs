// Exact historical three-UTM redirect tuples (v0-app/app/{fb,ig,li,sc,tt,yt,reddit}/page.tsx).
// No synthetic utm_content; these are not permitted as newly generated links.
// Only read-only attribution compatibility during review. V1 remains unchanged.
export const LEGACY_SHORT_CAMPAIGNS = Object.freeze([
  'facebook', 'instagram', 'linkedin', 'snapchat', 'tiktok', 'youtube', 'reddit',
].map(source => Object.freeze({ source, medium: 'organic', campaign: 'hegeva_growth_2026' })));

export function isExactLegacyShortCampaign(source, medium, campaign) {
  return LEGACY_SHORT_CAMPAIGNS.some(item => item.source === source && item.medium === medium && item.campaign === campaign);
}
