# Open PR triage — 20 December 2026

Snapshot of the 60 open pull requests of `hegezotya-cmyk/hegeva-ai-v3` against `v0-rebuild` at `f03bcd1`.

## 1. Ready, mergeable into `v0-rebuild` (owner review needed)

| PR | Title | Updated | Note |
|----|-------|---------|------|
| #168 | Recognize Hungarian invoice questions and run Assistant identity checks in PRs | 2026-11-30 | 1 commit, clean merge state |
| #157 | Check Client Portal staging log privacy before merging | 2026-11-27 | 1 commit, clean merge state |

## 2. Ready, conflicts with `v0-rebuild`

| PR | Title | Updated | Note |
|----|-------|---------|------|
| #115 | [Draft] Add privacy-first staging Sentry error monitoring | 2026-11-17 | Title says Draft but PR is not Draft; merge state `dirty` |

## 3. Ready against old base branches (decide: re-target, close or archive)

| PR | Title | Base branch |
|----|-------|-------------|
| #95 | production readiness hardening on PR #94 base | integration/security-growth-validation-20261104 |
| #38 | Fix canonical metadata on pricing page | fix/ga4-eight-day-campaign-utm-20261010 |
| #11 | Recovery: apply demo workspace changes onto golden baseline | recovery-demo-on-golden-20260919 |
| #12 | HEGEVA recovery: demo + analytics on golden baseline | hegeva-unified-golden-20260915 |
| #13 | HEGEVA recovery on latest Copilot baseline | owner-approved-email-delivery-v1-20260915 |

## 4. Draft against `v0-rebuild` — recent (Dec 2026)

| PR | Title | Updated |
|----|-------|---------|
| #172 | Add quote and estimate follow-up email templates | 2026-12-08 |
| #170 | Add interactive Higgsfield 3D to the HEGEVA homepage | 2026-12-03 |
| #165 | Serve production Next.js build assets before the UI Worker | 2026-11-27 |
| #146 | Prepare disabled relay for isolated Stripe Sandbox webhook | 2026-11-21 |
| #144 | HubSpot default-off integration groundwork and safety tests | 2026-11-20 |

## 5. Draft against `v0-rebuild` — older (Nov 2026 or earlier)

#118, #117, #114, #113, #112, #110, #101, #100, #97, #89, #88, #86, #85, #84, #81, #76, #75.

These need a decision: fold into current work, refresh, or close.

## 6. Draft against old base branches (stale chain, 30 PRs)

#147, #106, #105, #104, #103, #99, #98, #96, #94, #93, #92, #91, #40, #39, #29, #28, #27, #26, #25, #24, #23, #22, #21, #20, #19, #18, #17, #16, #15, #14.

Most are stacked on old integration, growth or recovery branches that are far behind `v0-rebuild`. Recommend closing them after checking nothing unique is still needed.

## Suggested order

1. Review and merge #168 and #157.
2. Decide #115: rebase and keep, or close.
3. Close stale Draft chains (section 6) and refresh or close older `v0-rebuild` drafts (section 5).
4. Decide on recent drafts #172, #170, #165, #146, #144.
5. After cleanup, run the staging gates and re-check release blockers in `PROJECT_STATUS.md`.
