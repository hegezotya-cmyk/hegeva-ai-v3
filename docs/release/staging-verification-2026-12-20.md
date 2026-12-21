# Staging verification — 20 December 2026

Target: `https://staging.hegevaai.co.uk`, built from `v0-rebuild` at `bce2867` (code identical to `9ea824e`, plus docs PR #180).
Method: `curl` response checks and a fresh browser profile (Chromium, incognito) driven through the preview browser. No production data was touched. No live payment was made.

Follow-up (21 December 2026): staging was re-tested after PR #187 (merge `68cf7d2`: blocked-storage and CSP fixes) and PR #188 (merge `038e260`: duplicate-checkout guard). Staging deploy runs: `50803893148` (`deploy-ui`), `50860443054` (`deploy-ui`), `50862120835` (`deploy-api-no-migrate`); all verify, preflight and deploy jobs succeeded.

Related: `PROJECT_STATUS.md`, `v0-app/docs/growth-v2-staging-verification.md` (scenario numbering below follows that document).

## Results

| # | Check | Result |
|---|-------|--------|
| 1 | Growth V2: consent denied, 4-UTM campaign link and legacy 3-UTM link | **PASS** — after "Essential only" the browser stored only the consent flags (`hegeva:analytics-consent:v1=denied`, `hegeva:usercase-consent:v1=denied`), no `hegeva:campaign:v2` key, no `hegeva:campaign:v1` key, and no PostHog or GA request in the network log. |
| 2 | Growth V2: consent granted, approved 4-UTM link (`/go/fb-small-business`) | **PASS** — `hegeva:campaign:v2` held exactly `campaign_source=facebook`, `campaign_medium=organic`, `campaign_name=hegeva_growth_2026`, `campaign_content=v2_free_tools`. The V1 key `hegeva:campaign:v1` kept the same 4 UTM values. PostHog initialised with the staging token. |
| 3 | Growth V2: legacy 3-UTM link (`/li` -> `/?utm_source=linkedin&utm_medium=organic&utm_campaign=hegeva_growth_2026`) with consent granted | **PASS** — `hegeva:campaign:v2` held only the 3 labels and no `campaign_content`. V1 unchanged. |
| 4 | Growth V2: unknown and mixed campaign (`utm_source=facebook&utm_medium=paid&utm_campaign=unknown_campaign&utm_content=injected&utm_extra=1`) | **PASS** — `hegeva:campaign:v2` was `null` (fail closed). V1 kept its partial value (`utm_source=facebook` only). |
| 5 | Growth V2: revoke consent after a granted session on `/challenge` | **PASS** — after "Essential only", `hegeva:campaign:v2` and `hegeva:campaign:v1` were cleared and the consent flag became `denied`. |
| 6 | Growth V2: storage blocked | **PASS (21 Dec)** — with `localStorage` and `sessionStorage` access blocked (throwing), `/go/fb-small-business`, `/pricing`, `/login?mode=register` and `/` loaded, the consent bar appeared, 0 `pageerror` and 0 console errors; "Allow optional analytics" closed the bar. Fixed in PR #187: guarded storage helpers in `analytics-consent.tsx` and guarded `localStorage` access in `lib/i18n/provider.tsx`. |
| 7 | GA4 / PostHog parity counts | **PASS (21 Dec)** — after PR #187 added `https://eu-assets.i.posthog.com` to CSP `connect-src` in `next.config.mjs`, 4 test steps emitted 8 GA4 events and 8 PostHog events; `window.dataLayer` matched; 0 CSP errors, 0 other console errors, 0 `pageerror`. |
| 8 | Staging SEO and indexation | **PASS** — `/` and `/pricing` return `<meta name="robots" content="noindex, nofollow, noarchive, nosnippet">`, header `x-robots-tag: noindex, nofollow`, canonical to `https://hegevaai.co.uk/...`, `robots.txt` ends with `User-Agent: *` / `Disallow: /`, `sitemap.xml` is empty (`<urlset>` with no entries). |
| 9 | Registration -> first value -> checkout (Stripe TEST) | **PASS (21 Dec)** — registered a new test account, opened the verification link from the test mailbox (redirected to `/email-verification?status=verified`), and logged in to a `basic` plan (50 AI messages). On `/pricing` the Premium "Choose plan" button called `POST /api/billing/checkout {"plan":"premium","mode":"test"}` and redirected to `checkout.stripe.com` (Hegevaai sandbox, HEGEVA AI Premium £14.99/month). Test-card payment returned to `/account`; the verified webhook set `plan=premium`, `subscriptionStatus=active`, `webhookVerified=true`, `currentPeriodEnd=2027-01-21`. First value (`first_customer_created`, `/business/customers`, cloud saved and synced) was verified earlier with the existing test account. 0 `pageerror`. |

## Short links

- `/go/[slug]`: 31 slugs are defined in `v0-app/app/go/[slug]/page.tsx`. Tested `/go/li-challenge` and `/go/fb-small-business`: 200 with a meta refresh to the target path with the 4 UTM values. Unknown slugs (for example `/go/unknown-slug`) currently also return a meta refresh to `/challenge` (the route's fallback `routes[slug] || "/challenge"`). Not a new issue; behaviour matches the code.
- Legacy social short links: `/fb`, `/ig`, `/li`, `/sc`, `/tt`, `/yt`, `/reddit` each serve a meta refresh to `/?utm_source=<source>&utm_medium=organic&utm_campaign=hegeva_growth_2026` (3 UTM values, no `utm_content`). The full platform names (`/facebook`, `/tiktok`, etc.) return 404 on staging and on production; the real short paths are the two-letter ones and `/reddit`.
- Staging serves the redirect pages as `200` with a meta refresh, while production serves `/reddit` as `307`. The browser result is the same (redirect after 1 second); it is a difference of static HTML staging.

## Mobile viewport

- 390 x 844 px, tested `/challenge` and `/pricing`: no horizontal overflow (`scrollWidth` = 390), page heading and navigation present, `Get Started` call to action visible. Desktop rendering was not re-checked in this round.

## Stripe

- Staging Worker configuration (`wrangler.staging.jsonc`): `PAYMENT_PROVIDER=stripe`, `PAYMENT_MODE=test`, price IDs set for Premium, Pro and three top-up packs, `STRIPE_PREMIUM_PRICE_ID=price_1U4YwrHH1vUED8ZNhhfKfzNK` and related IDs.
- The Worker reads `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` (see `src/index-ledger.js`). The GitHub `staging` environment has no Stripe secret and the staging deploy workflow does not set one; those values must be Cloudflare Worker secrets on `hegeva-ai-v3-staging`.
- The test secrets are present on the staging Worker and the configured prices exist in Stripe TEST mode. Staging dashboard: `https://dashboard.stripe.com/test/dashboard` (account "Hegevaai sandbox").
- Checkout and webhook: `POST /api/billing/checkout` creates a TEST Checkout Session; only verified webhook events change entitlement (`checkout.session.completed`, `invoice.paid`, `customer.subscription.updated`/`deleted`).
- `deploy-ui` deploys only the Next.js UI. Changes in `src/index.js` (API Worker `hegeva-ai-v3-staging`) need `stage=deploy-api-no-migrate` or `stage=full`.
- Duplicate-checkout finding and fix (PR #188, verified 21 Dec): repeated `POST /api/billing/checkout` calls created two active TEST subscriptions for the same customer. The endpoint now returns 409 with `alreadySubscribed: true` when `stripe_customers.subscriptionStatus` is `active`, `trialing`, `past_due` or `paused`; the pricing page shows a localized message and stays on `/pricing`. Verified on staging with the existing test account (direct call 409, UI click 409, no Stripe redirect, 0 `pageerror`).
- Top-Up checkout (existing test account, `/pricing` `#assistant-topup`): "Small · 100 credits · £1.99" opened Stripe TEST checkout; after test-card payment the webhook credited 100 credits (`assistantTopUpCredits` 0 -> 100, plan stayed `premium`).
- Cleanup 21 Dec: the 3 active TEST subscriptions (2 on the existing test account, 1 on the new test account) were cancelled in the Stripe customer portal; each shows "Plan cancelled" and stops at period end (20 or 21 January 2027). Test accounts remain in the staging database. The temporary test scripts and screenshots were removed.

## Summary

- Growth V2 shadow behaviour: 7 of 7 browser scenarios pass (1-5 on 20 December, 6-7 on 21 December after PR #187).
- Staging isolation and SEO: pass.
- End-to-end journey: registration, e-mail verification, first value, pricing checkout (Premium), Top-Up checkout and verified webhook entitlement all pass on staging in Stripe TEST mode.
- No open staging item from this verification. The PR #187 and PR #188 fixes are merged into `v0-rebuild`; production was not touched.
