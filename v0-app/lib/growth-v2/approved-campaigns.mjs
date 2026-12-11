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
]);
