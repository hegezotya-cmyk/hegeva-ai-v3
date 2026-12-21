# Open PR triage — 21 December 2026

Snapshot of the open pull requests of `hegezotya-cmyk/hegeva-ai-v3` against `v0-rebuild` at `e1b4863`.

Open PR count: **58**. 52 are Draft, 6 are ready for review.
23 target `v0-rebuild` (22 Draft + #115 ready); 35 target old integration, growth, recovery or visual-system branches from September–November.

Since the 20 December triage (`docs/release/open-pr-triage-2026-12-20.md`), these PRs were merged into `v0-rebuild`:

| PR | Title | Merge commit |
|----|-------|--------------|
| #187 | Fix staging browser storage guard and CSP | `68cf7d2` |
| #188 | Block duplicate Stripe subscription Checkout with 409 `alreadySubscribed` | `038e260` |
| #189 | Record staging verification results | `27ae9a9` |
| #190 | Update `PROJECT_STATUS.md` | `ee36acc` |
| #191 | Resolve OpenNext tool-chain advisories (sharp 0.35.6, terser 5.51.4 override) | `2e8b69e` |
| #192 | Record PR #191 dependency fix and deploy | `e1b4863` |

No open PR was closed since 20 December.

## 1. Close candidates (superseded or empty)

| PR | Title | Reason |
|----|-------|--------|
| #100 | Add consented staging-only PostHog analytics | Superseded by merged #179 (isolated staging PostHog project) |
| #117 | [Draft] Reduce V0 app dependency vulnerabilities | Superseded by merged #191; `npm audit` in `v0-app` reports 0 vulnerabilities |
| #118 | Investigate staging verify job failure | No file changes; the Sentry scrubber test expectation was a one-off failure |
| #92 | fix(staging): prevent duplicate Stripe subscription Checkout | Core 409 `alreadySubscribed` guard merged via #188; the extra checkout lock/concurrency workflow needs a quick check before closing |
| #86 | security: patch dependencies, repair Better Auth origin and gate release | Dependency part superseded by #191; review the Better Auth origin and release gate parts, refresh only if still needed |

## 2. Ready PRs (6)

| PR | Title | Base | Updated | Merge state | Note |
|----|-------|------|---------|-------------|------|
| #115 | [Draft] Add privacy-first staging Sentry error monitoring | `v0-rebuild` | 2026-11-17 | conflicting (`dirty`) | Decision: rebase and review, or close. `src/sentry-options.js` is not in `v0-rebuild`. |
| #95 | production readiness hardening on PR #94 base | `integration/security-growth-validation-20261104` | 2026-11-08 | clean | Old base; re-target or close |
| #38 | Fix canonical metadata on pricing page | `fix/ga4-eight-day-campaign-utm-20261010` | 2026-10-10 | clean | Old base; re-target or close |
| #13 | HEGEVA recovery on latest Copilot baseline | `owner-approved-email-delivery-v1-20260915` | 2026-09-19 | clean | Old recovery baseline; close |
| #12 | HEGEVA recovery: demo + analytics on golden baseline | `hegeva-unified-golden-20260915` | 2026-09-19 | clean | Old recovery baseline; close |
| #11 | Recovery: apply demo workspace changes onto golden baseline | `recovery-demo-on-golden-20260919` | 2026-09-19 | conflicting (`dirty`) | Old recovery baseline; close |

## 3. Draft against `v0-rebuild` — recent (review decision)

| PR | Title | Updated | Merge state | Note |
|----|-------|---------|-------------|------|
| #172 | Add quote and estimate follow-up email templates | 2026-12-08 | clean | Newest draft; review or close |
| #170 | Add interactive Higgsfield 3D to the HEGEVA homepage | 2026-12-03 | conflicting | Rebase and review, or close; check page weight and consent impact |
| #165 | Serve production Next.js build assets before the UI Worker | 2026-11-27 | clean | Changes `assets.run_worker_first` from `true` to `["/*", "!/_next/static/*"]` and updates the SEO audit assertion; performance decision, review or close |
| #146 | Prepare disabled relay for isolated Stripe Sandbox webhook | 2026-11-21 | clean | Sandbox harness; review or close |
| #144 | HubSpot default-off integration groundwork and safety tests (#143) | 2026-11-20 | conflicting | No HubSpot requirement is approved; review or close |
| #113 | [Draft] Refresh persisted Assistant daily budget limits | 2026-11-16 | conflicting | Needs refresh or close |
| #114 | [Draft] Fix staging Assistant budget admission and stale Cron | 2026-11-16 | conflicting | Needs refresh or close |
| #112 | fix: correct monitor severity and clear stale staging Cron | 2026-11-16 | conflicting | Needs refresh or close |
| #110 | [Draft] Isolate V0 UI dependency remediation | 2026-11-15 | conflicting | Superseded in part by #191; close or refresh |
| #101 | security: keep production Worker invocation logs disabled | 2026-11-10 | conflicting | Security guard; refresh or close |
| #97 | Fix stale staging token identity check | 2026-11-08 | clean | Workflow-only change; review or close |
| #84 | CI: prevent UI auto deploy when registration or billing regressions fail | 2026-11-01 | clean | Adds `audit:registration-measurement` and `audit:billing` to auto deploy; still relevant, decide |

## 4. Draft against `v0-rebuild` — older (Nov 2026 or earlier)

#118, #117, #114, #113, #112, #110, #101, #100, #97, #89, #88, #86, #85, #84, #81, #76, #75.

These need a decision: fold into current work, refresh, or close. #100, #117 and #118 are close candidates (section 1). #89, #88, #86, #85, #81, #76 and #75 are based on stale `v0-rebuild` snapshots; refresh only if the feature is still wanted.

## 5. Draft against old base branches (stale chain, 30 PRs)

#147, #106, #105, #104, #103, #99, #98, #96, #94, #93, #92, #91, #40, #39, #29, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16, #15, #14.

Most are stacked on old integration, growth or recovery branches far behind `v0-rebuild`. Recommend closing them after checking that nothing unique is still needed.

## Suggested order

1. Close the clear close candidates: #100, #117, #118, #86, and #92 after the lock check.
2. Decide #115 (rebase and keep, or close).
3. Close the stale Draft chains (section 5) and the old-base ready recovery PRs (#13, #12, #11, #38, #95).
4. Decide on the remaining `v0-rebuild` drafts (sections 3 and 4): refresh or close.
5. Run the staging gates and re-check the release blockers in `PROJECT_STATUS.md` (see `docs/release/growth-v2-activation-decision-2026-12-21.md`).
