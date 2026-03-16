# DX Upgrade Living Plan

Last updated: 2026-03-14

## Goal

Deliver developer-experience improvements across four required areas:

1. Unit tests for critical logic paths.
2. React Router migration with hash strategy and route guards.
3. ESLint + Prettier setup.
4. Maintain this file as a living status tracker.

## Workstreams

### PR1 - Tooling Bootstrap

Status: Completed

Scope:

1. Add dependencies for `react-router-dom`, Vitest, ESLint, Prettier.
2. Add package scripts for `test`, `coverage`, `lint`, and `format`.
3. Add lint/format/test config files.

Progress:

1. Dependencies installed.
2. `package.json` scripts updated.
3. `vite.config.ts` test config added.
4. `.eslintrc.cjs`, `.eslintignore`, `.prettierrc`, `.prettierignore`, and `vitest.setup.ts` added.

Open items:

1. Global lint baseline still has legacy formatting warnings in older large files; changed-file lint is clean.

### PR2 - Extract Pure Logic Seams

Status: Completed

Scope:

1. Extract `cleanUndefined` to a reusable utility.
2. Create reusable mark calculation helpers.
3. Extract exam timer transition logic to pure functions.
4. Refactor Excel generation to expose a pure workbook builder.

### PR3 - Required Unit Tests

Status: Completed

Scope:

1. `excelGenerator` output format tests.
2. `cleanUndefined` tests.
3. Mark calculation tests.
4. Timer logic tests.

### PR4 - Router Foundation

Status: Completed

Scope:

1. Add `HashRouter` root wiring.
2. Replace manual hash routing in `App.tsx` with route table.
3. Add role-based protected route wrapper.

### PR5 - Nested Portal Routing

Status: Completed

Scope:

1. Admin tabs become route-driven.
2. Faculty course/grading state becomes route-driven.
3. Student exam state becomes route-driven.

### PR6 - Stabilization and Docs

Status: Completed

Scope:

1. Full lint/test/coverage pass.
2. README command and conventions update.
3. Final risk and regression check notes.

Progress:

1. `npm run test` passes with critical-path unit tests (`cleanUndefined`, `markCalculations`, `examTimer`, `excelGenerator`).
2. `npm run build` passes after route migration.
3. Full-project lint has no blocking errors after targeted fixes in `AssessmentWizard`, `DocumentGrader`, `ExamInterface`, `functions/src/index.ts`, and `syncUtils`.
4. `npm run format:check` now passes after repo formatting and ignoring generated `.firebase` artifacts.
5. `npm run coverage` baseline captured: overall 2.27% statements / 57.28% branches, with required critical-path utility tests at high coverage (`cleanUndefined`, `examTimer`, `markCalculations`, `excelGenerator`).
6. App now uses `HashRouter` + protected routes and route-driven portal states:
   1. Admin tab routes (`/admin/:tab`).
   2. Faculty routes for course/subtab/grading (`/faculty/course/:courseId/:tab` and `/faculty/course/:courseId/grading/:assessmentId/:studentId`).
   3. Student routes for tab/instructions/exam (`/student`, `/student/settings`, `/student/instructions/:assessmentId`, `/student/exam/:assessmentId`).
7. `README.md` refreshed with the current scripts, routing model, test coverage scope, and quality gate commands.
8. Prettier ignore list now excludes generated `coverage/` artifacts to keep `format:check` stable after coverage runs.
9. Full `npm run lint` is now warning-free after targeted cleanup of unused symbols and hook dependency issues.
10. Added strict gate scripts: `lint:strict` (`eslint --max-warnings 0`) and `quality:gate` (format + lint + test chain).
11. Added GitHub Actions CI workflow at `.github/workflows/quality-gate.yml` to run `npm ci` and `npm run quality:gate` on push and pull request events.
12. Added avatar NSFW moderation flow:
13. New Cloud Function `moderateAvatarImage` with Google Vision SafeSearch checks (blocks `LIKELY`/`VERY_LIKELY` for adult, racy, and violence signals).
14. Student avatar upload flows now call moderation before persisting avatar data.
15. Verified both Functions build and root `quality:gate` pass after integration.
16. Added user-friendly moderation rejection messaging in student avatar flows for content-policy blocks, size-limit failures, and temporary moderation outages.

Open items:

1. Optional: enforce branch protection rules requiring the `Quality Gate` workflow to pass before merge.
2. Optional: configure production credentials and IAM for Vision API so moderation remains reliable in all environments.

### PR7 - Deployment and Runtime Config Automation

Status: In Progress

Scope:

1. Expand CI checks to include type-check and production build validation.
2. Add production GitHub Actions deploy workflow for Firebase Hosting + Firestore rules/indexes from `main`.
3. Replace manual `APP_VERSION` maintenance with build-time UTC timestamp injection.
4. Move Firebase web config from source code to environment-specific `.env` files.

Progress:

1. Added root scripts: `type-check` and `ci:verify` (`quality:gate + type-check + build`).
2. Updated `.github/workflows/quality-gate.yml` to run `npm run ci:verify`.
3. Added `.github/workflows/firebase-deploy.yml` for `main` branch deploys using `firebase-tools` with secret-based service account auth.
4. Added `.env.development`, `.env.production`, and `.env.example` with required `VITE_FIREBASE_*` keys.
5. Refactored Firebase initialization to read required env variables and fail fast when missing.
6. Replaced hardcoded `APP_VERSION` with build-time injected `VITE_APP_VERSION` parsing.
7. Added Vite build metadata injection for timestamp version and git short hash release metadata.

Open items:

1. Run full local verification (`ci:verify`) to confirm all checks pass after config refactor.
2. Validate deploy workflow in GitHub with `FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_PROJECT_ID` secrets present.

## Risks and Notes

1. Existing codebase may produce significant lint warnings when first enabled.
2. Router migration touches large files and must be staged to avoid behavioral regressions.
3. Exam flow has duplicated logic paths (`StudentPortal.tsx` and `ExamInterface.tsx`) that may need consolidation later.
4. `excelGenerator.ts` currently imports `xlsx`; if styled output regressions are observed, switch workbook build/write to `xlsx-js-style` while keeping the pure builder API.

## Verification Checklist

1. `npm run lint` passes with zero errors and zero warnings. Status: Done.
2. `npm run format:check` passes. Status: Done.
3. `npm run test` passes. Status: Done.
4. `npm run coverage` baseline recorded. Status: Done.
5. Unit tests exist for all four required domains. Status: Done.
6. Deep links/back-forward work across admin/faculty/student routes. Status: Done for portal state routes.
7. Route guards block unauthorized role access. Status: Done.
