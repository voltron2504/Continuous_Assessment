# Continuous Assessment App

## Overview

Continuous Assessment App is a React + TypeScript web application for managing the full assessment lifecycle for students, faculty, and administrators.

Core workflows:

1. Students review instructions, start timed assessments, submit answers, and view results.
2. Faculty create and evaluate assessments and generate downloadable reports.
3. Admins manage entities, oversight, settings, and data exports.

## Developer Experience Baseline

The repository now includes a standardized DX setup:

1. Unit tests with Vitest for critical utility paths.
2. Hash-based routing with React Router and role guards.
3. ESLint + Prettier for consistent quality and formatting.
4. Living implementation plan in `brain/c2158191-47ed-4cc8-a80d-a559cf018486/implementation_plan.md`.

## Tech Stack

1. Frontend: React 19, TypeScript, Vite.
2. Routing: `react-router-dom` with `HashRouter`.
3. Testing: Vitest, Testing Library, jsdom, `@vitest/coverage-v8`.
4. Linting/Formatting: ESLint, Prettier.
5. Backend services: Firebase (Auth/Firestore/Functions), Google Drive integrations.
6. Document generation: jsPDF, html2pdf, xlsx.

## Prerequisites

1. Node.js 18+ and npm.
2. Firebase project configured for Auth and Firestore.
3. Google Drive/API credentials (if Drive sync features are used).

## Setup

```bash
npm install
```

Use environment-specific files instead of hardcoded runtime config:

1. `.env.development` for local development.
2. `.env.production` for production builds and deployment.
3. `.env.example` as the template for required keys.
4. `.env.app-v1` and `.env.app-v2` for separate Firebase Web Apps in the same project.

For separate Web Apps and ports:

1. Put app-1 Firebase config values in `.env.app-v1` and set `VITE_PORT=3000`.
2. Put app-2 Firebase config values in `.env.app-v2` and set `VITE_PORT=3001`.
3. Run `npm run dev:app-v1` or `npm run dev:app-v2`.
4. Build with `npm run build:app-v1` or `npm run build:app-v2`.

Required Firebase keys:

1. `VITE_FIREBASE_API_KEY`
2. `VITE_FIREBASE_AUTH_DOMAIN`
3. `VITE_FIREBASE_PROJECT_ID`
4. `VITE_FIREBASE_STORAGE_BUCKET`
5. `VITE_FIREBASE_MESSAGING_SENDER_ID`
6. `VITE_FIREBASE_APP_ID`

## Scripts

```bash
npm run dev          # Start Vite dev server
npm run dev:app-v1   # Start app-v1 config (default port 3000)
npm run dev:app-v2   # Start app-v2 config (default port 3001)
npm run build        # Production build
npm run build:app-v1 # Build using .env.app-v1
npm run build:app-v2 # Build using .env.app-v2
npm run preview      # Preview production build
npm run preview:app-v1 # Preview app-v1 build config
npm run preview:app-v2 # Preview app-v2 build config
npm run type-check   # TypeScript type-check without emit
npm run test         # Run Vitest once
npm run test:watch   # Run Vitest in watch mode
npm run coverage     # Run tests with coverage report
npm run lint         # ESLint (errors + warnings)
npm run lint:strict  # ESLint and fail on any warning
npm run lint:fix     # ESLint with auto-fix where possible
npm run format       # Prettier write
npm run format:check # Prettier check (no writes)
npm run quality:gate # format:check + lint:strict + test
npm run ci:verify    # quality:gate + type-check + build
```

## CI/CD

The repository uses GitHub Actions for automated checks and deployment.

1. `Quality Gate` workflow (`.github/workflows/quality-gate.yml`) runs on all pushes and pull requests.
2. `Firebase Deploy` workflow (`.github/workflows/firebase-deploy.yml`) runs on pushes to `main`.
3. Deploy scope is `hosting,firestore:rules,firestore:indexes`.

Required GitHub repository secrets for deployment:

1. `FIREBASE_SERVICE_ACCOUNT` (full JSON service account key with deploy permissions).
2. `FIREBASE_PROJECT_ID` (target Firebase project ID).

For multi-site hosting deploy (targets in `.firebaserc`):

1. `npm run build:app-v1` then `firebase deploy --only hosting:app-v1`
2. `npm run build:app-v2` then `firebase deploy --only hosting:app-v2`

## Build Versioning

`APP_VERSION` is generated automatically at build time as a UTC timestamp in `YYYYMMDDHHmm` numeric format.

1. The value is injected by Vite and used for minimum-version enforcement.
2. Manual version edits in source are no longer required.
3. Build release metadata can also use the git short hash via `VITE_APP_RELEASE`.

## Routing Model

Top-level app routes are role-gated and hash-based:

1. `/` - Gateway/login route.
2. `/admin/*` - Admin portal.
3. `/faculty/*` - Faculty portal.
4. `/student/*` - Student portal.

Portal state is route-driven for deep-link and back/forward consistency:

1. Admin tabs: `/admin/:tab`.
2. Faculty tabs/grading: `/faculty/course/:courseId/:tab` and `/faculty/course/:courseId/grading/:assessmentId/:studentId`.
3. Student flow: `/student`, `/student/settings`, `/student/instructions/:assessmentId`, `/student/exam/:assessmentId`.

## Tests Added for Critical Paths

1. `utils/cleanUndefined.test.ts`.
2. `utils/markCalculations.test.ts`.
3. `utils/examTimer.test.ts`.
4. `utils/excelGenerator.test.ts`.

## Repository Structure

```text
.
|- components/
|- context/
|- functions/
|- hooks/
|- routes/
|- styles/
|- utils/
|- views/
|- brain/
|- App.tsx
|- index.tsx
|- vite.config.ts
```

## Quality Gate Recommendation

Before merging, run:

```bash
npm run quality:gate
```

## Notes

1. `npm run lint:strict` fails on any warning and is the recommended CI command.
2. Generated deployment artifacts are excluded from Prettier checks via `.prettierignore`.
