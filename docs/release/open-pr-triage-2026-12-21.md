# Open PR triage — 21 December 2026

## 22 December 2026 update

Merged into `v0-rebuild` as new PRs onto the current base, then the old PRs were closed with a comment: #146 -> #199 (`9d197bd`), #85 -> #200 (`0ed8b8f`), #76 -> #201 (`9f018c1`), #88 -> #202 (`7857f42`), #170 -> #203 (`71c3347`). Merged CSP fix: #204 (`fbf3e98`, allows `fonts.googleapis.com` in `style-src` and `fonts.gstatic.com` in `font-src` for the Usercase plugin). Production UI deploys `50944744785` (#203 head) and `51012065733` (#204) succeeded. Latest `v0-rebuild`: `fbf3e98`.

Open PR count: **2** — both Draft against `v0-rebuild`:

| PR | Title | State | Note |
|----|-------|-------|------|
| #81 | Fix Advanced Assistant request lifecycle and model-specific planning instructions | Draft, blocked | The PR description says the live quality acceptance failed on the final head: “Do not merge or deploy production.” No further model calls are authorized. Needs an owner decision on live quality work. |
| #144 | HubSpot default-off integration groundwork and safety tests (#143) | Draft, NOT READY | Placeholder D1 UUID, no approved HubSpot requirement, 134 commits behind, conflicting. The description says “Keep this PR Draft. No automatic merge or deploy.” Needs an owner decision: review or close. |

The sections below are kept for history.

## Evening update (21 December 2026, owner-approved refresh)

Merged into `v0-rebuild`: #97 (`4313112`), #84 (`1bfc88b`), #165 (`2e855a3`), #172 (`27dc311`), #75 (`746badd`). Rebased and merged as new PRs: #195 (`1328978`, replaces #114 and #113), #196 (`1e14dad`, replaces #115), #197 (`efe78a1`, replaces #92; adds the D1 `stripe_checkout_lock` on top of the 409 guard). Merged docs: #193 (`51f9199`), #194 (`beb980c`). Closed with a comment: #38, #101, #112, #110, #89, #95, #114, #113, #115, #92. Latest `v0-rebuild`: `efe78a1`.

Open PR count: **7** — all Draft against `v0-rebuild`: #76, #81, #85, #88, #144, #146, #170. The sections below describe the morning snapshot and are kept for history.

Morning snapshot of the open pull requests of `hegezotya-cmyk/hegeva-ai-v3` against `v0-rebuild` at `e1b4863`.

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

## Closure pass (21 December 2026, owner-approved)

36 stale or superseded PRs were closed with an explanatory comment: #100, #117, #118, #86, #13, #12, #11 and the 29 old-base drafts (#147, #106, #105, #104, #103, #99, #98, #96, #94, #93, #91, #40, #39, #29, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16, #15, #14).

Open PR count after the closure pass: **22** — 19 Draft, 3 ready (#115, #95, #38); 19 target `v0-rebuild`, 3 target old base branches (#38, #92, #95).

#92 was checked before closing and stays open: apart from the 409 guard already merged via #188, it adds an in-flight D1 `stripe_checkout_lock` (5-minute concurrency lock) that is not in `v0-rebuild`. Decision: refresh it onto `v0-rebuild` or close it.

## 1. Close candidates — applied

Closed: #100 (superseded by #179), #117 (superseded by #191), #118 (no file changes), #86 (dependency part superseded by #191; reopen a fresh PR if the Better Auth origin or release gate parts are still needed).

Still open: #92 — the 409 `alreadySubscribed` guard merged via #188, but the in-flight D1 `stripe_checkout_lock` concurrency lock is unique; refresh or close.

## 2. Ready PRs (3 still open; #13, #12, #11 closed in the closure pass)

| PR | Title | Base | Updated | Merge state | Note |
|----|-------|------|---------|-------------|------|
| #115 | [Draft] Add privacy-first staging Sentry error monitoring | `v0-rebuild` | 2026-11-17 | conflicting (`dirty`) | Decision: rebase and review, or close. `src/sentry-options.js` is not in `v0-rebuild`. |
| #95 | production readiness hardening on PR #94 base | `integration/security-growth-validation-20261104` | 2026-11-08 | clean | Old base; re-target, refresh or close |
| #38 | Fix canonical metadata on pricing page | `fix/ga4-eight-day-campaign-utm-20261010` | 2026-10-10 | clean | Old base; re-target, refresh or close |
| #13, #12, #11 | Old recovery baselines | old branches | 2026-09-19 | — | Closed in the closure pass |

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

## 5. Draft against old base branches (stale chain, 30 PRs — 29 closed)

#147, #106, #105, #104, #103, #99, #98, #96, #94, #93, #91, #40, #39, #29, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16, #15, #14 — closed as stale in the closure pass.

Still open: #92 (see section 1).

## Suggested order

1. Done: closed the clear close candidates (#100, #117, #118, #86) and the stale chains (section 5, except #92); closed the old-base recovery PRs (#13, #12, #11).
2. Decide #92: refresh the checkout-lock part onto `v0-rebuild`, or close it.
3. Decide #115 (rebase and keep, or close) and the two old-base ready PRs (#95, #38).
4. Decide on the remaining `v0-rebuild` drafts (sections 3 and 4): refresh or close.
5. Run the staging gates and re-check the release blockers in `PROJECT_STATUS.md` (see `docs/release/growth-v2-activation-decision-2026-12-21.md`).
