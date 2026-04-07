# Changelog

## [app-v2] - 2026-04-07

### Added

- Faculty score consolidation now shows component-wise marks as `graded/total` and subject internal score as `graded/subject total`

### Fixed

- Mobile student portal splash guidelines dialog now opens above the full UI stack, stays centered, and uses a clearer opaque warm off-white surface
- Mobile exam instruction, upload tooltip, and finalize-submit dialogs were re-centered and constrained to avoid edge clipping and full-width desktop stretch
- Handwritten upload replacement flow now allows students to delete a selected file and re-upload the same or a corrected document reliably
- Student logout now clears session-scoped guideline popup state so the splash notice reappears on relogin
- Faculty report export buttons no longer get hidden behind the score consolidation title on mobile and tablet layouts
- Splash screen logo and favicon loading were warmed up for better reliability on mobile and tablet browsers

### Changed

- Handwritten notes upload now stays in a prepared local state until `Finalize & Submit`, with clearer success messaging and re-upload controls
- Student portal mobile header now includes the dark/light theme toggle
- Splash dialog, confirm dialog, and related action buttons were rounded and restyled to better match the app theme
- Faculty report export actions now collapse into compact icon buttons on smaller screens

---

## [app-v2] - 2026-04-05

### Fixed

- Handwritten submission PDFs now render university header image consistently with question papers and typed submissions
- All PDF document types (question papers, typed submissions, handwritten submissions) now use unified HTML rendering for headers, ensuring identical appearance across all document types

### Changed

- Handwritten submission covers now use the same HTML path (`buildPdfDocumentHtml` + `renderPdfHtmlToBlob`) as question papers and typed submissions for guaranteed header consistency
- Removed "Upload Date" from handwritten submission metadata rows for cleaner cover pages

---

## [app-v2] - 2026-04-01

### Fixed

- Student portal now opens with the newest subject/component selected first
- Mandatory exam guidelines were compacted and moved into a cleaner top layout above subject filters
- Student settings password input now uses a proper form flow to avoid browser console warnings

### Changed

- Subject filters are ordered by newest linked component activity instead of the older static subject order

---

## [app-v2] - 2026-04-01

### Added

- Tap-open notes info popover on the exam attempt header
- Fixed mobile exam attempt header and centered mobile bottom submit action

### Fixed

- Mobile exam header width and content overlap issues on the attempt page
- Student confusion during submission by adding clearer save/sync progress states
- Browser tab titles now match the active portal or exam page

### Changed

- Polished desktop and mobile exam attempt control sizing and placement
- Improved mobile action layout for timer, upload, theme toggle, and finalize controls

---

## [app-v2] - 2026-04-01

### Added

- Route-aware browser tab titles for Admin, Faculty, Student, and Student Exam views
- Submission progress indicator for typed and handwritten finalization flows
- Exam attempt theme toggle button in the bottom-right corner

### Fixed

- Typed exam attempts now recover more safely through local draft backup and scoped draft syncing
- Student exam timer freeze caused by attempt-page effect cleanup
- Header controls on the exam attempt page aligned into a compact single-row desktop layout

### Changed

- Increased attempt header control heights for timer, upload, locked, and finalize actions
- Refined exam attempt header UI with centered upload controls and tooltip-based notes guidance
- Scoped Firestore realtime subscriptions by user role to reduce Spark-plan read usage

---

## [app-v2] - 2026-03-31

### Added

- Unified PDF header style for all document types (question papers, typed submissions, handwritten uploads)
- Centralized header config and rendering utilities for jsPDF and HTML-to-PDF flows

### Fixed

- Redundant headers and incorrect labeling in PDFs
- Quiz options now rendered in quiz PDFs
- Lint and Prettier errors resolved across the codebase

### Changed

- All PDF generation logic now uses shared header utilities for consistent appearance

---
