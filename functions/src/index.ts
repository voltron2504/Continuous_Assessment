import * as functions from 'firebase-functions';
import { google } from 'googleapis';
import vision from '@google-cloud/vision';
import * as path from 'path';
import { Readable } from 'stream';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

initializeApp();

const AUDIT_BATCH_DELETE_LIMIT = 400;
const ALLOWED_RETENTION_DAYS = [15, 30, 60, 90, 120] as const;
const AVATAR_MAX_BYTES = 5 * 1024 * 1024;
const BLOCKED_LIKELIHOODS = new Set(['LIKELY', 'VERY_LIKELY']);

const stripDataUrlPrefix = (input: string): string => {
  const marker = 'base64,';
  const index = input.indexOf(marker);
  if (index >= 0) return input.slice(index + marker.length);
  return input;
};

const isBlockedLikelihood = (value?: string | null): boolean => {
  if (!value) return false;
  return BLOCKED_LIKELIHOODS.has(value);
};

const likelihoodToLabel = (value: unknown): string => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') {
    const labels = ['UNKNOWN', 'VERY_UNLIKELY', 'UNLIKELY', 'POSSIBLE', 'LIKELY', 'VERY_LIKELY'];
    return labels[value] || 'UNKNOWN';
  }
  return 'UNKNOWN';
};

const escapeDriveQueryLiteral = (value: string): string => {
  return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
};

// Function to get authenticated Drive client
const getDriveClient = async () => {
  // Expects the service account key in the functions directory
  const keyPath = path.join(__dirname, '../portal-storage-485413-39067e504448.json');
  const auth = new google.auth.GoogleAuth({
    keyFile: keyPath,
    scopes: ['https://www.googleapis.com/auth/drive'],
  });
  return google.drive({ version: 'v3', auth });
};

export const uploadToDrive = functions.https.onCall(async (request) => {
  try {
    const { fileData, fileName, folderPath, rootFolderId, mimeType } = request.data;
    const drive = await getDriveClient();

    // 1. Traverse/Create Folders
    let currentParentId = rootFolderId;
    for (const folderName of folderPath) {
      const safeFolderName = escapeDriveQueryLiteral(folderName);
      const safeParentId = escapeDriveQueryLiteral(currentParentId);
      const q = `mimeType='application/vnd.google-apps.folder' and name='${safeFolderName}' and '${safeParentId}' in parents and trashed=false`;
      const existing = await drive.files.list({ q, fields: 'files(id)' });

      if (existing.data.files && existing.data.files.length > 0) {
        currentParentId = existing.data.files[0].id!;
      } else {
        const newFolder = await drive.files.create({
          requestBody: {
            name: folderName,
            mimeType: 'application/vnd.google-apps.folder',
            parents: [currentParentId],
          },
          fields: 'id',
        });
        currentParentId = newFolder.data.id!;
      }
    }

    // 2. Check for Existing File to Replace
    const safeFileName = escapeDriveQueryLiteral(fileName);
    const safeParentId = escapeDriveQueryLiteral(currentParentId);
    const fileQ = `name='${safeFileName}' and '${safeParentId}' in parents and trashed=false`;
    const existingFile = await drive.files.list({ q: fileQ, fields: 'files(id)' });

    const buffer = Buffer.from(fileData, 'base64');
    const media = {
      mimeType: mimeType || 'application/pdf',
      body: Readable.from(buffer),
    };

    // Dynamic MimeType based on extension
    if (fileName.endsWith('.xlsx'))
      media.mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (fileName.endsWith('.json')) media.mimeType = 'application/json';

    if (existingFile.data.files && existingFile.data.files.length > 0) {
      // Update
      const fileId = existingFile.data.files[0].id!;
      await drive.files.update({
        fileId: fileId,
        media: media,
      });
      functions.logger.info(`Updated file: ${fileName}`);
      return { success: true, fileId, action: 'updated' };
    } else {
      // Create
      const newFile = await drive.files.create({
        requestBody: {
          name: fileName,
          parents: [currentParentId],
        },
        media: media,
        fields: 'id',
      });
      functions.logger.info(`Created file: ${fileName}`);
      return { success: true, fileId: newFile.data.id, action: 'created' };
    }
  } catch (error) {
    functions.logger.error('Drive Upload Error', error);
    throw new Error(`Upload failed: ${error}`);
  }
});

export const moderateAvatarImage = functions.https.onCall(async (request) => {
  const payload = request.data as { imageBase64?: string };
  const imageBase64 = payload?.imageBase64;

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    throw new Error('imageBase64 is required.');
  }

  const cleanedBase64 = stripDataUrlPrefix(imageBase64);
  const imageBuffer = Buffer.from(cleanedBase64, 'base64');

  if (!imageBuffer.length) {
    throw new Error('Invalid image payload.');
  }

  if (imageBuffer.length > AVATAR_MAX_BYTES) {
    return {
      allowed: false,
      reasonCode: 'SIZE_LIMIT',
      reason: 'Avatar exceeds allowed size.',
      safeSearch: null,
    };
  }

  try {
    const visionClient = new vision.ImageAnnotatorClient();
    const [result] = await visionClient.safeSearchDetection({
      image: { content: imageBuffer },
    });

    const safeSearch = result.safeSearchAnnotation;
    const adult = likelihoodToLabel(safeSearch?.adult);
    const racy = likelihoodToLabel(safeSearch?.racy);
    const violence = likelihoodToLabel(safeSearch?.violence);

    const blocked =
      isBlockedLikelihood(adult) || isBlockedLikelihood(racy) || isBlockedLikelihood(violence);

    return {
      allowed: !blocked,
      reasonCode: blocked ? 'CONTENT_POLICY' : 'OK',
      reason: blocked ? 'Avatar rejected by content policy.' : 'Avatar accepted.',
      safeSearch: {
        adult,
        racy,
        violence,
      },
    };
  } catch (error) {
    functions.logger.error('Avatar moderation failed', error);
    return {
      allowed: false,
      reasonCode: 'SERVICE_UNAVAILABLE',
      reason: 'Avatar moderation service unavailable. Please try again later.',
      safeSearch: null,
    };
  }
});

export const unlockSubmissionAttempt = functions.https.onCall(async (request) => {
  const assessmentId = String(request.data?.assessmentId || '').trim();
  const studentId = String(request.data?.studentId || '').trim();
  const providedReason = String(request.data?.reason || '').trim();
  const reason = providedReason || 'Offline reopen request approved by faculty/admin.';
  const actorRoleHint = String(request.data?.actorRole || '').trim();
  const actorIdHint = String(request.data?.actorId || '').trim();
  const actorNameHint = String(request.data?.actorName || '').trim();

  if (!assessmentId || !studentId) {
    throw new Error('assessmentId and studentId are required.');
  }

  const db = getFirestore();
  const submissionId = `${assessmentId}_${studentId}`;
  const submissionRef = db.collection('submissions').doc(submissionId);
  const assessmentRef = db.collection('assessments').doc(assessmentId);
  const activeAttemptRef = db.collection('activeAttempts').doc(submissionId);

  const [submissionSnap, assessmentSnap] = await Promise.all([
    submissionRef.get(),
    assessmentRef.get(),
  ]);

  if (!submissionSnap.exists) {
    throw new Error('Submission record not found.');
  }

  if (!assessmentSnap.exists) {
    throw new Error('Assessment record not found.');
  }

  const before = submissionSnap.data() as Record<string, any>;
  const assessment = assessmentSnap.data() as Record<string, any>;
  const previousAnswers =
    before?.answers && typeof before.answers === 'object' ? before.answers : {};
  const previousRemainingTime =
    typeof before?.remainingTime === 'number' ? before.remainingTime : undefined;
  const attempts = Number(before?.attempts || 0);
  const isLocked = attempts >= 1 || before?.status === 'submitted' || before?.status === 'graded';

  if (!isLocked) {
    throw new Error('This attempt is not locked.');
  }

  let actorRole: 'admin' | 'faculty' = 'admin';
  let actorId = actorIdHint || 'admin';
  let actorName = actorNameHint || 'Admin';
  let authorized = false;

  const authEmail = String((request.auth?.token as { email?: string } | undefined)?.email || '')
    .trim()
    .toLowerCase();

  if (authEmail) {
    let facultyRecord: Record<string, any> | null = null;

    const exactMatch = await db
      .collection('faculty')
      .where('email', '==', authEmail)
      .limit(1)
      .get();
    if (!exactMatch.empty) {
      facultyRecord = exactMatch.docs[0].data() as Record<string, any>;
    } else {
      const fallbackFaculty = await db.collection('faculty').limit(300).get();
      const found = fallbackFaculty.docs.find(
        (doc) =>
          String((doc.data() as Record<string, any>).email || '').toLowerCase() === authEmail,
      );
      if (found) {
        facultyRecord = found.data() as Record<string, any>;
      }
    }

    if (facultyRecord && assessment?.courseId) {
      const courseSnap = await db.collection('courses').doc(String(assessment.courseId)).get();
      const course = courseSnap.exists ? (courseSnap.data() as Record<string, any>) : null;
      if (course && String(course.facultyId || '') === String(facultyRecord.id || '')) {
        authorized = true;
        actorRole = 'faculty';
        actorId = String(facultyRecord.id || actorId || 'faculty');
        actorName = String(facultyRecord.name || actorName || 'Faculty');
      }
    }
  }

  if (!authorized && actorRoleHint === 'admin') {
    authorized = true;
    actorRole = 'admin';
    actorId = actorId || 'admin';
    actorName = actorName || 'Admin';
  }

  if (!authorized && actorRoleHint === 'faculty' && actorIdHint && assessment?.courseId) {
    const courseSnap = await db.collection('courses').doc(String(assessment.courseId)).get();
    const course = courseSnap.exists ? (courseSnap.data() as Record<string, any>) : null;
    if (course && String(course.facultyId || '') === String(actorIdHint || '')) {
      authorized = true;
      actorRole = 'faculty';
      actorId = actorIdHint;
      actorName = actorNameHint || 'Faculty';
    }
  }

  if (!authorized) {
    throw new Error('Not authorized to unlock this submission attempt.');
  }

  const unlockedSubmission = {
    attempts: 0,
    status: 'in_progress',
    answers: previousAnswers,
    questionMarks: {},
    submittedAt: null,
    driveFileId: null,
    notesDriveFileId: before?.notesDriveFileId || null,
    remainingTime: previousRemainingTime,
  };

  const auditId = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const nowMs = Date.now();

  const batch = db.batch();
  batch.set(submissionRef, unlockedSubmission, { merge: true });
  batch.set(
    activeAttemptRef,
    {
      id: submissionId,
      assessmentId,
      studentId,
      status: 'active',
      startedAt: Number(before?.startedAt || nowMs),
      lastSavedAt: nowMs,
      remainingTime: previousRemainingTime,
      draftAnswers: previousAnswers,
    },
    { merge: true },
  );
  batch.delete(db.collection('marks').doc(submissionId));
  batch.set(db.collection('auditLogs').doc(auditId), {
    id: auditId,
    actorId,
    actorRole,
    action: 'unlock_attempt',
    entity: 'submission',
    entityId: submissionId,
    summary: `Submission unlocked for student ${studentId}`,
    metadata: {
      assessmentId,
      studentId,
      reason,
      actorName,
    },
    before,
    after: {
      ...before,
      ...unlockedSubmission,
    },
    createdAt: now,
  });

  await batch.commit();

  functions.logger.info('Submission attempt unlocked', {
    assessmentId,
    studentId,
    actorRole,
    actorId,
  });

  return {
    success: true,
    assessmentId,
    studentId,
  };
});

export const purgeAuditLogsByRetention = functions.https.onCall(async (request) => {
  const rawDays = Number(request.data?.retentionDays);
  if (
    !Number.isInteger(rawDays) ||
    !ALLOWED_RETENTION_DAYS.includes(rawDays as (typeof ALLOWED_RETENTION_DAYS)[number])
  ) {
    throw new Error(`Invalid retentionDays. Allowed values: ${ALLOWED_RETENTION_DAYS.join(', ')}`);
  }

  const db = getFirestore();
  const cutoffIso = new Date(Date.now() - rawDays * 24 * 60 * 60 * 1000).toISOString();
  let totalDeleted = 0;

  let hasMore = true;
  while (hasMore) {
    const snapshot = await db
      .collection('auditLogs')
      .where('createdAt', '<', cutoffIso)
      .limit(AUDIT_BATCH_DELETE_LIMIT)
      .get();

    if (snapshot.empty) {
      hasMore = false;
      continue;
    }

    const batch = db.batch();
    snapshot.docs.forEach((item) => batch.delete(item.ref));
    await batch.commit();

    totalDeleted += snapshot.size;

    hasMore = snapshot.size >= AUDIT_BATCH_DELETE_LIMIT;
  }

  functions.logger.info('Manual audit purge completed', {
    retentionDays: rawDays,
    deletedCount: totalDeleted,
    cutoffIso,
  });

  return {
    retentionDays: rawDays,
    deletedCount: totalDeleted,
    cutoffIso,
  };
});
