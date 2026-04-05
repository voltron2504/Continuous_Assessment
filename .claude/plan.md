# Bug Fix Plan — 5 Issues

## Issue 1: Handwritten Notes scoring mode ignored — Q/A mode overrides it

**Diagnosis:** In `DocumentGrader.tsx`, when `submissionMethod === 'handwritten'`, `useNotesScore` is correctly set to `true` (line 162). The `effectiveScore` (line 239) correctly uses `notesScore` when `useNotesScore` is true. The `handleSave` (line 258) passes `{ useNotesScore, notesScore }` to `onSaveMarks`.

**The real bug is in `AppContext.tsx` `saveMarks`** (line 668-709): It _always_ computes `rawScore` from `computedQuestionTotal` (Q/A) when `assessmentQuestions.length > 0` (line 697), ignoring the `gradingMeta.useNotesScore` flag. The `normalizeMarkPayload` receives `safeScore` which is the Q/A computed total, not the Notes score. The `score` field saved to Firestore is always the Q/A total, even though `notesScore` and `useNotesScore` are stored separately.

**Downstream**: Any code reading `mark.score` (reports, excel, progress calculations) uses the Q/A-computed score, not the notes score.

**Fix:** In `saveMarks` in `AppContext.tsx`, when `gradingMeta.useNotesScore === true`, use `gradingMeta.notesScore` as the score instead of the Q/A total. **1 file change: `AppContext.tsx`**.

**Secondary issue**: The "Generate Typed PDF" button should be disabled when submission is handwritten. **1 file change: `DocumentGrader.tsx`**.

---

## Issue 2: Evaluation allows grading even when Drive fetch fails

**Diagnosis:** In `DocumentGrader.tsx`, when `getFileContent` fails (line 203-204), it sets `fetchError` but the grading UI still renders the Q/A marking inputs and the Notes score panel. The faculty can still edit marks and save even when the submission content wasn't fetched. When the submission method is handwritten and a fetch fails, the faculty should still be able to grade in Notes mode since they can view the document directly via "View Handwritten Notes" link.

The actual fix here is: if fetchError occurs and it's a Q/A mode typed submission, we should disable the Save button (because the faculty can't see answers). But for handwritten notes, fetching is not required — the faculty views the PDF via the Drive link and enters a Notes score. So this is already partially OK.

**Fix:** Show a clear warning when fetch fails but allow Notes-mode grading. Disable Save for Q/A mode if answers couldn't be fetched. **1 file change: `DocumentGrader.tsx`**.

---

## Issue 3: One common header rendering for all submission types

**Diagnosis:** The `DocumentGrader.tsx` already renders one common header (lines 828-845) with University Name, School, Component Type, Student/Course details. The `pdfDocument.ts` has `buildPdfDocumentHtml` which renders a standardized HTML header for PDFs. The `ExamInterface.tsx` uses `renderPdfDocumentHeader` (jsPDF version) for handwritten cover pages.

All three header renderers currently share the same design pattern (University header, School, Component type, Student/Course details). This appears to already be consistent. If there are code paths using different headers, they need to be consolidated.

**Assessment:** The code already uses one common header pattern. No immediate change needed unless a specific alternate header path is found. Will verify during implementation.

---

## Issue 4: 100% grading should exclude students with no submission

**Diagnosis:** In `FacultyProgressTab.tsx` (line 44-46), `isFullyGraded` checks if **every enrolled student** has a finalized mark. In `FacultyPortal.tsx` (line 516-526), `gradedCount` counts ALL enrolled students × assessments and checks if each has a finalized mark. This means if a student hasn't submitted, they count as "not graded", making 100% unreachable unless faculty grades everyone including non-submitters.

The user wants: Students who haven't attempted/submitted should be **excluded** from the grading denominator. Only students who have a submission should count toward the grading progress.

**Fix:** In both `FacultyProgressTab.tsx` and `FacultyPortal.tsx`, change the `isFullyGraded`/progress calculation to only consider students who have a submission for each assessment. **2 files: `FacultyProgressTab.tsx` + `FacultyPortal.tsx`**.

---

## Issue 5: Semester-Session filter — some content persists, some resets

**Diagnosis:** The user wants:

- **Persist across sessions**: Subject assignment (faculty→course mapping), course mapping
- **Fresh per session**: Component data (questions, submissions, reports), data downloads, faculty progress

Currently, `AdminPortal.tsx` filters `viewCourses` and `filteredStudents` by session, which propagates to most tabs. The issue is that assessments are filtered by `session` in some places (DataDownloadsTab) but not in FacultyPortal. The FacultyPortal filters by `a.session` for `courseAssessments` (need to verify).

**Assessment:** This is a data design question more than a code bug. The session filter should already work if assessments have a `session` field. Need to verify the filtering logic in FacultyPortal.

**Fix:** Ensure assessments in FacultyPortal are filtered by the active session. **1 file: `FacultyPortal.tsx`**.
