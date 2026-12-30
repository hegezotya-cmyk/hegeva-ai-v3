# HEGEVA Growth Engine V2 — staging-only verification checklist

Status: **NOT APPROVED FOR ACTIVATION OR PRODUCTION**. This PR adds an inactive offline module and audit; it is not connected to the live V1 analytics handlers. Keep the PR in Draft until owner review.

The candidate browser component now has a **staging-only shadow reader** controlled at build time by `NEXT_PUBLIC_APP_ENV=staging` and `NEXT_PUBLIC_GROWTH_V2_SHADOW_ENABLED=1`. The default is `0`. It writes only the separate V2 session key after consent and emits no V2 GA4/PostHog event. V1 remains the event source. Stage a build with the flag explicitly enabled only after the isolated bindings and test accounts are checked; verify the actual browser bundle and consent scenarios before making any activation decision. Setting the flag in a production build alone cannot enable it.

## Verified build gate

- Execute `node v0-app/scripts/growth-v2-offline-gate.mjs` against the exact PR commit.
- Require all GitHub PR workflows on the latest commit to pass: HEGEVA V0 Build Check, X20 Capability Engine and X20 Edit Capability.
- Run `node v0-app/scripts/growth-v2-existing-link-inventory.mjs` to review aggregate source-defined campaign coverage; this has no network effects.
- **Do not mistake compatibility for launch approval:** `HEGEVA_GROWTH_V2_ACTIVATE_CHECK=1 node v0-app/scripts/growth-v2-existing-link-inventory.mjs` must continue to exit nonzero while `legacyPartial > 0`. Never bypass that guard by changing an environment variable in production.

## Campaign inventory and link review

- Existing first-party source definitions: 31 `/go/[slug]` full four-UTM destinations, 7 historical social short redirects with exactly three UTM values, 1 Challenge share URL.
- The V2 adapter can now recognize 39/39 **code-defined** destinations. Seven historical partial-UTM redirects are special cases with three labels; **no synthetic `utm_content` is ever generated**.
- Confirm the *actual* URLs currently published on Facebook, Instagram, TikTok, LinkedIn, Reddit, YouTube, Snapchat and partner sites from platform/account evidence. This repository inventory alone does not prove off-site publication or measure real visits.
- Compare copied/published URLs with the allowlist and record which legacy links require explicit owner acceptance, remediation or continued V1 support.
- Audit URLs without including personal information, access tokens, subscriber emails or arbitrary URL query values in logs.

## Staging-only browser scenarios

Staging status (21 December 2026): scenarios 1-5 passed on 20 December; scenario 6 (storage blocked) and scenario 7 (GA4/PostHog parity) passed on 21 December after PR #187; scenario 8 passed; scenario 9 passed with a verified test account (registration, email verification, first value with the existing test account, pricing checkout and verified webhook entitlement, plus Top-Up checkout). Details and run IDs: `docs/release/staging-verification-2026-12-20.md`. This is staging evidence only; production activation is still not approved.

1. With analytics consent **denied**, visit a four-field approved campaign and one legacy three-field short link; expect no V2 attribution, no V2 storage, and no V2 analytics network emission.
2. With consent **granted**, visit one approved full tuple; verify four allowed labels only in V2 session storage. Verify old V1 attribution is not changed by the V2 adapter.
3. With consent **granted**, visit each of the seven exact historical partial UTM combinations; verify three labels only, never invented `campaign_content`.
4. Visit duplicated, mixed, unknown, case-variant and extra `utm_*` links; verify fail-closed attribution and safe cleanup of stale V2 values.
5. Revoke analytics consent after a granted session; verify V2 session data is cleared and no subsequent V2 capture occurs.
6. With analytics storage blocked or inaccessible, verify no analytics data is emitted and no uncaught browser error occurs.
7. Compare GA4, PostHog and referral/conversion milestones between V1-only and isolated staging experiments; ensure no duplicate conversions or personally identifying query values. A successful build does not substitute for these checks.
8. Verify staging `robots.txt`, `sitemap.xml`, canonical URLs, and `noindex` decisions using actual staging responses. The offline SEO monitor only evaluates supplied data.
9. Test a real end-to-end registration-to-first-value-to-checkout path with **test-only** credentials and test payment settings; never charge live Stripe or alter live customer records.

## Deployment and rollback rules

- Do not merge this Draft PR, deploy to production, change the existing V1 handlers or enable any analytics events until the owner explicitly approves the corresponding release.
- Staging tests must not reuse production Stripe keys, DB bindings, GA4 property or production PostHog events.
- Record exact git SHA, staging environment, checks, screenshots or run links, and any remediation before asking for activation approval.
- A future guarded integration must be separately reviewed and have an immediate rollback to existing V1 attribution.
- Keep external spend at £0; never activate premium runners, paid test platforms or subscriptions.
