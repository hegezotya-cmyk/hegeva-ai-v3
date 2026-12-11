// Integration candidate, read-only. Explicit tuples preserve known historical links.
// Before production adoption, review actual published campaign links and approve additions.
export const APPROVED_CAMPAIGNS = Object.freeze([
  ...Array.from({ length: 8 }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    return [
      { source: 'facebook', medium: 'organic_social', campaign: 'hegeva_8day_oct2026', content: `fb_day${day}` },
      { source: 'instagram', medium: 'organic_social', campaign: 'hegeva_8day_oct2026', content: `ig_day${day}` },
    ];
  }).flat(),
  { source: 'facebook', medium: 'organic_social', campaign: 'hegeva_growth_2026', content: 'challenge_share' },
  { source: 'facebook', medium: 'organic_social', campaign: 'hegeva_admin', content: 'quote_followup' },
  { source: 'linkedin', medium: 'organic_social', campaign: 'hegeva_admin', content: 'quote_followup' },
  // Existing first-party code-defined redirects (source: app/go/[slug]/page.tsx).
  { source: 'linkedin', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_challenge' },
  { source: 'linkedin', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_consultants' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_free_tools' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_electricians' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_builders' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_plumbers' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_cleaners' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_property' },
  { source: 'instagram', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_challenge' },
  { source: 'tiktok', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_challenge' },
  { source: 'youtube', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_challenge' },
  { source: 'snapchat', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_challenge' },
  { source: 'reddit', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'v2_free_tools' },
  { source: 'linkedin', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'linkedin', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'linkedin', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'facebook', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  { source: 'instagram', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'instagram', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'instagram', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  { source: 'tiktok', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'tiktok', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'tiktok', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  { source: 'youtube', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'youtube', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'youtube', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  { source: 'snapchat', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_1' },
  { source: 'snapchat', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_2' },
  { source: 'snapchat', medium: 'organic', campaign: 'hegeva_growth_2026', content: 'video_3' },
  // Existing Challenge share action (source: sixty-second-challenge.tsx).
  { source: 'share', medium: 'referral', campaign: 'hegeva_growth_2026', content: 'challenge_share' },
]);
