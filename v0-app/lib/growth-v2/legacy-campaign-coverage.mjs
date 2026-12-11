import { resolveApprovedCampaign } from './campaign-attribution-v2.mjs';
import { APPROVED_CAMPAIGNS } from './approved-campaigns.mjs';

// These values are historical vocabulary, NOT evidence any combination was published.
export const V1_VOCABULARY = Object.freeze({
  utm_source: ['organic_social','facebook','instagram','tiktok','linkedin','reddit','youtube','snapchat','chatgpt','share','cold_email','directory','referral'],
  utm_medium: ['social','paid_social','organic_social','organic','referral','email'],
  utm_campaign: ['less_admin','grow_business','hegeva_launch','hegeva_growth_2026','electricians_sep26','plumbers_sep26','property_maintenance_sep26','builders_sep26','roofers_sep26','hegeva_8day_oct2026','hegeva_admin','after_hours_cantina','the_callback'],
  utm_content: ['video_1','video_2','video_3','text_post_1','challenge_share','v2_challenge','v2_consultants','v2_free_tools','v2_electricians','v2_builders','v2_plumbers','v2_cleaners','v2_property','initial','followup_1','followup_2','fb_day01','ig_day01','fb_day02','ig_day02','fb_day03','ig_day03','fb_day04','ig_day04','fb_day05','ig_day05','fb_day06','ig_day06','fb_day07','ig_day07','fb_day08','ig_day08','quote_followup'],
});

export function legacyCouldAttribute(query) {
  const params = new URLSearchParams(query);
  const hasCampaign = Object.keys(V1_VOCABULARY).some(k => params.has(k));
  if (!hasCampaign) return false;
  return Object.entries(V1_VOCABULARY).every(([key, vals]) => vals.includes(params.get(key)));
}

export function compareKnownLinks(links) {
  return links.map(link => {
    const q = new URL(link).search;
    const legacy = legacyCouldAttribute(q);
    const v2 = !!resolveApprovedCampaign(q, APPROVED_CAMPAIGNS);
    return {link, legacy, v2, breaksAttribution: legacy && !v2};
  });
}

export const CANDIDATE_LINKS = Object.freeze([
  'https://hegevaai.co.uk/challenge?utm_source=facebook&utm_medium=organic_social&utm_campaign=hegeva_growth_2026&utm_content=challenge_share',
  'https://hegevaai.co.uk/challenge?utm_source=facebook&utm_medium=organic_social&utm_campaign=hegeva_8day_oct2026&utm_content=fb_day01',
  'https://hegevaai.co.uk/challenge?utm_source=instagram&utm_medium=organic_social&utm_campaign=hegeva_8day_oct2026&utm_content=ig_day08',
  'https://hegevaai.co.uk/challenge?utm_source=tiktok&utm_medium=organic_social&utm_campaign=hegeva_launch&utm_content=video_1',
  'https://hegevaai.co.uk/challenge?utm_source=linkedin&utm_medium=organic_social&utm_campaign=hegeva_launch&utm_content=video_2',
  'https://hegevaai.co.uk/challenge?utm_source=directory&utm_medium=referral&utm_campaign=hegeva_launch&utm_content=initial',
]);
