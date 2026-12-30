# Growth Engine V2 activation — decision pack (21 December 2026)

Current decision: **NO-GO**. Growth Engine V2 is not approved for activation on staging or production.

This document collects the evidence, the open owner decisions and the rollback steps so the owner can decide.

## 1. What is in the codebase today

- V2 modules live in `v0-app/lib/growth-v2/`: approved campaign registry, consent-safe campaign attribution, legacy short-link compatibility, shadow comparison, SEO health monitor. They are offline modules with no network calls and no V1 imports (enforced by the offline gate).
- The only browser connection is a **staging-only shadow reader** in `v0-app/components/analytics-consent.tsx`. It runs only when both build flags are set: `NEXT_PUBLIC_APP_ENV=staging` and `NEXT_PUBLIC_GROWTH_V2_SHADOW_ENABLED=1`.
- The shadow reader writes only the separate V2 session key (`hegeva:campaign:v2`) after consent. It emits no V2 GA4 or PostHog event. V1 remains the only event source.
- Staging deploy sets `NEXT_PUBLIC_APP_ENV=staging` and reads `vars.STAGING_GROWTH_V2_SHADOW_ENABLED` (currently `1` in the `staging` environment). The production UI workflow sets neither variable, and the `production` environment has no variables, so a production build cannot enable the shadow reader.
- A real activation (V2 as event source) needs a separate guarded integration change and its own review. It is not a flag flip.

## 2. Staging evidence

Details and run IDs: `docs/release/staging-verification-2026-12-20.md` and `v0-app/docs/growth-v2-staging-verification.md`.

| Area | Result |
|------|--------|
| Scenario 1 (consent denied, no V2 attribution or storage) | PASS (20 Dec) |
| Scenario 2 (consent granted, approved tuple only) | PASS |
| Scenario 3 (legacy key not modified) | PASS |
| Scenario 4 (consent withdrawal clears V2) | PASS |
| Scenario 5 (storage blocked fails closed) | PASS |
| Scenario 6 (blocked storage) | PASS (21 Dec, after PR #187) |
| Scenario 7 (GA4/PostHog parity: 8 = 8 events, 0 CSP errors) | PASS (21 Dec, after PR #187) |
| Scenario 8 | PASS |
| Scenario 9 (new account: registration, email verification, `basic` plan, Stripe TEST Checkout Premium, verified webhook `plan=premium`, `subscriptionStatus=active`, plus Top-Up checkout and duplicate-checkout 409 guard) | PASS |
| Staging deploy runs | `50803893148`, `50860443054` (`deploy-ui`), `50862120835` (`deploy-api-no-migrate`) all succeeded |
| Production release of related fixes (owner-approved) | UI run `50860443459` (PR #187 + #188), API run `50868541346` (`stage=deploy-api`), UI run `50872096011` (PR #191) all succeeded |

Staging test accounts remain in the staging database. Their 3 TEST subscriptions were cancelled in the Stripe customer portal and end at period end (20/21 January 2027).

## 3. Local gate results (run 21 December 2026, `v0-rebuild` at `e1b4863`, read-only)

| Command (`cwd: v0-app`) | Result |
|-------------------------|--------|
| `node scripts/growth-v2-offline-gate.mjs` | PASS — 67/67 offline tests pass, `HEGEVA Growth V2 readiness: PASS` |
| `node scripts/growth-v2-existing-link-inventory.mjs` | 39 code-defined links: 39 compatible, 0 review required, 7 legacy partial (`short`: 7, `go`: 31, `share`: 1; 0 uncovered); exit 0 |
| `HEGEVA_GROWTH_V2_ACTIVATE_CHECK=1 node scripts/growth-v2-existing-link-inventory.mjs` | exit 1 — `BLOCKED: existing campaigns need compatibility or legacy-shortlink staging approval; do not activate V2 attribution.` |

The 7 legacy partial entries are the seven historical short redirects that carry three UTM labels. The activation check stays blocked until the owner accepts them as a legacy compatibility exception.

## 4. Owner decisions needed

1. **Activation direction.** Keep V2 inactive (current NO-GO) or approve drafting a separate guarded integration PR that makes V2 the event source.
2. **Legacy three-UTM redirects.** Accept the 7 historical short redirects as a legacy compatibility exception (the remaining activation-check blocker), or stop using them.
3. **Published external campaign links.** Sign off that the external campaign links use only approved four-label tuples; any change needs a new registry decision.
4. **Staging/production binding isolation.** Confirm that staging keeps its own database, PostHog project, Stripe TEST keys and bindings after the recent deploy workflow changes.
5. **Rollback approval.** Approve the rollback conditions and steps in section 5 before any activation change merges.

## 5. Rollback

Current state:
- Production: nothing to roll back. V2 code is present but inactive; no V2 event or storage path is reachable in a production build.
- Staging shadow reader: set `STAGING_GROWTH_V2_SHADOW_ENABLED` to `0` (or remove the variable in the `staging` environment), then run `HEGEVA Staging Deploy` with `stage=deploy-ui`. The build then ships without the shadow reader. V1 analytics is not affected.

After a future activation change:
- Disable the activation flag in the target environment and redeploy the UI (`HEGEVA Staging Deploy` `stage=deploy-ui` on staging, `HEGEVA V0 UI Auto Deploy` on `v0-rebuild` for production, with owner approval on the `production` environment).
- If the flag path is not enough, revert the integration commit with a normal PR and redeploy.
- Verify after rollback: `/pricing` loads, consent banner works, V1 GA4/PostHog events arrive, no V2 storage key and no V2 network request appears.

## 6. Recommended decision sequence

1. Make the call on the 7 legacy redirects (decision 2).
2. Approve the rollback conditions and confirm binding isolation (decisions 4 and 5).
3. Sign off the external campaign links (decision 3).
4. If activation is wanted, commission the separate guarded integration PR and review it against the nine staging scenarios again.
5. Activate only after all four decisions are recorded.

## References

- `PROJECT_STATUS.md` — release blockers and decision log
- `docs/release/staging-verification-2026-12-20.md` — staging evidence and run IDs
- `v0-app/docs/growth-v2-staging-verification.md` — scenarios, build gate, rules
- `docs/release/open-pr-triage-2026-12-21.md` — open PR state
