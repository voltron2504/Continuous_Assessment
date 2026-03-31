# Project Specification: Continuous Assessment (GSD) [FINALIZED]

## Overview

Continuous Assessment is a React-based platform for managing student evaluations. A critical feature is the automatic syncing of student submissions (PDFs and JSON backups) to a canonical Google Drive folder structure.

## Canonical Folder Structure

The system enforces a hierarchical structure on Google Drive:
`Faculty` -> `Course_Code(Specialization)` -> `Category` -> `Component`

## Known Issues

- Student submissions are currently failing to populate the correct folders.
- The Google Apps Script backend requires an update to handle the `folderPath` array sent from the frontend.

## Requirements

- The frontend must generate a path array via `buildCanonicalDrivePath`.
- The Google Apps Script backend must traverse the `folderPath` array and create folders if they don't exist.
- Existing submissions must be migratable to the new canonical structure.
