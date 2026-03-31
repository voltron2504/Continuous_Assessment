# Google Apps Script Canonical Migration

This document contains the finalized, production-ready Google Apps Script for the Continuous Assessment platform. It handles the **4-segment canonical path array** (`Faculty -> Course -> Category -> ComponentType`) and provides all necessary actions for the frontend sync service.

## Complete Canonical Script (Version 2.5 - MASTER)

Copy the entire block below into your Google Apps Script editor. **Ensure you deploy a NEW version and update the URL in Admin Settings.**

```javascript
/**
 * Google Apps Script Backend for Continuous Assessment
 *
 * Version: 4.1 (FIRESTORE-SYNC / SOURCE OF TRUTH)
 * Last Updated: 2026-03-31
 *
 * Features:
 * 1. Registry Mapping: Uses a provided 'registry' from Firestore to move files with 100% accuracy.
 * 2. ID-First Match: If a file ID is in the registry, it's moved to its exact target immediately.
 * 3. Course-Registry Fallback: Uses a course dictionary to find correct Faculty/Course folders.
 * 4. Ultra Sweep: Still recursively scans to find files hidden in student folders.
 */

function doGet(e) {
  var action = e.parameter.action;
  var fileId = e.parameter.fileId;

  if (action === 'read') return handleRead_(fileId);
  if (action === 'download') return handleDownload_(fileId);

  return errorResponse_('Invalid GET action.');
}

function doPost(e) {
  var data = JSON.parse(e.postData.contents || '{}');
  var action = data.action;

  try {
    if (action === 'save') return handleSave_(data);
    if (action === 'deleteFile') return handleDeleteFile_(data.fileId);
    if (action === 'deleteFolder') return handleDeleteFolder_(data.folderPath);
    if (action === 'migrateCanonicalFolders') {
      var dryRun = data.dryRun !== false;
      var facultyNames = data.facultyNames || [];
      var registry = data.registry || null;
      var stats = migrateUltra_(dryRun, facultyNames, registry);
      return ContentService.createTextOutput(
        JSON.stringify({
          status: 'success',
          dryRun: dryRun,
          ...stats,
        }),
      ).setMimeType(ContentService.MimeType.JSON);
    }

    return errorResponse_('Unknown POST action: ' + action);
  } catch (err) {
    return errorResponse_(err.toString());
  }
}

/**
 * --- Action Handlers ---
 */

function handleSave_(data) {
  var blob = Utilities.newBlob(Utilities.base64Decode(data.fileData), data.mimeType, data.fileName);
  var traversal = getFolderByPathInfo_(data.folderPath);
  var targetFolder = traversal.folder;

  if (!targetFolder) throw new Error('Failed to resolve folder path.');

  if (data.existingFileId) {
    try {
      var oldFile = DriveApp.getFileById(data.existingFileId);
      if (!oldFile.isTrashed()) oldFile.setTrashed(true);
    } catch (e) {}
  }

  var file = targetFolder.createFile(blob);

  return ContentService.createTextOutput(
    JSON.stringify({
      status: 'success',
      fileId: file.getId(),
      folderId: targetFolder.getId(),
      viewUrl: file.getUrl() + '?usp=drivesdk',
    }),
  ).setMimeType(ContentService.MimeType.JSON);
}

function handleRead_(fileId) {
  try {
    var content = DriveApp.getFileById(fileId).getBlob().getDataAsString();
    return ContentService.createTextOutput(
      JSON.stringify({
        status: 'success',
        content: JSON.parse(content),
      }),
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (e) {
    return errorResponse_('Read failed: ' + e.message);
  }
}

function handleDownload_(fileId) {
  try {
    var blob = DriveApp.getFileById(fileId).getBlob();
    return ContentService.createTextOutput(
      JSON.stringify({
        status: 'success',
        content: Utilities.base64Encode(blob.getBytes()),
        mimeType: blob.getContentType(),
      }),
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (e) {
    return errorResponse_('Download failed: ' + e.message);
  }
}

function handleDeleteFile_(fileId) {
  DriveApp.getFileById(fileId).setTrashed(true);
  return ContentService.createTextOutput(JSON.stringify({ status: 'success' })).setMimeType(
    ContentService.MimeType.JSON,
  );
}

function handleDeleteFolder_(path) {
  var traversal = getFolderByPathInfo_(path, false);
  if (traversal.folder) traversal.folder.setTrashed(true);
  return ContentService.createTextOutput(JSON.stringify({ status: 'success' })).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * --- Folder Navigation Helpers ---
 */

function getFolderByPathInfo_(pathSegments, autoCreate) {
  if (autoCreate === undefined) autoCreate = true;
  var segments = Array.isArray(pathSegments) ? pathSegments : [pathSegments];
  var current = getOrCreateValidFolder_(
    DriveApp.getRootFolder(),
    'University_Assessment_Data',
    autoCreate,
  );

  if (!current) return { folder: null };

  for (var i = 0; i < segments.length; i++) {
    if (!segments[i]) continue;
    current = getOrCreateValidFolder_(current, segments[i], autoCreate);
    if (!current) return { folder: null };
  }

  return { folder: current };
}

function getOrCreateValidFolder_(parent, name, autoCreate) {
  var iter = parent.getFoldersByName(name);
  while (iter.hasNext()) {
    var f = iter.next();
    if (!f.isTrashed()) return f;
  }
  return autoCreate ? parent.createFolder(name) : null;
}

/**
 * --- ULTRA MIGRATION ENGINE (VERSION 4.1) ---
 */

function migrateUltra_(dryRun, validFacultyNames, registry) {
  var rootName = 'University_Assessment_Data';
  var stats = { migrated: 0, skipped: 0, errors: 0, message: '', log: [] };
  var startTime = new Date().getTime();

  try {
    var root = getValidFolderByName_(DriveApp.getRootFolder(), rootName);
    if (!root) return { status: 'error', message: 'Root folder not found.' };

    // Deep File Sweep (Recursive Search)
    var files = root.searchFiles('trashed = false');

    while (files.hasNext()) {
      // Respect Apps Script Timeout (6 mins)
      if (new Date().getTime() - startTime > 330000) {
        stats.message = 'Partial success. Time limit reached. Please run again.';
        return stats;
      }

      var file = files.next();
      var fileId = file.getId();
      var fileName = file.getName();

      try {
        var targetPath = null;
        var mappingSource = '';

        // 1. Check Exact ID Registry (Most Accurate)
        if (registry && registry.fileMap && registry.fileMap[fileId]) {
          var fInfo = registry.fileMap[fileId];
          targetPath = [fInfo.faculty, fInfo.courseFolder, fInfo.category, fInfo.component];
          mappingSource = 'REGISTRY (ID)';
        }

        // 2. Check Course Registry Fallback
        if (!targetPath) {
          var code = extractCourseCode_(fileName);
          if (code && registry && registry.courseMap && registry.courseMap[code]) {
            var cInfo = registry.courseMap[code];
            var mapping = inferCategoryAndComponent_(fileName);
            targetPath = [cInfo.faculty, cInfo.folderName, mapping.category, mapping.component];
            mappingSource = 'REGISTRY (COURSE)';
          }
        }

        // 3. Last Resort Heuristic (if no registry match)
        if (!targetPath) {
          // This part remains as a safety net for non-registry files
          // But according to user rules, we should prioritize registry.
          stats.skipped++;
          continue;
        }

        // Execute the direct move
        executeDirectMove_(file, targetPath, dryRun, stats, mappingSource);
      } catch (e) {
        stats.errors++;
        stats.log.push('ERROR: Failed to process "' + fileName + '": ' + e.toString());
      }
    }

    // Cleanup Empty Stray Folders
    if (!dryRun) {
      cleanupEmptyFolders_(root, validFacultyNames, stats);
    }

    stats.message =
      (dryRun ? '[DRY RUN] ' : '[LIVE] ') +
      'Analyzed all files. Processed ' +
      stats.migrated +
      ' items.';
  } catch (e) {
    stats.errors++;
    stats.message = 'Ultra migration error: ' + e.toString();
  }

  return stats;
}

function executeDirectMove_(file, targetPath, dryRun, stats, source) {
  var currentPath = getFullPath_(file);
  var targetPathString = 'Root / University_Assessment_Data / ' + targetPath.join(' / ');

  // Skip if already in the perfect location
  if (currentPath === targetPathString) {
    return;
  }

  if (!dryRun) {
    var targetFolder = getFolderByPathInfo_(targetPath, true).folder;
    file.moveTo(targetFolder);
  }

  stats.migrated++;
  stats.log.push(
    'MOVE (' +
      source +
      '): "' +
      file.getName() +
      '" | FROM: ' +
      currentPath +
      ' | TO: ' +
      targetPathString,
  );
}

function cleanupEmptyFolders_(folder, validFacultyNames, stats) {
  var subs = folder.getFolders();
  while (subs.hasNext()) {
    var sub = subs.next();
    if (sub.isTrashed()) continue;

    // First, go deep
    cleanupEmptyFolders_(sub, validFacultyNames, stats);

    // Only delete if it's NOT a faculty folder and it's EMPTY
    var isFaculty =
      folder.getName() === 'University_Assessment_Data' &&
      isNameInList_(sub.getName(), validFacultyNames);

    if (!isFaculty && !sub.getFiles().hasNext() && !sub.getFolders().hasNext()) {
      try {
        sub.setTrashed(true);
        stats.log.push('CLEANUP: Trashed empty stray folder "' + sub.getName() + '"');
      } catch (e) {}
    }
  }
}

/**
 * --- Shared Utilities ---
 */

function getFullPath_(item) {
  var path = [item.getName()];
  var current = item;
  try {
    var parents = current.getParents();
    while (parents.hasNext()) {
      current = parents.next();
      path.unshift(current.getName());
      parents = current.getParents();
    }
  } catch (e) {}
  return path.join(' / ');
}

function inferCategoryAndComponent_(name) {
  var lower = name.toLowerCase();
  var category = 'Submissions';
  if (lower.indexOf('question') !== -1) category = 'QuestionPapers';
  else if (lower.indexOf('score') !== -1 || lower.indexOf('report') !== -1)
    category = 'ScoreReports';

  var component = 'General';
  var types = ['Class Test', 'Assignment', 'Field Visit', 'Report', 'Quiz', 'Final'];
  for (var i = 0; i < types.length; i++) {
    if (
      lower.indexOf(types[i].toLowerCase().replace(/ /g, '')) !== -1 ||
      lower.indexOf(types[i].toLowerCase()) !== -1
    ) {
      component = types[i];
      break;
    }
  }

  if (name.indexOf('_') !== -1) {
    var parts = name.split('_');
    component = parts[parts.length - 1].replace(/\.[^/.]+$/, '');
  }

  return { category: category, component: component };
}

function extractCourseCode_(str) {
  if (!str) return null;
  // Matches typical course codes like BFA306, BFA306SMM, etc.
  var match = str.match(/[A-Z]{2,}\d+[A-Z0-9]*/);
  return match ? match[0] : null;
}

function isNameInList_(name, list) {
  if (!list || !name) return false;
  return list.some(function (item) {
    return item.toLowerCase().trim() === name.toLowerCase().trim();
  });
}

function getValidFolderByName_(parent, name) {
  var iter = parent.getFoldersByName(name);
  while (iter.hasNext()) {
    var f = iter.next();
    if (!f.isTrashed()) return f;
  }
  return null;
}

function errorResponse_(msg) {
  return ContentService.createTextOutput(
    JSON.stringify({ status: 'error', message: msg }),
  ).setMimeType(ContentService.MimeType.JSON);
}
```

## Deployment Instructions (v3.0 - Rescue Edition)

1.  **Open Google Apps Script**: [script.google.com](https://script.google.com)
2.  **Paste Code**: Replace your existing script with the Version 2.5 code above.
3.  **Deploy**:
    - Click **Deploy** -> **New Deployment**.
    - Select **Web App**.
    - Set "Execute as" to **Me** (The account that owns the University folder).
    - Set "Who has access" to **Anyone**.
    - Click **Deploy**.
4.  **Authorize**: If prompted, grant the script access to your Google Drive.
5.  **Update URL**: Copy the **NEW** Web App URL and paste it into your **Admin Portal -> Settings**.
6.  **Verify**: Try to publish a Question Paper or finalize a Student Submission. Check the browser console (F12) for the `viewUrl` and verify the file exists in the indicated folder.
