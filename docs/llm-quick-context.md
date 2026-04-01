# Continuous Assessment App - LLM Quick Context

This file is a compact, high-signal context map for IDE assistants and LLM sessions. Read this first before scanning the codebase.

## 1. What the product does

This is a university continuous-assessment platform with three portals:

- `admin`: configures the institution and manages data
- `faculty`: creates/publishes assessments and grades submissions
- `student`: attempts exams, uploads notes, and views results

The app supports:

- typed timed exams
- handwritten notes upload where allowed
- faculty evaluation and marks finalization
- Drive-backed PDF, JSON, and Excel artifacts

## 2. Core architecture

- Frontend: React 19 + TypeScript + Vite
- Routing: `react-router-dom` with hash-based routes
- State/data layer: `src/shared/context/AppContext.tsx`
- Database: Firestore
- Backend utilities: Firebase Cloud Functions in `functions/src/index.ts`
- File sync/storage: Google Drive via Apps Script plus some Functions support
- PDF generation: `html2pdf.js` and `jsPDF`
- Spreadsheet export: `xlsx`

## 3. Most important files

- `src/App.tsx`
  Root app shell, login flow, session restore, route setup, title/favicon behavior.

- `src/shared/context/AppContext.tsx`
  Main app data engine. Loads Firestore collections, exposes maps and CRUD helpers, handles attempt/final submission persistence, and performs Drive cleanup logic.

- `src/features/student/views/StudentPortal.tsx`
  Student dashboard outside the live exam page. Shows subjects, pending/completed components, instructions, settings, and result entry points.

- `src/features/student/views/StudentExamRoute.tsx`
  Route wrapper for `/student/exam/:id`. Injects the matching `activeAttemptsMap` record into the exam UI.

- `src/features/exam/components/ExamInterface.tsx`
  Most critical student attempt file. Handles timer, typed answers, notes upload lock rules, local draft backup, Firestore draft sync, submit flow, PDF/JSON generation, and progress UI.

- `src/shared/services/googleDriveService.ts`
  Client-side Drive bridge. Saves files through Google Apps Script, retries, reads files back, verifies JSON uploads, and throws normalized sync errors.

- `src/shared/utils/syncUtils.ts`
  Generates/syncs question papers, typed submission PDFs, and marksheet Excel files.

- `functions/src/index.ts`
  Cloud Functions for Drive upload, avatar moderation, unlock attempt flow, and protected server-side utilities.

- `src/shared/types/types.ts`
  Canonical interfaces for users, courses, assessments, submissions, active attempts, and marks.

## 4. Firestore collections

- `settings`: global institution config, branding, Apps Script URL, admin password, minimum app version
- `programs`: academic programs
- `faculty`: faculty directory
- `students`: student roster and passwords
- `courses`: subject/course records mapped to faculty/program/semester
- `assessments`: components such as tests, assignments, quizzes
- `questions`: question sets per assessment
- `submissions`: final/locked submissions
- `activeAttempts`: in-progress exam drafts
- `marks`: evaluated scores and remarks
- `auditLogs`: action history

## 5. Current attempt-saving logic

Student typed attempts are protected in layers:

1. Immediate React state in `ExamInterface`
2. Local browser backup in `localStorage`
3. Timed Firestore draft saves in `activeAttempts`
4. Final submit into `submissions` plus Drive artifacts

Important details:

- Firestore draft saves are throttled, not per keystroke
- `activeAttempts` is the server-side source for in-progress recovery
- `submissions` is the final submission record, not the live draft source
- typed/manual mode and handwritten upload mode are mutually exclusive

## 6. Typed submission finalization logic

On typed final submit:

1. latest answers are read from current refs/state
2. typed PDF is generated
3. JSON answer backup is generated
4. both are synced to canonical Google Drive paths
5. final Firestore submission stores `driveFileId` and `answersJsonDriveId`
6. typed `answers` may be stripped from Firestore only after verified JSON backup exists

If JSON backup fails, the intended safeguard is to keep answers in Firestore.

## 7. Canonical Drive concept

Drive paths are structured, not ad hoc. The logic generally follows:

`Faculty -> Course -> Category -> Component`

Typical categories:

- `QuestionPapers`
- `Submissions`
- `ScoreReports`

This is important for retrieval and evaluation recovery.

## 8. Spark-plan optimization strategy

Recent architecture direction:

- keep `settings` as the only unconditional app-wide listener
- use scoped Firestore listeners by role/context
- avoid loading every collection for every logged-in user
- avoid per-keystroke writes during exam attempts
- offload bulky durable artifacts to Drive

## 9. Known workflow dependencies

- Drive sync depends on valid `settings.googleAppsScriptUrl`
- stale Apps Script deployments can break JSON/PDF save or retrieval even if frontend is correct
- faculty visibility of typed responses depends on successful JSON backup and `answersJsonDriveId`
- app-v2 is a distinct deployment mode and often the actively tested target

## 10. Routing map

- `/` gateway/login
- `/admin/*` admin portal
- `/faculty/*` faculty portal
- `/student` student dashboard
- `/student/settings` student settings
- `/student/instructions/:assessmentId` attempt instructions
- `/student/exam/:assessmentId` live exam route

## 11. If you need to understand the app quickly

Read in this order:

1. `src/shared/types/types.ts`
2. `src/App.tsx`
3. `src/shared/context/AppContext.tsx`
4. `src/features/exam/components/ExamInterface.tsx`
5. `src/features/student/views/StudentPortal.tsx`
6. `src/shared/services/googleDriveService.ts`
7. `functions/src/index.ts`

## 12. If you need to modify high-risk areas

- exam attempt reliability: `ExamInterface.tsx`, `StudentExamRoute.tsx`, `AppContext.tsx`
- Drive JSON/PDF sync: `googleDriveService.ts`, `syncUtils.ts`, `AppContext.tsx`, Apps Script deployment
- faculty evaluation retrieval: `FacultyPortal` grading flow + `answersJsonDriveId` handling
- Firestore quota optimization: `AppContext.tsx`
