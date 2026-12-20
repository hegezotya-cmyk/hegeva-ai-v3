# Staging verification — 20 December 2026

Target: `https://staging.hegevaai.co.uk`, built from `v0-rebuild` at `bce2867` (code identical to `9ea824e`, plus docs PR #180).
Method: `curl` response checks and a fresh browser profile (Chromium, incognito) driven through the preview browser. No production data was touched. No live payment was made.

Related: `PROJECT_STATUS.md`, `v0-app/docs/growth-v2-staging-verification.md` (scenario numbering below follows that document).

## Results

| # | Check | Result |
|---|-------|--------|
| 1 | Growth V2: consent denied, 4-UTM campaign link and legacy 3-UTM link | **PASS** — after "Essential only" the browser stored only the consent flags (`hegeva:analytics-consent:v1=denied`, `hegeva:usercase-consent:v1=denied`), no `hegeva:campaign:v2` key, no `hegeva:campaign:v1` key, and no PostHog or GA request in the network log. |
| 2 | Growth V2: consent granted, approved 4-UTM link (`/go/fb-small-business`) | **PASS** — `hegeva:campaign:v2` held exactly `campaign_source=facebook`, `campaign_medium=organic`, `campaign_name=hegeva_growth_2026`, `campaign_content=v2_free_tools`. The V1 key `hegeva:campaign:v1` kept the same 4 UTM values. PostHog initialised with the staging token. |
| 3 | Growth V2: legacy 3-UTM link (`/li` -> `/?utm_source=linkedin&utm_medium=organic&utm_campaign=hegeva_growth_2026`) with consent granted | **PASS** — `hegeva:campaign:v2` held only the 3 labels and no `campaign_content`. V1 unchanged. |
| 4 | Growth V2: unknown and mixed campaign (`utm_source=facebook&utm_medium=paid&utm_campaign=unknown_campaign&utm_content=injected&utm_extra=1`) | **PASS** — `hegeva:campaign:v2` was `null` (fail closed). V1 kept its partial value (`utm_source=facebook` only). |
| 5 | Growth V2: revoke consent after a granted session on `/challenge` | **PASS** — after "Essential only", `hegeva:campaign:v2` and `hegeva:campaign:v1` were cleared and the consent flag became `denied`. |
| 6 | Growth V2: storage blocked | **NOT RUN** — needs a browser with storage disabled. |
| 7 | GA4 / PostHog parity counts | **NOT RUN** — PostHog delivery is verified (3 events in the staging project), but no side-by-side GA4 comparison was made. |
| 8 | Staging SEO and indexation | **PASS** — `/` and `/pricing` return `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">`, header `x-robots-tag: noindex, nofollow`, canonical to `https://hegevaai.co.uk/...`, `robots.txt` ends with `User-Agent: *` / `Disallow: /`, `sitemap.xml` is empty (`<urlset>` with no entries). |
| 9 | Registration -> first value -> checkout (Stripe TEST) | **NOT RUN** — see "Stripe" below. |

## Short links

- `/go/[slug]`: 31 slugs are defined in `v0-app/app/go/[slug]/page.tsx`. Tested `/go/li-challenge` and `/go/fb-small-business`: 200 with a meta refresh to the target path with the 4 UTM values. Unknown slugs (for example `/go/unknown-slug`) currently also return a meta refresh to `/challenge` (the route's fallback `routes[slug] || "/challenge"`). Not a new issue; behaviour matches the code.
- Legacy social short links: `/fb`, `/ig`, `/li`, `/sc`, `/tt`, `/yt`, `/reddit` each serve a meta refresh to `/?utm_source=<source>&utm_medium=organic&utm_campaign=hegeva_growth_2026` (3 UTM values, no `utm_content`). The full platform names (`/facebook`, `/tiktok`, etc.) return 404 on staging and on production; the real short paths are the two-letter ones and `/reddit`.
- Staging serves the redirect pages as `200` with a meta refresh, while production serves `/reddit` as `307`. The browser result is the same (redirect after 1 second); it is a difference of static HTML staging.

## Mobile viewport

- 390 x 844 px, tested `/challenge` and `/pricing`: no horizontal overflow (`scrollWidth` = 390), page heading and navigation present, `Get Started` call to action visible. Desktop rendering was not re-checked in this round.

## Stripe

- Staging Worker configuration (`wrangler.staging.jsonc`): `PAYMENT_PROVIDER=stripe`, `PAYMENT_MODE=test`, price IDs set for Premium, Pro and three top-up packs, `STRIPE_PREMIUM_PRICE_ID=price_1U4YwrHH1vUED8ZNhhfKfzNK` and related IDs.
- The Worker reads `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` (see `src/index-ledger.js`). The GitHub `staging` environment has no Stripe secret and the staging deploy workflow does not set one; those values must be Cloudflare Worker secrets on `hegeva-ai-v3-staging`.
- The test checkout (scenario 9) was not executed. It needs: (a) the Stripe test secret key and test webhook secret present on the staging Worker, (b) confirmation that the five price IDs above exist in Stripe **TEST mode** (they look like live-mode IDs; test-mode prices have their own IDs).

## Summary

- Growth V2 shadow behaviour: 5 of 7 browser scenarios pass (1-5); 2 not run (6 storage blocked, 7 GA4/PostHog parity).
- Staging isolation and SEO: pass.
- Still open for the release gate: Stripe TEST checkout end to end, registration with a test account, and the remaining Growth V2 scenarios.
