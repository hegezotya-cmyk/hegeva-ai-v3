# HEGEVA release status — 20 December 2026

## Baseline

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

## Open pull requests (58)

- 52 are Draft. 23 target `v0-rebuild`; 35 target old integration/growth/recovery branches from September–November.
- Ready and mergeable: none against `v0-rebuild`.
- Ready but conflicting with `v0-rebuild`: #115 (privacy-first staging Sentry monitoring).
- Older ready PRs against old base branches: #95, #38, #13, #12, #11.
- Detailed triage: `docs/release/open-pr-triage-2026-12-20.md`.

## Release blockers

1. **Fresh staging verification is missing.** The V2 browser consent, seven short-link, GA4/PostHog parity, registration, customer/quote/invoice, Stripe TEST, desktop/mobile and security E2E checks have not been executed on the current code. The guarded `release:smoke` suite and the PostHog delivery check passed, but they do not replace the browser E2E checks.
2. **Growth Engine V2 is not approved for activation.** `v0-app/docs/growth-v2-staging-verification.md` lists nine staging browser scenarios that are still unexecuted and requires explicit owner approval before activation. The staging build runs the V2 shadow reader (`STAGING_GROWTH_V2_SHADOW_ENABLED=1`); V1 remains the only event source.
3. **Dependency advisories.** 5 moderate findings in the `v0-app` OpenNext tool chain remain open; remediation needs either an upstream fix in a compatible release or an explicit risk assessment.
4. **Owner sign-off is required** for published external campaign links, the seven historical three-UTM redirects, staging/production binding isolation and rollback.

## Decision

- **NO-GO** for production release until the staging gates above pass and the owner approves the release.
- Next recommended steps: run the staging browser E2E checks (Growth V2 scenarios, short links, SEO metadata on staging, desktop/mobile, registration to checkout with Stripe TEST), collect owner sign-offs, resolve or close the stale Draft PRs, then re-evaluate blockers.
