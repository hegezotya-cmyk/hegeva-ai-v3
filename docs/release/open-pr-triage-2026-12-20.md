# Open PR triage — 20 December 2026

Snapshot of the 58 open pull requests of `hegezotya-cmyk/hegeva-ai-v3` against `v0-rebuild` at `9ea824e`.

Since the first snapshot at `f03bcd1` on the same day, three PRs were merged into `v0-rebuild`:

| PR | Title | Merge commit |
|----|-------|--------------|
| #179 | Wire staging PostHog to the isolated staging project | `e56eaf7` |
| #168 | Recognize Hungarian invoice questions and run Assistant identity checks in PRs | `20d36b7` |
| #157 | Check Client Portal staging log privacy before merging | `9ea824e` |

Open PR count: **58**. 52 are Draft, 6 are ready for review.

## 1. Ready, conflicting with `v0-rebuild`

| PR | Title | Updated | Note |
|----|-------|---------|------|
| #115 | [Draft] Add privacy-first staging Sentry error monitoring | 2026-11-17 | Title says Draft but PR is not Draft; merge state `dirty` |

## 2. Ready against old base branches (decide: re-target, close or archive)

| PR | Title | Base branch |
|----|-------|-------------|
| #95 | production readiness hardening on PR #94 base | integration/security-growth-validation-20261104 |
| #38 | Fix canonical metadata on pricing page | fix/ga4-eight-day-campaign-utm-20261010 |
| #13 | HEGEVA recovery on latest Copilot baseline | owner-approved-email-delivery-v1-20260915 |
| #12 | HEGEVA recovery: demo + analytics on golden baseline | hegeva-unified-golden-20260915 |
| #11 | Recovery: apply demo workspace changes onto golden baseline | recovery-demo-on-golden-20260919 |

## 3. Draft against `v0-rebuild` — recent

| PR | Title | Updated | Merge state |
|----|-------|---------|-------------|
| #172 | Add quote and estimate follow-up email templates | 2026-12-08 | clean |
| #170 | Add interactive Higgsfield 3D to the HEGEVA homepage | 2026-12-03 | conflicting |
| #165 | Serve production Next.js build assets before the UI Worker | 2026-11-27 | unknown |
| #146 | Prepare disabled relay for isolated Stripe Sandbox webhook | 2026-11-21 | unknown |
| #144 | HubSpot default-off integration groundwork and safety tests (#143) | 2026-11-20 | unknown |

## 4. Draft against `v0-rebuild` — older (Nov 2026 or earlier)

#118, #117, #114, #113, #112, #110, #101, #100, #97, #89, #88, #86, #85, #84, #81, #76, #75.

These need a decision: fold into current work, refresh, or close.
Note: #100 (staging-only PostHog) is superseded by the merged staging PostHog configuration (#179).

## 5. Draft against old base branches (stale chain, 30 PRs)

#147, #106, #105, #104, #103, #99, #98, #96, #94, #93, #92, #91, #40, #39, #29, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16, #15, #14.

Most are stacked on old integration, growth or recovery branches that are far behind `v0-rebuild`. Recommend closing them after checking nothing unique is still needed.

## Suggested order

1. Decide #115: rebase and keep, or close.
2. Close stale Draft chains (section 5) and refresh or close older `v0-rebuild` drafts (section 4).
3. Decide the old-base ready PRs (section 2).
4. Decide on recent drafts (section 3).
5. Run the staging gates and re-check release blockers in `PROJECT_STATUS.md`.
