import React, { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import { useAppContext } from '../../../shared/context/AppContext';
import {
  syncFileWithRetry,
  syncJsonFileWithVerification,
  getFileContent,
} from '../../../shared/services/googleDriveService';
import { ActiveAttempt, Question } from '../../../shared/types/types';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';
import { evaluateTimerTick } from '../../../shared/utils/examTimer';
import {
  uploadPolicies,
  validateAppsScriptPayloadSize,
  validateManyFiles,
} from '../../../shared/utils/fileValidator';
import { buildCanonicalDrivePath, resolveSemesterSession } from '../../../shared/utils/drivePaths';
import {
  buildPdfDocumentHtml,
  buildPdfQuestionBlocksHtml,
  pdfDocumentVariants,
  renderPdfHtmlToBlob,
} from '../../../shared/utils/pdfDocument';
import {
  assessmentTypeMatches,
  getAssessmentTypeDisplayName,
} from '../../../shared/utils/assessmentType';

interface ExamInterfaceProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
  examState: string;
  setExamState: (state: string | null) => void;
  isMobile: boolean;
  isTablet: boolean;
  resumeAttempt?: ActiveAttempt | null;
}

type ExamDraftBackup = {
  draftAnswers: Record<string, any>;
  remainingTime: number | null;
  submissionMethod: 'typed' | 'handwritten' | null;
  lastSavedAt: number;
};

type SubmissionPhase = 'preparing' | 'syncing_pdf' | 'syncing_json' | 'finalizing' | 'done';

const submissionPhaseMeta: Record<SubmissionPhase, { label: string; progress: number }> = {
  preparing: { label: 'Preparing submission package...', progress: 20 },
  syncing_pdf: { label: 'Saving answer document to Drive...', progress: 50 },
  syncing_json: { label: 'Saving answer data backup...', progress: 75 },
  finalizing: { label: 'Finalizing submission record...', progress: 92 },
  done: { label: 'Submission completed.', progress: 100 },
};

const getExamDraftStorageKey = (studentId: string, assessmentId: string) =>
  `examDraft:${studentId}:${assessmentId}`;

const readExamDraftBackup = (storageKey: string): ExamDraftBackup | null => {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      draftAnswers:
        parsed.draftAnswers && typeof parsed.draftAnswers === 'object' ? parsed.draftAnswers : {},
      remainingTime:
        typeof parsed.remainingTime === 'number'
          ? parsed.remainingTime
          : (parsed.remainingTime ?? null),
      submissionMethod:
        parsed.submissionMethod === 'typed' || parsed.submissionMethod === 'handwritten'
          ? parsed.submissionMethod
          : null,
      lastSavedAt: Number(parsed.lastSavedAt || 0),
    };
  } catch {
    return null;
  }
};

const writeExamDraftBackup = (storageKey: string, backup: ExamDraftBackup) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(storageKey, JSON.stringify(backup));
};

const clearExamDraftBackup = (storageKey: string) => {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(storageKey);
};

const ExamInterface: React.FC<ExamInterfaceProps> = ({
  isDarkMode,
  onToggleTheme,
  examState,
  setExamState,
  isMobile,
  isTablet: _isTablet,
  resumeAttempt,
}) => {
  const {
    user,
    courses,
    assessments,
    submissionsMap: submissions,
    questionsMap: questions,
    faculty,
    settings,
    attemptExam: onAttemptExam,
    startExamAttempt,
    saveExamAttemptDraft,
    clearExamAttempt,
  } = useAppContext();

  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [_isTimerRunning, setIsTimerRunning] = useState(false);
  const [showTimerWarning, setShowTimerWarning] = useState(false);
  const [localQuestions, setLocalQuestions] = useState<Record<string, Question[]>>({});
  const [fetchingExamQuestions, setFetchingExamQuestions] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isUploadingNotes, setIsUploadingNotes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionPhase, setSubmissionPhase] = useState<SubmissionPhase>('preparing');
  const [lockNotice, setLockNotice] = useState<'typed' | 'handwritten' | 'objective' | null>(null);
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [mobileHeaderOffset, setMobileHeaderOffset] = useState(140);
  const [notesUploadInputKey, setNotesUploadInputKey] = useState(0);
  const [uploadedNotesDriveId, setUploadedNotesDriveId] = useState<string | null>(
    resumeAttempt?.notesDriveFileId || null,
  );
  const [attemptMethod, setAttemptMethod] = useState<'typed' | 'handwritten' | null>(
    resumeAttempt?.submissionMethod || (resumeAttempt?.notesDriveFileId ? 'handwritten' : null),
  );
  const [uploadedNotesName, setUploadedNotesName] = useState<string | null>(null);
  const [notesUploadError, setNotesUploadError] = useState<string | null>(null);
  const [notesUploadStatus, setNotesUploadStatus] = useState<
    'idle' | 'ready' | 'success' | 'error'
  >('idle');
  const hasInitializedAttemptRef = useRef(false);
  const autosaveSignatureRef = useRef<string>('');
  const answersRef = useRef<Record<string, any>>({});
  const timeLeftRef = useRef<number | null>(null);
  const uploadedNotesDriveIdRef = useRef<string | null>(null);
  const pendingNotesBlobRef = useRef<Blob | null>(null);
  const pendingNotesFileNameRef = useRef<string | null>(null);
  const attemptMethodRef = useRef<'typed' | 'handwritten' | null>(
    resumeAttempt?.submissionMethod || (resumeAttempt?.notesDriveFileId ? 'handwritten' : null),
  );
  const hydratedAttemptKeyRef = useRef<string>('');
  const localDraftTimeoutRef = useRef<number | null>(null);
  const lockNoticeTimeoutRef = useRef<number | null>(null);
  const infoPopoverRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);

  const activeAssessment = assessments.find((a) => a.id === examState);
  const currentSubmissionPhase = submissionPhaseMeta[submissionPhase];
  const isObjectiveAssessment = Boolean(
    activeAssessment &&
    String(activeAssessment.type || '')
      .toLowerCase()
      .match(/quiz|mcq/),
  );
  const canUploadHandwrittenNotes =
    Boolean(activeAssessment?.allowNotesUpload) && !isObjectiveAssessment;
  const shouldShowUploadSection = canUploadHandwrittenNotes || isObjectiveAssessment;
  const hasPreparedNotes = notesUploadStatus === 'ready' || notesUploadStatus === 'success';

  const getActiveDraftStorageKey = () => {
    if (!activeAssessment?.id || !user?.id) return null;
    return getExamDraftStorageKey(user.id, activeAssessment.id);
  };

  const clearScheduledLocalDraftWrite = () => {
    if (localDraftTimeoutRef.current) {
      window.clearTimeout(localDraftTimeoutRef.current);
      localDraftTimeoutRef.current = null;
    }
  };

  const clearLocalDraftBackupForCurrentExam = () => {
    const storageKey = getActiveDraftStorageKey();
    clearScheduledLocalDraftWrite();
    if (storageKey) clearExamDraftBackup(storageKey);
  };

  const persistLocalDraftBackup = () => {
    const storageKey = getActiveDraftStorageKey();
    if (!storageKey) return;

    const hasDraftData =
      Object.keys(answersRef.current || {}).length > 0 ||
      Boolean(attemptMethodRef.current) ||
      typeof timeLeftRef.current === 'number';

    if (!hasDraftData) {
      clearExamDraftBackup(storageKey);
      return;
    }

    writeExamDraftBackup(storageKey, {
      draftAnswers: answersRef.current || {},
      remainingTime: timeLeftRef.current ?? null,
      submissionMethod: attemptMethodRef.current,
      lastSavedAt: Date.now(),
    });
  };

  const scheduleLocalDraftBackup = () => {
    clearScheduledLocalDraftWrite();
    localDraftTimeoutRef.current = window.setTimeout(() => {
      persistLocalDraftBackup();
      localDraftTimeoutRef.current = null;
    }, 400);
  };

  const showAttemptLockNotice = (method: 'typed' | 'handwritten' | 'objective') => {
    if (lockNoticeTimeoutRef.current) {
      window.clearTimeout(lockNoticeTimeoutRef.current);
    }
    setLockNotice(method);
    lockNoticeTimeoutRef.current = window.setTimeout(() => {
      setLockNotice(null);
      lockNoticeTimeoutRef.current = null;
    }, 5000);
  };

  const applyDraftSnapshot = (
    draftAnswers: Record<string, any>,
    remainingTime: number | null,
    submissionMethod: 'typed' | 'handwritten' | null,
  ) => {
    answersRef.current = draftAnswers;
    timeLeftRef.current = remainingTime;
    attemptMethodRef.current = submissionMethod;
    setAnswers(draftAnswers);
    setTimeLeft(remainingTime);
    setAttemptMethod(submissionMethod);
  };

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    uploadedNotesDriveIdRef.current = uploadedNotesDriveId;
    if (uploadedNotesDriveId && !attemptMethod) {
      attemptMethodRef.current = 'handwritten';
      setAttemptMethod('handwritten');
    }
  }, [uploadedNotesDriveId, attemptMethod]);

  useEffect(() => {
    attemptMethodRef.current = attemptMethod;
  }, [attemptMethod]);

  const isReportComponent = (type: string) => {
    return assessmentTypeMatches(type, [
      'field visit',
      'study tour',
      'group activity',
      'student driven',
      'literature review',
      'book review',
      'student activities',
    ]);
  };

  const renderTextWithLinks = (text: string) => {
    if (!text) return null;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.split(urlRegex).map((part, i) => {
      if (part.match(urlRegex)) {
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline underline-offset-4 decoration-2"
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };

  const clearPreparedNotes = () => {
    pendingNotesBlobRef.current = null;
    pendingNotesFileNameRef.current = null;
    uploadedNotesDriveIdRef.current = null;
    setUploadedNotesDriveId(null);
    setUploadedNotesName(null);
    setNotesUploadError(null);
    setNotesUploadStatus('idle');
    setNotesUploadInputKey((prev) => prev + 1);
  };

  const handleFinishExam = async () => {
    if (!activeAssessment || !user) return;

    setIsSubmitting(true);
    setSubmissionPhase('preparing');

    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // GUARD: Ensure refs are set before using
    // NOTE: Callers must update answersRef/timeLeftRef whenever answers/timeLeft change.
    if (!answersRef.current) return;
    if (typeof timeLeftRef.current === 'undefined') return;

    const subId = `${activeAssessment.id}_${user.id}`;
    const existingSub = submissions[subId];
    const currentAttempts = existingSub?.attempts ?? 0;
    const nextAttempt = currentAttempts + 1;
    const latestAnswers = answersRef.current;
    const latestTimeLeft = timeLeftRef.current;
    let latestNotesDriveId = uploadedNotesDriveIdRef.current;
    const latestAttemptMethod = attemptMethodRef.current || attemptMethod;

    // --- Generate typed-answers PDF + JSON backup (best-effort: never blocks submission) ---
    let typedAnswersDriveId: string | undefined = undefined;
    let answersJsonDriveId: string | undefined = undefined;
    const currentActiveQuestions = localQuestions[examState] || questions[examState] || [];

    if (
      currentActiveQuestions.length > 0 &&
      settings?.googleAppsScriptUrl &&
      latestAttemptMethod !== 'handwritten'
    ) {
      try {
        setSubmissionPhase('syncing_pdf');
        const typedCategory = 'Submissions';
        const course = courses.find((c) => c.id === activeAssessment.courseId);
        const courseFaculty = faculty.find((f) => f.id === course?.facultyId);
        const facultyName = courseFaculty?.name || 'Unknown Faculty';

        if (import.meta.env.DEV) {
          console.log('[DriveSync] Starting typed submission sync...', {
            courseId: activeAssessment.courseId,
            facultyId: course?.facultyId,
            facultyFound: !!courseFaculty,
            facultyName,
            activeAssessmentId: activeAssessment.id,
          });
        }

        const componentTitle = activeAssessment.scheme || activeAssessment.type;
        const typedFileName =
          `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course?.code || ''}`
            .replace(/[^a-z0-9._-]/gi, '_')
            .concat('.pdf');
        const typedHtml = buildPdfDocumentHtml(settings, {
          componentTitle,
          subtitle: pdfDocumentVariants['typed-submission'].subtitle,
          metadataRows: [
            { label: 'Student Name: ', value: user.name },
            { label: 'PRF No: ', value: user.prfId },
            { label: 'Subject: ', value: course?.title || '' },
            { label: 'Course Code: ', value: course?.code || '' },
            { label: 'Semester: ', value: course?.semester || '' },
            { label: 'Submitted At: ', value: new Date().toLocaleString() },
          ],
          bodyHtml: buildPdfQuestionBlocksHtml({
            questions: currentActiveQuestions,
            answers: latestAnswers,
            assessmentType: activeAssessment.type,
            showAnswers: true,
            highlightSelectedChoice: true,
            showAutoGradedScore: true,
          }),
        });
        const typedBlob = await renderPdfHtmlToBlob(typedHtml, {
          filename: typedFileName,
          html2canvasScale: 2,
        });
        const typedPath = buildCanonicalDrivePath(
          facultyName,
          course || null,
          typedCategory,
          activeAssessment.type || 'Assessment',
          resolveSemesterSession(course, settings),
        );

        if (import.meta.env.DEV) {
          console.log('[DriveSync] Typed Answers Path:', typedPath);
        }

        const uploadedId = await syncFileWithRetry(
          typedBlob,
          typedFileName,
          typedPath,
          settings.googleAppsScriptUrl,
          undefined,
          {
            maxAttempts: 3,
            baseDelayMs: 1000,
            onRetry: (attempt, maxAttempts) => {
              toastInfo(`Saving answers to Drive... (${attempt}/${maxAttempts})`);
            },
          },
        );
        if (uploadedId) typedAnswersDriveId = uploadedId;

        // Also save a lightweight JSON answers file alongside the PDF.
        // This preserves the answers for the faculty grader even after Firestore strips them.
        if (typedAnswersDriveId && course) {
          try {
            setSubmissionPhase('syncing_json');
            const jsonFileName =
              `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course.code || ''}_Answers`
                .replace(/[^a-z0-9._-]/gi, '_')
                .concat('.json');
            // JSON goes in the same Submissions folder as the PDF
            const jsonPath = buildCanonicalDrivePath(
              facultyName,
              course || null,
              'Submissions',
              activeAssessment.type || 'Assessment',
              resolveSemesterSession(course, settings),
            );
            if (import.meta.env.DEV) {
              console.log('[DriveSync] JSON Backup Path:', jsonPath);
            }
            const jsonId = await syncJsonFileWithVerification(
              latestAnswers,
              jsonFileName,
              jsonPath,
              settings.googleAppsScriptUrl,
              undefined,
              { maxAttempts: 2, baseDelayMs: 500 },
            );
            if (jsonId) answersJsonDriveId = jsonId;
          } catch (err: any) {
            console.error('[DriveSync] JSON backup failed (Continuing):', err);
          }
        }
      } catch (err: any) {
        console.error('[DriveSync] Typed PDF sync failed critically:', err);
      }
    }

    try {
      if (latestAttemptMethod === 'handwritten') {
        if (!settings?.googleAppsScriptUrl) {
          throw new Error('Drive sync is unavailable right now. Please try again in a moment.');
        }

        if (pendingNotesBlobRef.current) {
          setSubmissionPhase('syncing_pdf');
          const course = courses.find((c) => c.id === activeAssessment.courseId);
          const courseFaculty = faculty.find((f) => f.id === course?.facultyId);
          const facultyName = courseFaculty?.name || 'Unknown Faculty';
          const category = 'Submissions';
          const path = buildCanonicalDrivePath(
            facultyName,
            course || null,
            category,
            activeAssessment.type || 'Notes',
            resolveSemesterSession(course, settings),
          );
          const uploadFileName =
            pendingNotesFileNameRef.current ||
            `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course?.code || ''}_Handwritten`
              .replace(/[^a-z0-9._-]/gi, '_')
              .concat('.pdf');

          latestNotesDriveId = await syncFileWithRetry(
            pendingNotesBlobRef.current,
            uploadFileName,
            path,
            settings.googleAppsScriptUrl,
            undefined,
            {
              maxAttempts: 3,
              baseDelayMs: 1000,
              onRetry: (attempt, maxAttempts) => {
                toastInfo(`Syncing handwritten notes... (${attempt}/${maxAttempts})`);
              },
            },
          );

          if (!latestNotesDriveId) {
            throw new Error('Unable to sync handwritten notes. Please try again.');
          }

          uploadedNotesDriveIdRef.current = latestNotesDriveId;
          setUploadedNotesDriveId(latestNotesDriveId);
          setNotesUploadStatus('success');
        } else if (!latestNotesDriveId) {
          throw new Error('Please upload your handwritten notes before finalizing.');
        }
      }

      setSubmissionPhase('finalizing');
      await onAttemptExam(
        examState,
        user.id,
        latestAnswers,
        typedAnswersDriveId,
        latestTimeLeft !== null ? latestTimeLeft : undefined,
        nextAttempt,
        latestNotesDriveId || undefined,
        latestAttemptMethod || undefined,
        answersJsonDriveId,
      );
      await clearExamAttempt(examState, user.id);
      clearLocalDraftBackupForCurrentExam();
      clearPreparedNotes();
      setSubmissionPhase('done');
      setExamState(null);
      toastSuccess('Submission recorded successfully.');
    } catch (error: any) {
      setIsSubmitting(false);
      setSubmissionPhase('preparing');
      if (latestAttemptMethod === 'handwritten') {
        setNotesUploadStatus(
          pendingNotesBlobRef.current ? 'ready' : latestNotesDriveId ? 'success' : 'error',
        );
        setNotesUploadError(
          error?.message || 'Unable to finalize your submission. Please try again.',
        );
      }
      toastError(error?.message || 'Unable to finalize your submission. Please try again.');
    }
  };

  const startTimerCountdown = () => {
    if (timerRef.current) return;

    setIsTimerRunning(true);
    setShowTimerWarning(false);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        const tick = evaluateTimerTick(prev);
        timeLeftRef.current = tick.nextTimeLeft;

        if (tick.shouldFinish) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          handleFinishExam();
          return tick.nextTimeLeft;
        }

        if (tick.shouldShowOneMinuteWarning) {
          setShowTimerWarning(true);
          setTimeout(() => setShowTimerWarning(false), 5000);
        }

        return tick.nextTimeLeft;
      });
    }, 1000);
  };

  const ensureTimerStarted = () => {
    if (timerRef.current) return;
    if (typeof timeLeftRef.current !== 'number' || timeLeftRef.current <= 0) return;
    startTimerCountdown();
  };

  const handleNotesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0 || !user || !activeAssessment) return;
    if (!canUploadHandwrittenNotes) {
      toastInfo('Handwritten upload is unavailable for objective assessments.');
      return;
    }

    const fileValidation = validateManyFiles(files, uploadPolicies.notes, 'Notes file');
    if (!fileValidation.ok) {
      setNotesUploadStatus('error');
      setNotesUploadError(fileValidation.error || 'Invalid notes file.');
      return;
    }

    setNotesUploadError(null);
    setNotesUploadStatus('idle');
    setUploadedNotesName(null);
    setIsUploadingNotes(true);
    attemptMethodRef.current = 'handwritten';
    setAttemptMethod('handwritten');
    showAttemptLockNotice('handwritten');
    scheduleLocalDraftBackup();

    try {
      const course = courses.find((c) => c.id === activeAssessment.courseId);

      // --- Build cover page using HTML path (identical to question papers & typed submissions) ---
      const componentTitle = activeAssessment.scheme || activeAssessment.type;
      const coverHtml = buildPdfDocumentHtml(settings, {
        componentTitle,
        subtitle: pdfDocumentVariants['handwritten-submission'].subtitle,
        metadataRows: [
          { label: 'Student Name: ', value: user.name },
          { label: 'PRF No: ', value: user.prfId },
          { label: 'Subject: ', value: course?.title || '' },
          { label: 'Course Code: ', value: course?.code || '' },
          { label: 'Semester: ', value: course?.semester || '' },
        ],
        bodyHtml: '',
      });
      const coverBlob = await renderPdfHtmlToBlob(coverHtml);
      const coverBuffer = await coverBlob.arrayBuffer();

      // --- Process each uploaded file: images/DOCX into jsPDF, collect PDF buffers ---
      const contentDoc = new jsPDF();
      const pageWidth = contentDoc.internal.pageSize.getWidth();
      const pageHeight = contentDoc.internal.pageSize.getHeight();
      const margin = 20;
      let hasContentPages = false;
      const pdfPageBuffers: ArrayBuffer[] = [];

      for (const file of files) {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const isImage =
          file.type.startsWith('image/') ||
          ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tiff', 'heic', 'heif'].includes(ext);
        const isPdf = file.type === 'application/pdf' || ext === 'pdf';
        const isDocx = ['doc', 'docx'].includes(ext);

        if (isImage) {
          const imageData = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (ev) => resolve(ev.target?.result as string);
            reader.readAsDataURL(file);
          });
          if (hasContentPages) contentDoc.addPage();
          hasContentPages = true;
          try {
            const imgProps = contentDoc.getImageProperties(imageData);
            const ratio = Math.min(
              (pageWidth - 2 * margin) / imgProps.width,
              (pageHeight - 2 * margin) / imgProps.height,
            );
            const w = imgProps.width * ratio;
            const h = imgProps.height * ratio;
            contentDoc.addImage(imageData, 'JPEG', (pageWidth - w) / 2, (pageHeight - h) / 2, w, h);
          } catch {
            contentDoc.setFont('times', 'normal');
            contentDoc.setFontSize(11);
            contentDoc.text(
              `[Image: ${file.name} — format not supported on this device]`,
              margin,
              margin + 12,
            );
          }
        } else if (isPdf) {
          // Collect PDF buffers to merge later via pdf-lib
          const buf = await file.arrayBuffer();
          pdfPageBuffers.push(buf);
        } else if (isDocx) {
          // Extract raw text via mammoth, render into jsPDF pages
          try {
            const buf = await file.arrayBuffer();
            const mammothModule = await import('mammoth');
            const mammoth = mammothModule.default ?? (mammothModule as any);
            const { value: rawText } = await mammoth.extractRawText({ arrayBuffer: buf });
            if (hasContentPages) contentDoc.addPage();
            hasContentPages = true;
            let ty = margin;
            contentDoc.setFont('times', 'bold');
            contentDoc.setFontSize(11);
            contentDoc.text(`Document: ${file.name}`, margin, ty);
            ty += 10;
            contentDoc.setFont('times', 'normal');
            contentDoc.setFontSize(10);
            const textLines = contentDoc.splitTextToSize(
              rawText || '(No text content extracted)',
              pageWidth - 2 * margin,
            );
            for (const line of textLines) {
              if (ty > pageHeight - margin) {
                contentDoc.addPage();
                ty = margin;
              }
              contentDoc.text(line, margin, ty);
              ty += 5.5;
            }
          } catch {
            if (hasContentPages) contentDoc.addPage();
            hasContentPages = true;
            contentDoc.setFont('times', 'normal');
            contentDoc.setFontSize(11);
            contentDoc.text(`[${file.name}: could not extract text content]`, margin, margin + 12);
          }
        }
      }

      // --- Merge cover + content pages via pdf-lib ---
      const { PDFDocument } = await import('pdf-lib');
      const mergedDoc = await PDFDocument.create();

      // 1. Cover page (HTML-rendered, identical to question paper headers)
      const coverPdf = await PDFDocument.load(coverBuffer);
      const coverPages = await mergedDoc.copyPages(coverPdf, coverPdf.getPageIndices());
      coverPages.forEach((p) => mergedDoc.addPage(p));

      // 2. Image / DOCX content pages from jsPDF
      if (hasContentPages) {
        const contentPdf = await PDFDocument.load(contentDoc.output('arraybuffer'));
        const contentPages = await mergedDoc.copyPages(contentPdf, contentPdf.getPageIndices());
        contentPages.forEach((p) => mergedDoc.addPage(p));
      }

      // 3. Uploaded PDF pages
      for (const pdfBuf of pdfPageBuffers) {
        try {
          const srcPdf = await PDFDocument.load(pdfBuf);
          const srcPages = await mergedDoc.copyPages(srcPdf, srcPdf.getPageIndices());
          srcPages.forEach((p) => mergedDoc.addPage(p));
        } catch {
          // Skip malformed or password-protected PDFs
        }
      }

      const mergedBytes = await mergedDoc.save();
      const finalBlob = new Blob([mergedBytes as any], { type: 'application/pdf' });

      const payloadSizeValidation = validateAppsScriptPayloadSize(finalBlob.size);
      if (!payloadSizeValidation.ok) {
        throw new Error(
          `${payloadSizeValidation.error} Current upload backend cannot safely handle large payloads.`,
        );
      }

      const baseName = `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course?.code || ''}_Handwritten`;
      const fileName = baseName.replace(/[^a-z0-9._-]/gi, '_') + '.pdf';
      const preparedFileLabel = files.length > 1 ? `${files.length} Files Merged` : files[0].name;
      pendingNotesBlobRef.current = finalBlob;
      pendingNotesFileNameRef.current = fileName;
      uploadedNotesDriveIdRef.current = null;
      setUploadedNotesDriveId(null);
      setUploadedNotesName(preparedFileLabel);
      setNotesUploadStatus('ready');
      setNotesUploadError(null);
      toastSuccess(`Upload complete. ${preparedFileLabel} is ready and will sync on final submit.`);
    } catch (error: any) {
      setNotesUploadStatus('error');
      setNotesUploadError(error.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploadingNotes(false);
    }
  };

  useEffect(() => {
    if (!activeAssessment || !user?.id) return;

    if (isObjectiveAssessment) {
      clearPreparedNotes();
      attemptMethodRef.current = 'typed';
      setAttemptMethod('typed');
      showAttemptLockNotice('objective');
    }

    const limit = activeAssessment.timeLimit ? parseInt(activeAssessment.timeLimit.toString()) : 0;
    const defaultSeconds = limit > 0 ? limit * 60 : null;
    const attemptKey = `${activeAssessment.id}_${user.id}`;
    const storageKey = getExamDraftStorageKey(user.id, activeAssessment.id);
    const localDraft = readExamDraftBackup(storageKey);
    const serverDraft = resumeAttempt
      ? {
          draftAnswers: resumeAttempt.draftAnswers || {},
          remainingTime:
            typeof resumeAttempt.remainingTime === 'number'
              ? resumeAttempt.remainingTime
              : defaultSeconds,
          submissionMethod: resumeAttempt.submissionMethod || null,
          lastSavedAt: Number(resumeAttempt.lastSavedAt || 0),
        }
      : null;

    const shouldHydrateFreshSession = hydratedAttemptKeyRef.current !== attemptKey;
    const canHydrateLateServerDraft =
      hydratedAttemptKeyRef.current === attemptKey &&
      Boolean(serverDraft) &&
      !attemptMethodRef.current &&
      !uploadedNotesDriveIdRef.current &&
      Object.keys(answersRef.current || {}).length === 0;

    if (!shouldHydrateFreshSession && !canHydrateLateServerDraft) return;

    const preferredDraft =
      localDraft && (!serverDraft || localDraft.lastSavedAt >= serverDraft.lastSavedAt)
        ? localDraft
        : serverDraft;
    const savedAnswers = preferredDraft?.draftAnswers || {};
    const savedTime =
      typeof preferredDraft?.remainingTime === 'number'
        ? preferredDraft.remainingTime
        : defaultSeconds;
    const savedMethod = preferredDraft?.submissionMethod || null;

    if (serverDraft && (!localDraft || serverDraft.lastSavedAt >= localDraft.lastSavedAt)) {
      const serverIsFreshReset =
        Object.keys(serverDraft.draftAnswers || {}).length === 0 && !serverDraft.submissionMethod;
      if (serverIsFreshReset) {
        clearExamDraftBackup(storageKey);
      }
    }

    uploadedNotesDriveIdRef.current = resumeAttempt?.notesDriveFileId || null;
    setUploadedNotesDriveId(resumeAttempt?.notesDriveFileId || null);
    applyDraftSnapshot(savedAnswers, savedTime, savedMethod);

    const shouldResumeRunningTimer =
      typeof savedTime === 'number' && limit > 0 && savedTime < limit * 60 && savedTime > 0;

    if (shouldResumeRunningTimer) {
      startTimerCountdown();
    } else {
      setIsTimerRunning(false);
    }

    if (!resumeAttempt && (!hasInitializedAttemptRef.current || shouldHydrateFreshSession)) {
      startExamAttempt(activeAssessment.id, user.id, defaultSeconds ?? undefined);
      hasInitializedAttemptRef.current = true;
    }

    hydratedAttemptKeyRef.current = attemptKey;
    autosaveSignatureRef.current = `${JSON.stringify(savedAnswers)}::${savedTime ?? 'null'}::${savedMethod ?? 'null'}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAssessment?.id, resumeAttempt, user?.id, isObjectiveAssessment]);

  useEffect(() => {
    if (!resumeAttempt?.notesDriveFileId) return;
    pendingNotesBlobRef.current = null;
    pendingNotesFileNameRef.current = null;
    setUploadedNotesName((prev) => prev || 'Handwritten submission synced');
    setNotesUploadError(null);
    setNotesUploadStatus('success');
  }, [resumeAttempt?.notesDriveFileId]);

  useEffect(() => {
    if (!activeAssessment || !user?.id) return;

    // Uses refs (not reactive state) so this effect only re-runs when the exam
    // session changes — NOT on every timer tick or keystroke.
    const persistDraft = () => {
      // GUARD: Ensure refs are set before using
      // NOTE: Callers must update answersRef/timeLeftRef whenever answers/timeLeft change.
      if (!answersRef.current) return;
      if (typeof timeLeftRef.current === 'undefined') return;
      const signature = `${JSON.stringify(answersRef.current)}::${timeLeftRef.current ?? 'null'}::${attemptMethodRef.current ?? 'null'}`;
      if (signature === autosaveSignatureRef.current) return;
      autosaveSignatureRef.current = signature;
      void saveExamAttemptDraft(
        activeAssessment.id,
        user.id,
        answersRef.current,
        timeLeftRef.current ?? undefined,
        attemptMethodRef.current ?? undefined,
      );
    };

    const interval = setInterval(persistDraft, 60000);

    const handleBeforeUnload = () => {
      persistLocalDraftBackup();
      persistDraft();
    };
    const handleVisibilitySave = () => {
      if (document.hidden) {
        persistLocalDraftBackup();
        persistDraft();
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    document.addEventListener('visibilitychange', handleVisibilitySave);

    return () => {
      clearInterval(interval);
      // No persistDraft() here — beforeunload handles browser close,
      // visibilitychange handles tab switch, handleFinishExam handles exam end.
      window.removeEventListener('beforeunload', handleBeforeUnload);
      document.removeEventListener('visibilitychange', handleVisibilitySave);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAssessment?.id, user?.id, saveExamAttemptDraft, activeAssessment]);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (examState) {
        if (activeAssessment && isReportComponent(activeAssessment.type)) return;
        e.preventDefault();
        toastError('Pasting is not allowed during the exam!');
      }
    };

    document.addEventListener('paste', handlePaste);

    if (
      examState &&
      (!questions[examState] || questions[examState].length === 0) &&
      !localQuestions[examState] &&
      activeAssessment?.driveFileId &&
      settings?.googleAppsScriptUrl
    ) {
      const fetchQs = async () => {
        setFetchingExamQuestions(true);
        try {
          const fetched = await getFileContent(
            activeAssessment.driveFileId,
            settings.googleAppsScriptUrl,
          );
          if (fetched) setLocalQuestions((prev) => ({ ...prev, [examState]: fetched }));
        } catch {
          toastError('Error loading question paper from Drive.');
        } finally {
          setFetchingExamQuestions(false);
        }
      };
      fetchQs();
    }

    return () => {
      document.removeEventListener('paste', handlePaste);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examState, activeAssessment, questions, settings]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (lockNoticeTimeoutRef.current) {
        window.clearTimeout(lockNoticeTimeoutRef.current);
        lockNoticeTimeoutRef.current = null;
      }
      clearScheduledLocalDraftWrite();
    };
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!infoPopoverRef.current) return;
      const target = event.target as Node | null;
      if (target && infoPopoverRef.current.contains(target)) return;
      setIsInfoOpen(false);
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsInfoOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleEscape);

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    if (!isMobile) return;

    const updateHeaderOffset = () => {
      const nextHeight = headerRef.current?.offsetHeight || 0;
      if (nextHeight > 0) {
        setMobileHeaderOffset(nextHeight + 12);
      }
    };

    updateHeaderOffset();
    window.addEventListener('resize', updateHeaderOffset);

    return () => {
      window.removeEventListener('resize', updateHeaderOffset);
    };
  }, [isMobile, attemptMethod, isUploadingNotes, isInfoOpen, timeLeft, shouldShowUploadSection]);

  if (!activeAssessment) return null;

  const activeQuestions = localQuestions[examState] || questions[examState] || [];
  const formatTime = (seconds: number) => {
    const positiveSeconds = Math.max(0, seconds);
    const mins = Math.floor(positiveSeconds / 60);
    const secs = positiveSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}
    >
      {showTimerWarning && (
        <div className="fixed top-16 left-1/2 z-[999] -translate-x-1/2 animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3 border border-amber-400/40 bg-amber-500 px-4 py-3 text-white">
            <span className="material-symbols-outlined animate-bounce">timer</span>
            <div>
              <p className="text-xs font-bold">1 Minute Remaining!</p>
              <p className="text-xs text-white/80">Please wrap up your answers and submit.</p>
            </div>
          </div>
        </div>
      )}

      {lockNotice && (
        <div className="fixed top-28 left-1/2 z-[998] -translate-x-1/2 animate-in fade-in slide-in-from-top duration-300">
          <div
            className={`border px-4 py-3 text-xs font-semibold ${
              lockNotice === 'typed'
                ? 'border-blue-500/30 bg-blue-500 text-white'
                : lockNotice === 'handwritten'
                  ? 'border-emerald-500/30 bg-emerald-500 text-white'
                  : 'border-amber-500/30 bg-amber-500 text-slate-950'
            }`}
          >
            {lockNotice === 'typed'
              ? 'Manual typing selected. Upload is now locked.'
              : lockNotice === 'handwritten'
                ? 'Handwritten upload selected. Typing is now locked.'
                : 'Handwritten upload is unavailable for objective assessments.'}
          </div>
        </div>
      )}

      <div
        ref={headerRef}
        className={`z-40 border-b backdrop-blur ${isMobile ? 'fixed inset-x-0 top-0' : 'sticky top-0'} ${isDarkMode ? 'border-slate-800 bg-slate-950/95' : 'border-slate-300 bg-slate-100/95'}`}
        style={isMobile ? { width: '100vw', maxWidth: '100vw' } : undefined}
      >
        <div className={`w-full px-4 py-3 md:mx-auto md:max-w-6xl md:px-6 ${isMobile ? '' : ''}`}>
          <div className="flex items-start justify-between gap-3 md:hidden">
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-base font-bold">
                {getAssessmentTypeDisplayName(activeAssessment.title || activeAssessment.type)}
              </h1>
              <p
                className={`text-[10px] uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                {getAssessmentTypeDisplayName(activeAssessment.type)}
              </p>
            </div>
            {timeLeft !== null && (
              <div
                className={`flex h-[50px] shrink-0 items-center gap-2 rounded-xl border px-4 text-sm font-bold ${isDarkMode ? 'border-primary/30 bg-slate-900 text-primary' : 'border-primary/30 bg-white text-primary'}`}
              >
                <span className="material-symbols-outlined text-[16px]">timer</span>
                {formatTime(timeLeft)}
              </div>
            )}
          </div>

          {isMobile && shouldShowUploadSection && (
            <div className="mt-3 flex items-center justify-center gap-3">
              <div ref={infoPopoverRef} className="relative flex shrink-0 items-center">
                <button
                  type="button"
                  aria-label="Upload notes help"
                  aria-expanded={isInfoOpen}
                  onClick={() => setIsInfoOpen((prev) => !prev)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border text-[12px] transition-colors ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}
                >
                  <span className="material-symbols-outlined text-[16px]">info</span>
                </button>
                {isInfoOpen && (
                  <div
                    className={`fixed left-1/2 z-20 mt-2 w-[min(16rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl border px-3 py-2 text-[10px] leading-relaxed shadow-lg ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-200' : 'border-slate-300 bg-white text-slate-700'}`}
                    style={{ top: `${Math.max(mobileHeaderOffset - 6, 84)}px` }}
                  >
                    {isObjectiveAssessment
                      ? 'Objective assessments are typed-only. Handwritten upload remains locked for the full attempt.'
                      : 'Upload handwritten answers here before finalizing your submission. Accepted: PDF, DOC, DOCX, JPG, PNG, WEBP, HEIC, GIF. Max: 30MB per file.'}
                  </div>
                )}
              </div>
              {attemptMethod === 'typed' || isObjectiveAssessment ? (
                <div className="flex h-[52px] min-w-[180px] shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-500/15 px-4 text-amber-500 select-none">
                  <span className="material-symbols-outlined text-[18px]">lock</span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide">
                    Upload Locked
                  </span>
                </div>
              ) : (
                <label
                  className={`flex h-[52px] min-w-[180px] shrink-0 items-center justify-center gap-2 rounded-xl border px-4 transition-all ${
                    isUploadingNotes
                      ? 'border-amber-300 bg-amber-50 text-amber-700 animate-pulse cursor-wait'
                      : hasPreparedNotes
                        ? 'cursor-not-allowed border-slate-500 bg-slate-400 text-slate-100'
                        : 'border-emerald-500 bg-emerald-500 text-white cursor-pointer active:scale-95'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {isUploadingNotes
                      ? 'hourglass_empty'
                      : hasPreparedNotes
                        ? 'check_circle'
                        : 'add_photo_alternate'}
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide">
                    {isUploadingNotes
                      ? 'Uploading...'
                      : hasPreparedNotes
                        ? 'Uploaded'
                        : 'Upload Notes'}
                  </span>
                  <input
                    key={`notes-upload-mobile-${notesUploadInputKey}`}
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.bmp,.tiff"
                    className="hidden"
                    disabled={isUploadingNotes || !canUploadHandwrittenNotes || hasPreparedNotes}
                    onChange={handleNotesUpload}
                  />
                </label>
              )}
            </div>
          )}

          {shouldShowUploadSection &&
            (notesUploadStatus === 'ready' ||
              notesUploadStatus === 'success' ||
              notesUploadError) && (
              <div
                className={`mt-3 rounded-2xl border px-4 py-3 md:mt-4 ${
                  notesUploadStatus === 'ready' || notesUploadStatus === 'success'
                    ? isDarkMode
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : isDarkMode
                      ? 'border-red-500/30 bg-red-500/10 text-red-200'
                      : 'border-red-200 bg-red-50 text-red-700'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-1 items-start gap-2 pr-2">
                    <span className="material-symbols-outlined text-[18px]">
                      {notesUploadStatus === 'error'
                        ? 'error'
                        : notesUploadStatus === 'success'
                          ? 'cloud_done'
                          : 'draft'}
                    </span>
                    <p className="min-w-0 break-all text-left text-xs font-semibold leading-relaxed">
                      {notesUploadStatus === 'error'
                        ? notesUploadError
                        : uploadedNotesName
                          ? `${uploadedNotesName} upload success, finalize to submit.`
                          : 'Upload success, finalize to submit.'}
                    </p>
                  </div>
                  {(notesUploadStatus === 'ready' || notesUploadStatus === 'success') && (
                    <button
                      type="button"
                      onClick={clearPreparedNotes}
                      disabled={isSubmitting}
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                        isDarkMode
                          ? 'border-red-500/40 text-red-300 hover:bg-red-500/10'
                          : 'border-red-200 text-red-600 hover:bg-red-50'
                      } ${isSubmitting ? 'cursor-not-allowed opacity-60' : ''}`}
                      aria-label="Delete uploaded notes"
                      title="Delete and re-upload"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                    </button>
                  )}
                </div>
              </div>
            )}

          <div className="hidden md:flex md:items-center md:justify-between md:gap-4">
            <div className="min-w-0 md:max-w-[26%] lg:max-w-[30%]">
              <h1 className="truncate text-base font-bold md:text-lg">
                {getAssessmentTypeDisplayName(activeAssessment.title || activeAssessment.type)}
              </h1>
              <p
                className={`text-[10px] uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                {getAssessmentTypeDisplayName(activeAssessment.type)}
              </p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center justify-center gap-2 md:flex-nowrap md:flex-1 md:justify-center md:gap-2">
              {shouldShowUploadSection && (
                <>
                  <div ref={infoPopoverRef} className="relative flex shrink-0 items-center">
                    <button
                      type="button"
                      aria-label="Upload notes help"
                      aria-expanded={isInfoOpen}
                      onClick={() => setIsInfoOpen((prev) => !prev)}
                      className={`flex h-[32px] w-[32px] items-center justify-center rounded-full border text-[12px] transition-colors ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500' : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400'}`}
                    >
                      <span className="material-symbols-outlined text-[14px]">info</span>
                    </button>
                    {isInfoOpen && (
                      <div
                        className={`absolute left-1/2 top-full z-20 mt-2 w-64 -translate-x-1/2 rounded-xl border px-3 py-2 text-[10px] leading-relaxed shadow-lg ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-200' : 'border-slate-300 bg-white text-slate-700'}`}
                      >
                        {isObjectiveAssessment
                          ? 'Objective assessments are typed-only. Handwritten upload remains locked for the full attempt.'
                          : 'Upload handwritten answers here before finalizing your submission. Accepted: PDF, DOC, DOCX, JPG, PNG, WEBP, HEIC, GIF. Max: 30MB per file.'}
                      </div>
                    )}
                  </div>
                  {attemptMethod === 'typed' || isObjectiveAssessment ? (
                    <div className="flex h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border border-amber-400 bg-amber-500/15 px-3 text-amber-500 select-none">
                      <span className="material-symbols-outlined text-base">lock</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide">
                        Upload Locked
                      </span>
                    </div>
                  ) : (
                    <label
                      className={`flex h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl border px-3 transition-all ${
                        isUploadingNotes
                          ? 'border-amber-300 bg-amber-50 text-amber-700 animate-pulse cursor-wait'
                          : hasPreparedNotes
                            ? 'cursor-not-allowed border-slate-500 bg-slate-400 text-slate-100'
                            : 'border-emerald-500 bg-emerald-500 text-white cursor-pointer active:scale-95'
                      }`}
                    >
                      <span className="material-symbols-outlined text-base">
                        {isUploadingNotes
                          ? 'hourglass_empty'
                          : hasPreparedNotes
                            ? 'check_circle'
                            : 'add_photo_alternate'}
                      </span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide">
                        {isUploadingNotes
                          ? 'Uploading...'
                          : hasPreparedNotes
                            ? 'Uploaded'
                            : 'Upload Notes'}
                      </span>
                      <input
                        key={`notes-upload-desktop-${notesUploadInputKey}`}
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.bmp,.tiff"
                        className="hidden"
                        disabled={
                          isUploadingNotes || !canUploadHandwrittenNotes || hasPreparedNotes
                        }
                        onChange={handleNotesUpload}
                      />
                    </label>
                  )}
                </>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-center gap-2 md:justify-end">
              {timeLeft !== null && (
                <div
                  className={`flex h-[48px] shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-bold ${isDarkMode ? 'border-primary/30 bg-slate-900 text-primary' : 'border-primary/30 bg-white text-primary'}`}
                >
                  <span className="material-symbols-outlined text-[15px]">timer</span>
                  {formatTime(timeLeft)}
                </div>
              )}
              <button
                onClick={() => setShowSubmitConfirm(true)}
                disabled={isUploadingNotes}
                className={`h-[50px] shrink-0 rounded-xl border px-5 text-[11px] font-semibold uppercase tracking-wide transition-colors ${isUploadingNotes ? 'cursor-not-allowed border-slate-400 text-slate-400' : 'border-primary bg-primary text-slate-950'}`}
              >
                {isUploadingNotes ? 'Upload in Progress...' : 'Finalize & Submit'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
        className={`fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full border transition-colors ${isDarkMode ? 'border-slate-700 bg-slate-900 text-slate-200 hover:border-slate-500' : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'}`}
      >
        <span className="material-symbols-outlined text-[18px]">
          {isDarkMode ? 'light_mode' : 'dark_mode'}
        </span>
      </button>

      {isMobile && (
        <button
          onClick={() => setShowSubmitConfirm(true)}
          disabled={isUploadingNotes}
          className={`fixed bottom-4 left-1/2 z-30 flex min-h-[54px] w-[min(248px,calc(100vw-7rem))] -translate-x-1/2 items-center justify-center rounded-2xl border px-6 py-3 text-center text-[13px] font-semibold uppercase tracking-wide transition-colors ${isUploadingNotes ? 'cursor-not-allowed border-slate-400 text-slate-400' : 'border-primary bg-primary text-slate-950'}`}
        >
          {isUploadingNotes ? 'Upload in Progress...' : 'Finalize & Submit'}
        </button>
      )}

      <div
        className={`mx-auto w-full max-w-6xl px-4 py-8 md:px-6 md:py-10 ${isMobile ? 'pb-24 pt-[124px]' : ''}`}
        style={isMobile ? { paddingTop: mobileHeaderOffset } : undefined}
      >
        <div
          className={`mb-6 flex flex-col gap-4 border-b pb-5 md:flex-row md:items-start md:justify-between ${isDarkMode ? 'border-slate-800' : 'border-slate-300'}`}
        >
          <div className="w-full md:w-1/3">
            <h2
              className={`text-[11px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              Attempt Workspace
            </h2>
          </div>
        </div>

        {fetchingExamQuestions ? (
          <div className="flex flex-col items-center justify-center py-20">
            <div className="mb-8 size-16 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
            <p className="text-xs font-black uppercase tracking-[0.3em] text-slate-400">
              Securing Question Paper...
            </p>
          </div>
        ) : (
          <div className="space-y-8 md:space-y-10">
            {activeQuestions.map((q, idx) => (
              <div
                key={q.id}
                className={`space-y-4 border-b pb-6 ${isDarkMode ? 'border-slate-800' : 'border-slate-300'}`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`flex h-6 min-w-6 items-center justify-center border text-[11px] font-bold ${isDarkMode ? 'border-primary/30 text-primary' : 'border-primary/30 text-primary'}`}
                  >
                    {idx + 1}
                  </div>
                  <div className="flex-1 space-y-2">
                    <h3 className="text-sm font-semibold leading-6 md:text-base">
                      {renderTextWithLinks(q.text)}
                    </h3>
                  </div>
                </div>
                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) =>
                      attemptMethod === 'handwritten' ? (
                        <div
                          key={optIdx}
                          className={`flex items-center gap-3 border px-3 py-2 opacity-40 grayscale cursor-not-allowed select-none ${isDarkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-300 bg-slate-200'}`}
                        >
                          <span className="text-sm font-medium">{opt}</span>
                        </div>
                      ) : (
                        <label
                          key={optIdx}
                          className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors ${
                            answers[q.id] === opt
                              ? 'border-primary bg-primary/10'
                              : isDarkMode
                                ? 'border-slate-800 bg-slate-900 hover:border-slate-700'
                                : 'border-slate-300 bg-white hover:border-slate-400'
                          }`}
                        >
                          <input
                            type="radio"
                            checked={answers[q.id] === opt}
                            onChange={() => {
                              ensureTimerStarted();
                              if (attemptMethodRef.current !== 'typed') {
                                attemptMethodRef.current = 'typed';
                                setAttemptMethod('typed');
                                showAttemptLockNotice('typed');
                              }
                              answersRef.current = { ...answersRef.current, [q.id]: opt };
                              setAnswers((prev) => ({ ...prev, [q.id]: opt }));
                              scheduleLocalDraftBackup();
                            }}
                            className="hidden"
                          />
                          <span className="text-sm font-medium">{opt}</span>
                        </label>
                      ),
                    )}
                  </div>
                ) : (
                  <textarea
                    className={`w-full rounded-xl border px-3 py-3 text-sm leading-6 outline-none transition-colors ${
                      isDarkMode
                        ? 'border-slate-800 bg-slate-950 text-slate-200 focus:border-primary'
                        : 'border-slate-300 bg-white text-slate-900 focus:border-primary'
                    } ${
                      attemptMethod === 'handwritten'
                        ? 'cursor-not-allowed border-slate-800 opacity-40 grayscale'
                        : isDarkMode
                          ? 'hover:border-slate-700'
                          : 'hover:border-slate-400'
                    }`}
                    rows={5}
                    placeholder={
                      attemptMethod === 'handwritten'
                        ? 'Manual typing is locked because you uploaded notes.'
                        : 'Draft your response...'
                    }
                    disabled={attemptMethod === 'handwritten'}
                    value={answers[q.id] || ''}
                    onChange={(e) => {
                      ensureTimerStarted();
                      if (attemptMethodRef.current !== 'typed') {
                        attemptMethodRef.current = 'typed';
                        setAttemptMethod('typed');
                        showAttemptLockNotice('typed');
                      }
                      answersRef.current = { ...answersRef.current, [q.id]: e.target.value };
                      setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }));
                      scheduleLocalDraftBackup();
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4 bg-[#0a0f1c]/80 backdrop-blur-sm">
          <div className="relative w-[min(92vw,32rem)] rounded-[1.75rem] border border-white/5 bg-[#131b2c] p-6 shadow-2xl md:p-8">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="mb-1 flex size-14 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-[#1e2332]">
                {isSubmitting ? (
                  <div className="size-8 border-4 border-[#34d399] border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <span className="material-symbols-outlined text-[32px] text-amber-500">
                    warning
                  </span>
                )}
              </div>
              <h3 className="text-2xl font-bold text-white tracking-wide">
                {isSubmitting ? 'Submitting…' : 'Finalize Submission?'}
              </h3>
              {isSubmitting ? (
                <div className="w-full space-y-3 px-4">
                  <p className="text-[#9ca3af] text-sm md:text-base font-medium">
                    {currentSubmissionPhase.label}
                  </p>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#34d399] transition-all duration-500"
                      style={{ width: `${currentSubmissionPhase.progress}%` }}
                    />
                  </div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">
                    Please keep this window open until submission completes.
                  </p>
                </div>
              ) : (
                <p className="text-[#9ca3af] text-sm md:text-base font-medium md:whitespace-nowrap px-4">
                  Warning: After submitting, you{' '}
                  <span className="text-amber-500 font-bold">cannot re-attempt</span> this
                  assessment without explicit faculty permission.
                </p>
              )}

              <div className="mt-6 flex w-full gap-4 md:mt-8">
                <button
                  onClick={() => {
                    if (!isSubmitting) setShowSubmitConfirm(false);
                  }}
                  disabled={isSubmitting}
                  className="flex-1 rounded-2xl border border-slate-600 bg-[#232a3b] px-5 py-4 text-[12px] font-bold uppercase tracking-wide text-slate-300 transition-colors hover:bg-[#2d364b] hover:text-white whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (isUploadingNotes || isSubmitting) return;
                    handleFinishExam();
                  }}
                  disabled={isUploadingNotes || isSubmitting}
                  className={`flex-1 flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl border px-5 py-4 text-[12px] font-bold uppercase tracking-wide transition-colors ${isUploadingNotes || isSubmitting ? 'cursor-not-allowed border-slate-400 bg-slate-300 text-slate-500' : 'border-[#34d399] bg-[#34d399] text-slate-950 hover:brightness-110'}`}
                >
                  {isSubmitting
                    ? 'Please wait…'
                    : isUploadingNotes
                      ? 'Uploading…'
                      : 'Confirm Submit'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamInterface;
