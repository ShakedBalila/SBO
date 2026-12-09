# SBO focused update — 9 December 2026

Status: implementation and local acceptance verification complete; release verification is recorded separately below.

The approved change removes Overview and makes Tasks the permanent home, while retaining optional module choices, personal navigation priority, reminders, permissions, and existing records.

## Implemented behavior

- `/`, `/overview`, and `/dashboard` resolve to `/tasks`. Password and Google sign-in destinations, brand links, setup completion and the PWA start URL use Tasks. Authorized module URLs, including `/car?vehicle=…`, retain their route on refresh.
- Overview rendering and its four dedicated components are removed. The Overview ordering control is removed from preferences. Stored legacy dashboard order is retained for compatibility and preservation; shared services and image assets remain.
- Tasks is always included when reading older preferences, cannot be deselected in onboarding, and cannot be hidden through the API (400 without side effects). No bulk preference migration or reset runs.
- Navigation reserves one slot for More and fills available slots using the user's existing order and active optional modules. Settings and Notification Management are separate functional More entries on both mobile and desktop. The header bell and old Tasks push toggle are removed; notification configuration remains in its existing management screen. Per-record reminder controls remain.
- The 180 ms loader-visibility timer and duplicate link-level loading portal are removed. The timer previously delayed visibility, not route completion; no 180 ms latency saving is assumed. Real route loading remains immediate. A redundant Vehicle/Water focus-refresh listener is removed while the shared freshness refresh remains.
- Module summaries now load only their relevant data and run alongside the module's record queries. No new global user-data cache or full-route prefetch is introduced.
- The emblem's absolutely positioned image previously escaped its statically positioned square. The existing square is now its positioning and clipping container. Its size, radius and gold border remain, with centered contained artwork on black. The vehicle photo bytes and crop rules are unchanged. Cached image hydration and manufacturer changes reset load state correctly.
- A real server-error test uncovered a pre-existing retry defect. The error screen now uses the installed Next.js `retry` callback to re-fetch server data, as documented in [the error boundary reference](https://nextjs.org/docs/app/api-reference/file-conventions/error#retry). The recovery path was exercised successfully.

## Measured transitions

Baseline source commit: `7a22a9b955fe12ef6f3b25e7dd8d4755378b8122`.

Both runs used the optimized local Next 16.3.4 Webpack production server, the same local account and records, Microsoft Edge, 2× CPU slowdown, 80 ms network latency, 1,500,000 B/s download, 750,000 B/s upload, a primed server data cache, and six samples per direction at each viewport. Timing runs from initiating the click through target content, enabled primary action, absence of a loading overlay and two rendered frames. It includes browser automation overhead.

| Viewport | Transition | Before median | After median | Change |
|---|---|---:|---:|---:|
| 390 px | Tasks → Vehicle | 475 ms | 504 ms | +6.1% |
| 390 px | Vehicle → Tasks | 743 ms | 502 ms | -32.4% |
| 1440 px | Tasks → Vehicle | 462 ms | 469 ms | +1.5% |
| 1440 px | Vehicle → Tasks | 550 ms | 517 ms | -6.0% |

Returning to Tasks improved in this sample. Vehicle timings did not improve: the small increases and wide sample ranges mean no Vehicle speedup is claimed. These are local comparative measurements, not production or physical iPhone benchmarks. Periodic freshness traffic remains; a normal transition has one route request. The three calendar holiday requests target three distinct years and are not duplicates. Loading overlays never exceeded one in the sampled transitions.

Raw samples and request paths: [before](evidence/2026-12-09/before-performance.json), [after](evidence/2026-12-09/after-performance.json). Reproduction: `tests/performance/playwright.config.ts` and `transitions.spec.ts`, with phase selected using `SBO_DEC09_PHASE=before` or `after`; this harness refuses non-local databases. Authentication state remains under ignored `.tools/` and is not delivered.

## Checks actually run

- 66 unit tests passed: task/calendar behavior, nutrition, fuel cycles, vehicle expenses, work, workouts, push delivery/worker and module preference invariants.
- 15 focused browser/regression scenarios passed: the seven new focused-update scenarios plus V6 responsive settings, V6 account lifecycle/isolation, security, and five push-recovery scenarios. The responsive regression was rerun after fixing its redirect-wait assumption.
- Real slow-route loading, fresh data after navigation, foreign-account isolation, native password login, mandatory Tasks for old/new users, rejected hide attempts without preference mutation, personal shortcut ordering, both More entries, Mazda reload, Toyota load failure, unknown-manufacturer fallback and switching back to Mazda were exercised.
- TypeScript, `git diff --check`, and the optimized Webpack production build passed. The direct build command avoids running the deployment schema script locally. No dependency, schema, auth validation or financial calculation changes were introduced.
- Additional responsive coverage: 360, 597, 834, 1024 and 1194 px and 200% text scaling, alongside the required widths. No horizontal document overflow was observed.

## Screenshots and visual verification

All files below are actual local production-build browser captures with QA records. The five-width set was visually inspected, including the emblem's loaded state. Geometry checks confirmed a 36 × 36 gold-bordered black square, artwork containment, and placement to the photograph's right at every required width.

| Width | Tasks | More | Vehicle |
|---|---|---|---|
| 320 px | [Tasks](evidence/2026-12-09/tasks-320.png) | [More](evidence/2026-12-09/more-320.png) | [Vehicle](evidence/2026-12-09/vehicle-320.png) |
| 375 px | [Tasks](evidence/2026-12-09/tasks-375.png) | [More](evidence/2026-12-09/more-375.png) | [Vehicle](evidence/2026-12-09/vehicle-375.png) |
| 390 px | [Tasks](evidence/2026-12-09/tasks-390.png) | [More](evidence/2026-12-09/more-390.png) | [Vehicle](evidence/2026-12-09/vehicle-390.png) |
| 430 px | [Tasks](evidence/2026-12-09/tasks-430.png) | [More](evidence/2026-12-09/more-430.png) | [Vehicle](evidence/2026-12-09/vehicle-430.png) |
| 1440 px | [Tasks](evidence/2026-12-09/tasks-1440.png) | [More](evidence/2026-12-09/more-1440.png) | [Vehicle](evidence/2026-12-09/vehicle-1440.png) |

[Logo provenance and preserved photo hash](evidence/2026-12-09/mazda-emblem-source.md). [Recorded geometry](evidence/2026-12-09/visual-checks.json).

## Limits and deviations

No approved design substitution was needed. No paid provider was added. Real iPhone Safari/PWA behavior and the external Google OAuth provider round trip were not exercised; desktop Edge viewport emulation and native password login were tested. Locked-screen push delivery is outside this update and was not claimed. Historical tests tied exclusively to the removed Overview screen are superseded; the entire legacy browser suite was not run. No production user records were used or edited for QA.

## Changed files

- `src/app/(workspace)/[module]/page.tsx`
- `src/app/(workspace)/page.tsx`
- `src/app/(workspace)/tasks/page.tsx`
- `src/app/(workspace)/tasks/tasks-workspace.tsx`
- `src/app/(workspace)/workouts/page.tsx`
- `src/app/api/auth/[action]/route.ts`
- `src/app/api/auth/google/route.ts`
- `src/app/api/module-preferences/route.ts`
- `src/app/dashboard.css`
- `src/app/error.tsx`
- `src/app/login/page.tsx`
- `src/app/manifest.ts`
- `src/app/not-found.tsx`
- `src/app/v6.css`
- `src/components/dashboard-actions.tsx`
- `src/components/dashboard-art.tsx`
- `src/components/live-module-cards.tsx`
- `src/components/module-loading.tsx`
- `src/components/module-manager.tsx`
- `src/components/module-workspace.tsx`
- `src/components/navigation.tsx`
- `src/components/onboarding.tsx`
- `src/components/transition-link.tsx`
- `src/components/vehicle-brand-logo.tsx`
- `src/components/workout-overview-card.tsx`
- `src/lib/copy.ts`
- `src/lib/module-data.ts`
- `src/lib/module-preferences.ts`
- `tests/e2e/v6-accounts.spec.ts`
- `tests/e2e/v6-layout.spec.ts`
- `public/brands/mazda-emblem.png`
- `tests/module-preferences.test.ts`
- `tests/e2e/dec09-focused-update.spec.ts`
- `tests/performance/playwright.config.ts` and `transitions.spec.ts`
- This report and the screenshots/measurement evidence under `docs/evidence/2026-12-09/`.

## Production release verification

The implementation commit `3e1f91a5580c0e90ae11ad3a4e637934ed4c8c5e` was pushed to the existing `main` and `release/dashboard-mobile` branches. GitHub reported Vercel deployment success for [the release](https://vercel.com/shakedbalila/sbo/6S22TuYiLYZUL7BHhGEHXvpw89Pj).

Read-only checks against [the live site](https://sbo-pi.vercel.app) confirmed HTTP 200 for login, the new emblem and manifest; the manifest starts at `/tasks`, deployed emblem bytes match this release, the vehicle photo bytes remain identical, the square positioning CSS is present, and the former loading-delay CSS is absent. [Recorded production evidence](evidence/2026-12-09/production-verification.json).

Direct Vercel API inspection returned a team-scope 403, so deployment status was verified through GitHub and live assets. Authenticated production screens and production user data were not accessed or changed. Browser screenshots and detailed behavior tests used the local production build.
