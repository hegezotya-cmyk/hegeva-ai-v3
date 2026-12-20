# HEGEVA release status — 20 December 2026

## Baseline

- Latest commit on `v0-rebuild`: `f03bcd1bb5478df56290466658f9832e39c008bd` (2026-12-18), merge of PR #178 (allow Usercase WebSocket in CSP `connect-src`). GitHub reports its check runs as passed.
- Since the previous status (11 December): PR #174 (Growth Engine V2 modules), #175 (homepage visual contract), #176 (consent-gated Usercase analytics), #177 (Stripe lifecycle release candidate) and #178 merged into `v0-rebuild`.
- No remote branch has a newer commit than `v0-rebuild`.

## Local verification (20 December 2026, Windows, Node v22.23.2, npm 10.9.8)

- `npm ci` (root): passed, 117 packages, 0 vulnerabilities.
- `npm ci` (`v0-app`, exact lockfile): passed, 674 packages, 5 moderate advisories reported by npm.
- `npx tsc --noEmit` (`v0-app`): passed.
- `npm run build` (`v0-app`, `next build`): passed; all routes compiled.
- `npm run worker:check`: passed (all checks and 13/13 Core tests).
- `npm run deploy:dry-run`: passed; Wrangler loaded the Worker configuration.
- `npm audit` (`v0-app`): 5 moderate, 0 high, 0 critical. Findings are in the OpenNext tool chain (`@opennextjs/cloudflare` -> `@opennextjs/aws` -> `@node-minify/terser` -> `terser`, plus `semver`). npm's suggested remediation is a breaking downgrade of `@opennextjs/cloudflare` to 0.2.1 and was not applied.
- Not run locally: staging checks, browser/E2E tests.
- `npm run release:check`: passed (exit 0) on 2026-12-20. This ran `worker:check`, local D1 migrations, `deploy:dry-run`, the full `audit:roadmap` suite, `tsc --noEmit`, `next build` and the OpenNext `cf:build` (`.open-next/worker.js` produced, static HTML staged).

## Open pull requests (60)

- 52 are Draft. 25 target `v0-rebuild`; the rest target old integration/growth/recovery branches from September–November.
- Ready and mergeable into `v0-rebuild` (clean, not Draft): #168 (Hungarian invoice paraphrases + Assistant identity CI), #157 (Client Portal staging log privacy check in PR build). Both are waiting for owner review.
- Ready but conflicting with `v0-rebuild`: #115 (privacy-first staging Sentry monitoring).
- Older ready PRs against old base branches: #95, #38, #11, #12, #13.
- Detailed triage: `docs/release/open-pr-triage-2026-12-20.md`.

## Release blockers

1. **Fresh staging verification is missing.** The V2 browser consent, seven short-link, GA4/PostHog parity, registration, customer/quote/invoice, Stripe TEST, desktop/mobile and security E2E checks have not been executed on the current code.
2. **Staging analytics configuration is prepared but not yet deployed.** On 2026-12-20 the `staging` environment secret `STAGING_POSTHOG_PROJECT_KEY` was set to the token of a new isolated PostHog EU project ("HEGEVA Staging", project ID 409923, account `hegevaai85@gmail.com`). The staging workflow reads this secret and uses the host `https://eu.i.posthog.com` (the consent component requires this exact address). The workflow change must be merged and the staging UI deployed before the staging site sends any PostHog events. Live PostHog parity can then be measured in this separate project.
3. **Growth Engine V2 is not approved for activation.** `v0-app/docs/growth-v2-staging-verification.md` lists nine staging browser scenarios that are still unexecuted and requires explicit owner approval before activation.
4. **Dependency advisories.** 5 moderate findings in the `v0-app` OpenNext tool chain remain open; remediation needs either an upstream fix in a compatible release or an explicit risk assessment.
5. **Owner sign-off is required** for published external campaign links, the seven historical three-UTM redirects, staging/production binding isolation and rollback.

## Decision

- **NO-GO** for production release until the staging gates above pass and the owner approves the release.
- Next recommended steps: review/merge #168 and #157, resolve or drop the stale Draft PRs, run the full `release:check` and the staging E2E suite with test credentials, then re-evaluate blockers.
