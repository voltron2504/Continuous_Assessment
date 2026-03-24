# Google Apps Script Canonical Migration

This migration reorganizes legacy Drive files into canonical folders:

Faculty -> CourseName_CourseCode(Specialization) -> Category

## Required Apps Script Action

Add this action branch inside your existing Apps Script `doPost(e)` handler and wire it to your existing Drive helper logic.

```javascript
function doPost(e) {
  var payload = JSON.parse(e.postData.contents || '{}');

  if (payload.action === 'migrateCanonicalFolders') {
    var dryRun = payload.dryRun !== false;
    var result = migrateCanonicalFolders_(dryRun);
    return ContentService
      .createTextOutput(JSON.stringify({
        status: 'success',
        dryRun: dryRun,
        migrated: result.migrated,
        skipped: result.skipped,
        errors: result.errors,
        message: 'Canonical migration completed.'
      }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  // existing branches: save, read, deleteFolder, ...
}

function migrateCanonicalFolders_(dryRun) {
  var stats = { migrated: 0, skipped: 0, errors: 0 };

  // TODO:
  // 1) Locate legacy folders and files using your current patterns.
  // 2) Parse metadata from filenames or parent folders.
  // 3) Build canonical target path:
  //    [facultyName, courseTitle + '_' + courseCode + '(' + specialization + ')', category]
  //    specialization fallback when missing: 'General'
  // 4) Create target folders if missing.
  // 5) Move file with file.moveTo(targetFolder) when !dryRun.
  // 6) Increment migrated/skipped/errors.

  return stats;
}
```

## Frontend Trigger

The frontend helper is available at:

- `migrateDriveFoldersToCanonicalStructure(scriptUrl, { dryRun })`
- File: `src/shared/services/googleDriveService.ts`

Use `dryRun: true` first, review counts, then execute with `dryRun: false`.
