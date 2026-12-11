# Growth Engine V2 status — 11 December 2026

## Baseline

- PR #174 is open and Draft at `410c4ec6bb3f27939163bafc1ad576263bfa7b9d`, targeting `v0-rebuild` at `459e3387b1c9dd7f0600c12f6424c059cb7e0c05`.
- Three GitHub checks on that original PR HEAD succeeded. They do not cover the local changes below.
- This isolated checkout preserves the owner's modified `v0-rebuild` worktree separately. The tested candidate is committed locally on `feature/growth-engine-v2`; a branch push was rejected by automatic approval review because push and resulting CI require explicit owner approval under the standing restriction. GitHub was read again after rejection: PR HEAD remained `410c4ec6bb3f27939163bafc1ad576263bfa7b9d`, Draft and open. No PR push, merge, staging deployment or production deployment has occurred from this checkout.

## Local candidate and evidence

- Staging-only, default-disabled V2 shadow reader is wired into the consent component. It uses a separate session key and never emits its own GA4/PostHog event; V1 remains the event source. Withdrawal synchronously clears V2 data in the enabled candidate.
- Blocked session storage now fails closed. Local Growth V2 offline gate: **67/67 passed**. `npx tsc --noEmit`: passed. Staging-flagged `npm run build`: passed before the later canonical additions.
- Initial v0-app `npm ci` installed 660 packages and reported **14 vulnerabilities (1 critical, 4 high, 9 moderate)**. An in-range `npm audit fix` changed the isolated v0-app lockfile; exact-lock `npm ci` then installed 674 packages. A subsequent `npm audit --audit-level=high` exited 0 with **4 moderate** OpenNext/Terser dependency-chain findings. npm's suggested `--force` remediation would downgrade OpenNext to a breaking release and was not applied. The root lockfile was also updated in range: exact-lock root `npm ci` and `npm audit --audit-level=high` reported **0 vulnerabilities**.
- After those locked dependency changes, the Growth V2 offline gate passed **67/67**, and the staging-flagged Next.js build exited 0. The generated `/pricing` HTML contains `https://hegevaai.co.uk/pricing` as its canonical. Root staging isolation audit and `npm run worker:check` exited 0. The first OpenNext attempt failed because Codex supplied a malformed sandbox TEMP URL; a retry with a workspace-local TEMP succeeded and staged static HTML. No remote build or workflow has run for these edits.
- Read-only staging GET checks: homepage, `/robots.txt`, `/sitemap.xml`, `/challenge` and `/pricing` returned 200. `/challenge` had its own canonical URL; `/pricing` inherited the homepage canonical. A local `/pricing` route layout was added to correct that confirmed metadata issue. `/contact` and `/enterprise` already have dedicated canonical metadata and were left unchanged. The deployed staging response is unchanged.

## Release blockers

- The modified branch has not been pushed or staged. Explicit owner approval for the exact feature-branch push and its free public-repository CI checks is required before the new commit can be verified in GitHub. Actual V2 browser consent, seven short-link, GA4/PostHog parity, registration, customer/quote/invoice, Stripe TEST, desktop/mobile and security E2E tests remain unverified.
- Staging workflow currently leaves PostHog token and host empty. No live PostHog parity is possible until a separate isolated staging destination is verified and configured. Never send test events to production analytics.
- Dependency advisories must be resolved or explicitly assessed and the exact lockfile retested. Build, OpenNext, CI and SEO responses must be rerun after final local edits.
- Published external campaign links, seven historical exceptions, staging/production binding isolation and rollback require owner sign-off. The 39/39 count describes source-defined routes only.
- **NO-GO** for production. Present exact PR SHA, deployment target and rollback for final owner approval only after all mandatory staging gates pass.
