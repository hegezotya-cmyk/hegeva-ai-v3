# HEGEVA release status — 31 December 2026

## 31 December 2026 release audit

- PR #208 is open and ready for review, with all three associated GitHub workflow runs successful. It changes regression coverage and CI only; it does not change product behavior or deploy.
- PR #144 remains an open draft and is not ready for release.
- Cloudflare production Worker `hegeva-ai-v3`: version `da2c9cb0`, 100% traffic, deployed 30 December 2026 at 22:56 UTC by Wrangler/API token. The dashboard does not show a linked Git commit.
- Cloudflare staging Worker `hegeva-ai-v3-staging`: version `0ed39006`, 100% traffic, deployed 29 December 2026 at 14:24 UTC by Wrangler. Its D1 binding is `hegeva-ai-staging-db`.
- The staging deployment is older than production. The dashboard deployment history does not establish the source commit for either manual deployment, so production/staging source parity remains unverified.
- Staging and production D1 histories diverge after row 31. Staging row 32 is `0032_stripe_terminal_effect_outbox.sql`; production rows 32–35 are `0032_workspace_sync_version.sql`, `0033_stripe_customer_auth_user_guards.sql`, `0034_stripe_refund_review.sql` and `0032_assistant_operation_results.sql`. A read-only `sqlite_master` check found `stripe_terminal_effect_outbox` in staging and `assistant_operation_results` in production. On `v0-rebuild`, `migrations/0032_assistant_operation_results.sql` exists; the three production-only filenames `0032_workspace_sync_version.sql`, `0033_stripe_customer_auth_user_guards.sql` and `0034_stripe_refund_review.sql`, plus the staging-only `0032_stripe_terminal_effect_outbox.sql`, were not found at their expected `migrations/` paths. The current `v0-rebuild` Assistant API reads and writes `assistant_operation_results` in `src/assistant-quota.js`, while the staging database does not yet contain that table. Do not deploy current API code to staging before applying and verifying its matching migration; do not apply migrations until the current migration directory and both remote ledgers are reconciled. This audit did not run migrations, deploy code, change settings, or merge PRs.
- Next release work: identify the exact production source revision, then run the protected release workflow from `v0-rebuild` with staging verification before any production deployment. D1 remote-state review must precede any migration.

## 22 December 2026 update

- Merged into `v0-rebuild`: PR #199 (`9d197bd`, isolated Stripe Sandbox relay, replaces #146), PR #200 (`0ed8b8f`, published campaign labels and legacy referrer exclusion, replaces #85), PR #201 (`9f018c1`, message drafts link to planner tasks and owner discard for pending actions, replaces #76), PR #202 (`7857f42`, growth conversion measurement repair, replaces #88) and PR #203 (`71c3347`, interactive Higgsfield 3D homepage preview, replaces #170). The old PRs #146, #85, #76, #88 and #170 were closed with a comment. No force-push was used.
- Production UI deploy for these merges: `HEGEVA V0 UI Auto Deploy` run `50944744785` succeeded (head `71c3347`, production environment approval `27649646956`).
- Production CSP fix (owner-approved, 22 December): PR #204 (`fbf3e98`) allows `https://fonts.googleapis.com` in `style-src` and `https://fonts.gstatic.com` in `font-src`. The Usercase plugin requests the Noto Sans KR stylesheet after consent; the old CSP blocked it. PR checks (`build-check`, `verify-capability-engine`, `verify-edit-capability`) passed. `HEGEVA V0 UI Auto Deploy` run `51012065733` succeeded after production environment approval.
- Production browser check after the CSP fix (Playwright, real User-Agent, `/`, `/pricing`, `/ai-for-small-business`): after the consent click the Noto Sans KR stylesheet and the `fonts.gstatic.com` woff2 font returned HTTP 200; 0 CSP console errors and 0 other console errors; the Usercase widget started (`UsercaseInitialized`, `#eb-plugin`).
- Local checks for PR #204: `usercase-consent-audit.mjs`, `customer-reengagement-audit.mjs` and `production-surface-audit.mjs` PASS; local Playwright check on the same three pages showed the stylesheet HTTP 200 and 0 CSP errors.
- Usercase live check before the CSP fix (22 December): the widget starts on the public pages after consent (plugin script, `core.js`, widget condition, WebSocket, session cookie, `DIV#eb-plugin`); the plugin asks for `https://fonts.googleapis.com/css2?family=Noto+Sans+KR...`; headless Chromium with a bot User-Agent is detected by UserCase and the widget does not start.
- Open PRs: **2 Draft** against `v0-rebuild` — #81 and #144. #81 stays blocked: its description says the live quality acceptance failed and forbids merge and production deploy. #144 stays NOT READY: placeholder D1 UUID, no approved HubSpot requirement, draft with no automatic merge or deploy. Latest `v0-rebuild`: `fbf3e98`.

## 21 December 2026 update

- Merged into `v0-rebuild`: PR #187 (`fix/staging-storage-consent-csp`, merge `68cf7d2`: guarded browser storage in `analytics-consent.tsx` and `lib/i18n/provider.tsx`, CSP `connect-src` allows `https://eu-assets.i.posthog.com`), PR #188 (`fix/staging-billing-duplicate-checkout`, merge `038e260`: `POST /api/billing/checkout` returns 409 `alreadySubscribed` for `active`/`trialing`/`past_due`/`paused` subscriptions and the pricing page shows a localized message) and PR #189 (verification docs, merge `27ae9a9`). Latest `v0-rebuild`: `27ae9a9`.
- Staging verification is complete (details: `docs/release/staging-verification-2026-12-20.md`): Growth V2 scenario 6 (blocked storage) PASS, scenario 7 (GA4/PostHog parity, 8 = 8 events, 0 CSP errors) PASS, scenario 9 PASS — new test account registered, verification link opened, `basic` plan, `/pricing` "Choose plan" -> Stripe TEST Checkout (Premium £14.99/month) -> test card -> `/account` -> verified webhook `plan=premium`, `subscriptionStatus=active`. Top-Up checkout (100 credits) and the duplicate-checkout 409 guard were also verified on staging.
- Staging deploys: runs `50803893148` (`deploy-ui`), `50860443054` (`deploy-ui`) and `50862120835` (`deploy-api-no-migrate`) all succeeded. Note: `deploy-ui` updates only the Next.js UI; API Worker changes need `deploy-api-no-migrate` or `full`.
- Staging cleanup: the 3 active TEST subscriptions on the test accounts were cancelled in the Stripe customer portal (they stop at period end, 20/21 January 2027); the test accounts remain in the staging database.
- Production release (owner-approved, 21 December):
  - UI: `HEGEVA V0 UI Auto Deploy` run `50860443459` on `v0-rebuild` — build, deploy and production smoke passed (PR #187 and PR #188 UI changes).
  - API Worker: `HEGEVA Cloudflare Release` run `50868541346` (`stage=deploy-api`) — preflight, Sentry source maps, API deploy and live smoke passed (PR #188 guard). No D1 migration was needed.
  - Production read-only checks: unauthenticated `POST /api/billing/checkout` returns 401; the `/pricing` client bundle contains the new already-subscribed message.
  - Production browser check (desktop 1366 x 1000 and mobile 390 x 844): `/pricing` renders all four plans with "Sign in to continue" buttons; the consent banner shows and "Essential only" closes it, storing `denied` flags; no analytics request was sent before consent; 0 pageerror and 0 console errors; no horizontal overflow.
- Local checks for PR #188: `node --check src/index.js`, `billing-readiness-audit`, `money-test-audit`, `security-guard-audit`, `npx tsc --noEmit` and the `HEGEVA Staging Deploy` verify job passed.
- Dependency advisories resolved (PR #191, `fix/dependency-advisories-2026-12-21`, merge `2e8b69e`): `sharp` 0.35.5 -> 0.35.6 (brings `semver` 7.8.6), `npm` override `terser` 5.46.0 -> 5.51.4; `@opennextjs/cloudflare` stays at 1.21.0 (no breaking downgrade). `npm audit` in `v0-app` now reports 0 vulnerabilities (previously 5 moderate). Verified with `npx tsc --noEmit`, `npm run build`, `npm run cf:build` (all exit 0) and PR #191 CI checks (build-check, verify-capability-engine, verify-edit-capability pass).
- Production UI deploy for PR #191: `HEGEVA V0 UI Auto Deploy` run `50872096011` on `v0-rebuild` — X20 stability check, TypeScript check, production build, OpenNext build, deploy and production smoke passed; `https://hegevaai.co.uk/pricing` returns HTTP 200.

- Open PR cleanup and refresh (21 December 2026, owner-approved): merged #97 (`4313112`), #84 (`1bfc88b`), #165 (`2e855a3`), #172 (`27dc311`) and #75 (`746badd`); production UI deploy run `50878997556` succeeded. Rebased and merged as new PRs: #195 (`1328978`, replaces #114 and #113), #196 (`1e14dad`, replaces #115) and #197 (`efe78a1`, replaces #92; adds the D1 `stripe_checkout_lock` on top of the 409 guard). Merged docs: #193 (`51f9199`), #194 (`beb980c`). Closed with a comment: #38, #101, #112, #110, #89, #95, #114, #113, #115, #92. Latest `v0-rebuild`: `efe78a1`.
- Release of the refreshed API changes (21 December 2026, owner-approved): staging `HEGEVA Staging Deploy` `deploy-api-no-migrate` run `50882233445` and `smoke` run `50883709408` succeeded. Production `HEGEVA Cloudflare Release` `stage=deploy-api` run `50885992151` succeeded (preflight, Sentry debug IDs and source maps, API Worker deploy, live smoke). Production read-only checks: unauthenticated `POST /api/billing/checkout` -> HTTP 401; `https://hegevaai.co.uk/pricing` -> HTTP 200. Local checks: both new Stripe guard tests PASS, `npm run worker:check` exit 0; PR checks: `build-check`, `verify-capability-engine`, `verify-edit-capability` and `stripe-duplicate-checkout` pass.

## Baseline (20 December 2026 snapshot)

- Latest commit on `v0-rebuild`: `9ea824e8665af7d98cd101598380fae65f9edd1f` (2026-12-20), merge of PR #157.
- Merged into `v0-rebuild` on 20 December: PR #179 (staging PostHog configuration, `e56eaf7`), #168 (Hungarian invoice paraphrases + Assistant identity CI, `20d36b7`) and #157 (Client Portal staging log privacy check in PR build, `9ea824e`). The push Build Check runs on both merge commits (`50687078280`, `50687125695`) passed.
- Earlier in December: PR #174 (Growth Engine V2 modules), #175 (homepage visual contract), #176 (consent-gated Usercase analytics), #177 (Stripe lifecycle release candidate) and #178 (allow Usercase WebSocket in CSP `connect-src`) merged into `v0-rebuild`.

## Local verification (20 December 2026, Windows, Node v22.23.2, npm 10.9.8)

- `npm ci` (root): passed, 117 packages, 0 vulnerabilities.
- `npm ci` (`v0-app`, exact lockfile): passed, 674 packages, 5 moderate advisories reported by npm.
- `npx tsc --noEmit` (`v0-app`): passed.
- `npm run build` (`v0-app`, `next build`): passed; all routes compiled.
- `npm run worker:check`: passed (all checks and 13/13 Core tests).
- `npm run deploy:dry-run`: passed; Wrangler loaded the Worker configuration.
- `npm audit` (`v0-app`): 5 moderate, 0 high, 0 critical. Findings are in the OpenNext tool chain (`@opennextjs/cloudflare` -> `@opennextjs/aws` -> `@node-minify/terser` -> `terser`, plus `semver`). npm's suggested remediation is a breaking downgrade of `@opennextjs/cloudflare` to 0.2.1 and was not applied.
- `npm run release:check`: passed (exit 0) on `9ea824e` after the #168 and #157 merges. This ran `worker:check`, local D1 migrations, `deploy:dry-run`, the full `audit:roadmap` suite, `tsc --noEmit`, `next build` and the OpenNext `cf:build` (`.open-next/worker.js` produced, static HTML staged).
- Not run locally: staging checks, browser/E2E tests.

## Staging

- Staging deploy `HEGEVA Staging Deploy` (`deploy-ui`, run `50685373952`) completed successfully on `v0-rebuild` (`e56eaf7`): `verify`, `preflight`, `deploy` and the guarded `release:smoke` suite passed.
- Staging PostHog is live. The `staging` environment secret `STAGING_POSTHOG_PROJECT_KEY` holds the token of the isolated PostHog EU project ("HEGEVA Staging", project ID 409923, account `hegevaai85@gmail.com`). The workflow sets `NEXT_PUBLIC_POSTHOG_HOST` to `https://eu.i.posthog.com` (the consent component requires this exact address).
- PostHog event delivery verified in a browser on 20 December: after accepting "Allow optional analytics" on `https://staging.hegevaai.co.uk`, the staging project received 3 events from the staging host (`Pageview` on `/pricing`, `landing_page_view` on `/`, `Pageview` on `/`). The production site does not serve the staging token.
- Staging unit audits `scripts/staging-isolation-audit.mjs` and `v0-app/scripts/staging-topup-config-test.mjs` passed.

## Open pull requests (snapshot from 21 December 2026, evening — after the refresh and merge pass)

- 7 open: all Draft, all target `v0-rebuild`: #170, #146, #144, #88, #85, #81, #76.
- Closed 36 stale or superseded PRs on 21 December: #100, #117, #118, #86, #13, #12, #11 and 29 old-base drafts.
- No ready PR is open.
- Merged earlier on 21 December: #97 (`4313112`), #84 (`1bfc88b`), #165 (`2e855a3`), #172 (`27dc311`), #75 (`746badd`). Rebased and merged as new PRs: #195 (`1328978`, replaces #114 and #113), #196 (`1e14dad`, replaces #115), #197 (`efe78a1`, replaces #92; adds the D1 `stripe_checkout_lock` on top of the 409 guard). Closed with a comment: #38, #101, #112, #110, #89, #95, #114, #113, #115, #92. Latest `v0-rebuild`: `efe78a1`.
- Remaining drafts: #146 (sandbox relay harness, clean), #170, #144, #88, #85, #81, #76 (need product decision and rebase).
- Detailed triage: `docs/release/open-pr-triage-2026-12-21.md`.

## Release blockers (21 December 2026)

1. **Growth Engine V2 is not approved for activation.** The nine staging browser scenarios were executed on staging, but activation still requires explicit owner approval and a separate guarded integration review (see `v0-app/docs/growth-v2-staging-verification.md`). The staging build runs the V2 shadow reader (`STAGING_GROWTH_V2_SHADOW_ENABLED=1`); V1 remains the only event source. Decision pack: `docs/release/growth-v2-activation-decision-2026-12-21.md`. The activation check exits 1 because 7 historical short links carry three UTM labels (`legacyPartial=7`; 39/39 links compatible, offline gate 67/67 pass).
2. **Owner sign-off is required** for published external campaign links, the seven historical three-UTM redirects, staging/production binding isolation and rollback before Growth V2 activation.

## Decision

- PR #187, PR #188 and PR #191 are released to production (21 December 2026) after owner approval; staging and production gates for these changes passed.
- The refreshed API changes (#195, #196, #197) are on staging and in production (21 December 2026, owner-approved); the staging and production release runs passed.
- Growth Engine V2 activation remains **NO-GO** until the owner approves it and blockers 1–2 are closed or accepted.
- Next recommended steps: decide on the 7 remaining draft PRs (#146 sandbox relay; #170, #144, #88, #85, #81, #76 need product decision and rebase) and on Growth V2 activation (`docs/release/growth-v2-activation-decision-2026-12-21.md`).
