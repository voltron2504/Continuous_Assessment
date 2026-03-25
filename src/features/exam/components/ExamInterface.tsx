import React, { useState, useEffect, useRef } from 'react';
import { jsPDF } from 'jspdf';
import { useAppContext } from '../../../shared/context/AppContext';
import { syncFileWithRetry, getFileContent } from '../../../shared/services/googleDriveService';
import { ActiveAttempt, Question } from '../../../shared/types/types';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';
import { evaluateTimerTick } from '../../../shared/utils/examTimer';
import {
  uploadPolicies,
  validateAppsScriptPayloadSize,
  validateManyFiles,
} from '../../../shared/utils/fileValidator';
import {
  buildCanonicalDrivePath,
  sanitizeDrivePathSegment,
} from '../../../shared/utils/drivePaths';

interface ExamInterfaceProps {
  isDarkMode: boolean;
  examState: string;
  setExamState: (state: string | null) => void;
  isMobile: boolean;
  isTablet: boolean;
  resumeAttempt?: ActiveAttempt | null;
}

const ExamInterface: React.FC<ExamInterfaceProps> = ({
  isDarkMode,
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
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [showTimerWarning, setShowTimerWarning] = useState(false);
  const [localQuestions, setLocalQuestions] = useState<Record<string, Question[]>>({});
  const [fetchingExamQuestions, setFetchingExamQuestions] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isUploadingNotes, setIsUploadingNotes] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [uploadedNotesDriveId, setUploadedNotesDriveId] = useState<string | null>(null);
  const [, setUploadedNotesName] = useState<string | null>(null);
  const [, setNotesUploadError] = useState<string | null>(null);
  const hasInitializedAttemptRef = useRef(false);
  const autosaveSignatureRef = useRef<string>('');
  const answersRef = useRef<Record<string, any>>({});
  const timeLeftRef = useRef<number | null>(null);
  const tabSwitchCountRef = useRef(0);
  const uploadedNotesDriveIdRef = useRef<string | null>(null);

  const activeAssessment = assessments.find((a) => a.id === examState);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    tabSwitchCountRef.current = tabSwitchCount;
  }, [tabSwitchCount]);

  useEffect(() => {
    uploadedNotesDriveIdRef.current = uploadedNotesDriveId;
  }, [uploadedNotesDriveId]);

  const isReportComponent = (type: string) => {
    const reportTypes = [
      'field visit',
      'student driven',
      'literature review',
      'book review',
      'student activities',
    ];
    return reportTypes.some((t) => type.toLowerCase().includes(t));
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

  const handleFinishExam = async () => {
    if (!activeAssessment || !user) return;

    setIsSubmitting(true);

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
    const latestTabSwitchCount = tabSwitchCountRef.current;
    const latestNotesDriveId = uploadedNotesDriveIdRef.current;
    const answersWithMeta = { ...latestAnswers, _tabSwitchViolations: latestTabSwitchCount };

    // --- Generate typed-answers PDF (best-effort: never blocks submission) ---
    let typedAnswersDriveId: string | undefined = undefined;
    const currentActiveQuestions = localQuestions[examState] || questions[examState] || [];

    if (currentActiveQuestions.length > 0 && settings?.googleAppsScriptUrl) {
      try {
        const course = courses.find((c) => c.id === activeAssessment.courseId);
        const courseFaculty = faculty.find((f) => f.id === course?.facultyId);
        const facultyName = courseFaculty ? courseFaculty.name : 'Unknown Faculty';

        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const pageHeight = doc.internal.pageSize.getHeight();
        const margin = 20;
        let y = margin;

        // Header image
        if (settings.headerImageUrl) {
          try {
            const imgData = await new Promise<string>((resolve, reject) => {
              const img = new Image();
              img.crossOrigin = 'Anonymous';
              img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d');
                ctx?.drawImage(img, 0, 0);
                resolve(canvas.toDataURL('image/png'));
              };
              img.onerror = () => reject();
              img.src = settings.headerImageUrl!;
            });
            doc.addImage(imgData, 'PNG', (pageWidth - 60) / 2, y, 60, 15);
            y += 22;
          } catch {
            // Continue without header image
          }
        }

        doc.setFont('times', 'bold');
        doc.setFontSize(18);
        doc.text(settings.name || 'UNIVERSITY NAME', pageWidth / 2, y, { align: 'center' });
        y += 10;
        doc.setFontSize(14);
        doc.text(settings.school || 'SCHOOL NAME', pageWidth / 2, y, { align: 'center' });
        y += 8;
        doc.setFontSize(12);
        doc.text(activeAssessment.type.toUpperCase(), pageWidth / 2, y, { align: 'center' });
        y += 7;
        doc.text('STUDENT TYPED SUBMISSION', pageWidth / 2, y, { align: 'center' });
        doc.line(pageWidth / 2 - 45, y + 2, pageWidth / 2 + 45, y + 2);
        y += 14;

        const detailsX = 30;
        const valueX = 75;
        doc.setFontSize(11);
        const detailRows: [string, string][] = [
          ['Student Name:', user.name],
          ['PRF No:', user.prfId],
          ['Subject:', course?.title || ''],
          ['Course Code:', course?.code || ''],
          ['Semester:', course?.semester || ''],
          ['Submitted At:', new Date().toLocaleString()],
        ];
        for (const [label, value] of detailRows) {
          doc.setFont('times', 'bold');
          doc.text(label, detailsX, y);
          doc.setFont('times', 'normal');
          doc.text(value, valueX, y);
          y += 8;
        }
        doc.setDrawColor(0, 0, 0);
        doc.line(margin, y + 2, pageWidth - margin, y + 2);
        y += 10;

        let autoGradedTotal = 0;
        let autoGradedMax = 0;
        const hasCorrectAnswers = currentActiveQuestions.some(
          (q) => q.correctAnswer != null && q.correctAnswer !== '',
        );

        for (let i = 0; i < currentActiveQuestions.length; i++) {
          const q = currentActiveQuestions[i];
          const studentAnswer = latestAnswers[q.id];

          if (y > pageHeight - 60) {
            doc.addPage();
            y = margin;
          }

          // Question header
          doc.setFont('times', 'bold');
          doc.setFontSize(11);
          doc.text(`Q${i + 1}.  (${q.marks} pts)`, margin, y);
          y += 7;

          // Question text (word-wrapped)
          doc.setFont('times', 'normal');
          doc.setFontSize(11);
          const qLines = doc.splitTextToSize(q.text, pageWidth - 2 * margin - 6);
          for (const line of qLines) {
            if (y > pageHeight - margin) {
              doc.addPage();
              y = margin;
            }
            doc.text(line, margin + 4, y);
            y += 6;
          }
          y += 3;

          if (q.type === 'mcq' && q.options) {
            const optionLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
            const hasCorrect = q.correctAnswer != null && q.correctAnswer !== '';

            for (let oi = 0; oi < q.options.length; oi++) {
              if (y > pageHeight - margin) {
                doc.addPage();
                y = margin;
              }
              const opt = q.options[oi];
              const letter = optionLetters[oi] || String(oi + 1);
              const isChosen = studentAnswer === opt;
              const isCorrect = hasCorrect && q.correctAnswer === opt;

              let prefix = `   ${letter}. `;
              let indicator = '';
              if (isChosen && isCorrect) {
                prefix = `  \u25CF ${letter}. `;
                indicator = '  \u2713';
                doc.setTextColor(0, 140, 0);
              } else if (isChosen && hasCorrect) {
                prefix = `  \u25CF ${letter}. `;
                indicator = '  \u2717';
                doc.setTextColor(200, 0, 0);
              } else if (isChosen) {
                prefix = `  \u25CF ${letter}. `;
                doc.setTextColor(30, 30, 200);
              } else if (isCorrect) {
                indicator = '  \u2713';
                doc.setTextColor(0, 140, 0);
              } else {
                doc.setTextColor(90, 90, 90);
              }

              const optLines = doc.splitTextToSize(
                prefix + opt + indicator,
                pageWidth - 2 * margin - 12,
              );
              for (const line of optLines) {
                if (y > pageHeight - margin) {
                  doc.addPage();
                  y = margin;
                }
                doc.text(line, margin + 10, y);
                y += 6;
              }
              doc.setTextColor(0, 0, 0);
            }

            if (hasCorrect) {
              const earned = studentAnswer === q.correctAnswer ? (q.marks ?? 0) : 0;
              autoGradedTotal += earned;
              autoGradedMax += q.marks ?? 0;
              doc.setFont('times', 'italic');
              doc.setFontSize(10);
              doc.setTextColor(earned > 0 ? 0 : 180, earned > 0 ? 128 : 0, 0);
              if (y > pageHeight - margin) {
                doc.addPage();
                y = margin;
              }
              doc.text(`Score: ${earned} / ${q.marks}`, margin + 10, y);
              doc.setTextColor(0, 0, 0);
              y += 7;
            } else {
              y += 2;
            }
          } else {
            // Essay / short-answer
            const responseText = studentAnswer ? String(studentAnswer) : '(No response provided)';
            doc.setFont('times', 'normal');
            doc.setFontSize(10);
            doc.setTextColor(40, 40, 40);
            const ansLines = doc.splitTextToSize(responseText, pageWidth - 2 * margin - 10);
            for (const line of ansLines) {
              if (y > pageHeight - margin) {
                doc.addPage();
                y = margin;
              }
              doc.text(line, margin + 8, y);
              y += 5.5;
            }
            doc.setTextColor(0, 0, 0);
            y += 4;
          }

          // Light divider between questions
          if (y > pageHeight - margin) {
            doc.addPage();
            y = margin;
          }
          doc.setDrawColor(210, 210, 210);
          doc.line(margin, y, pageWidth - margin, y);
          doc.setDrawColor(0, 0, 0);
          y += 7;
        }

        // Footer total
        if (hasCorrectAnswers) {
          if (y > pageHeight - 20) {
            doc.addPage();
            y = margin;
          }
          doc.setFont('times', 'bold');
          doc.setFontSize(13);
          doc.text(
            `AUTO-GRADED TOTAL: ${autoGradedTotal} / ${autoGradedMax}`,
            pageWidth / 2,
            y + 6,
            { align: 'center' },
          );
        }

        const typedBlob = doc.output('blob');
        const typedFileName =
          `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course?.code || ''}_TypedAnswers`
            .replace(/[^a-z0-9._-]/gi, '_')
            .concat('.pdf');
        const typedCategory = `TypedAnswers_${sanitizeDrivePathSegment(activeAssessment.type || 'Typed')}`;
        const typedPath = buildCanonicalDrivePath(facultyName, course || null, typedCategory);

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
      } catch {
        // Best-effort — don't block submission if PDF generation or upload fails
      }
    }

    try {
      await onAttemptExam(
        examState,
        user.id,
        answersWithMeta,
        typedAnswersDriveId,
        latestTimeLeft !== null ? latestTimeLeft : undefined,
        nextAttempt,
        latestNotesDriveId || undefined,
      );
      await clearExamAttempt(examState, user.id);
      setExamState(null);
      toastSuccess('Submission recorded successfully.');
    } catch {
      setIsSubmitting(false);
      toastError('Unable to finalize your submission. Please try again.');
    }
  };

  const startTimerCountdown = () => {
    if (timerRef.current) return;

    setIsTimerRunning(true);
    setShowTimerWarning(false);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        const tick = evaluateTimerTick(prev);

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

  const handleNotesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0 || !settings?.googleAppsScriptUrl || !user || !activeAssessment) return;

    const fileValidation = validateManyFiles(files, uploadPolicies.notes, 'Notes file');
    if (!fileValidation.ok) {
      setNotesUploadError(fileValidation.error || 'Invalid notes file.');
      return;
    }

    setNotesUploadError(null);
    setIsUploadingNotes(true);

    try {
      const course = courses.find((c) => c.id === activeAssessment.courseId);
      const courseFaculty = faculty.find((f) => f.id === course?.facultyId);
      const facultyName = courseFaculty ? courseFaculty.name : 'Unknown Faculty';

      // --- Build header/cover page in jsPDF ---
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 20;
      let y = margin;

      if (settings.headerImageUrl) {
        try {
          const imgData = await new Promise<string>((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'Anonymous';
            img.onload = () => {
              const canvas = document.createElement('canvas');
              canvas.width = img.width;
              canvas.height = img.height;
              const ctx = canvas.getContext('2d');
              ctx?.drawImage(img, 0, 0);
              resolve(canvas.toDataURL('image/png'));
            };
            img.onerror = () => reject();
            img.src = settings.headerImageUrl!;
          });
          doc.addImage(imgData, 'PNG', (pageWidth - 60) / 2, y, 60, 15);
          y += 22;
        } catch {
          // Continue without header image when loading fails.
        }
      }

      doc.setFont('times', 'bold');
      doc.setFontSize(18);
      doc.text(settings.name || 'UNIVERSITY NAME', pageWidth / 2, y, { align: 'center' });
      y += 10;
      doc.setFontSize(14);
      doc.text(settings.school || 'SCHOOL NAME', pageWidth / 2, y, { align: 'center' });
      y += 8;
      doc.setFontSize(12);
      doc.text(activeAssessment.type.toUpperCase(), pageWidth / 2, y, { align: 'center' });
      y += 7;
      doc.text('STUDENT HANDWRITTEN SUBMISSION', pageWidth / 2, y, { align: 'center' });
      doc.line(pageWidth / 2 - 48, y + 2, pageWidth / 2 + 48, y + 2);
      y += 14;

      const detailsX = 30;
      const valueX = 75;
      doc.setFontSize(11);
      const detailRows: [string, string][] = [
        ['Student Name:', user.name],
        ['PRF No:', user.prfId],
        ['Subject:', course?.title || ''],
        ['Course Code:', course?.code || ''],
        ['Semester:', course?.semester || ''],
        ['Upload Date:', new Date().toLocaleString()],
      ];
      for (const [label, value] of detailRows) {
        doc.setFont('times', 'bold');
        doc.text(label, detailsX, y);
        doc.setFont('times', 'normal');
        doc.text(value, valueX, y);
        y += 8;
      }

      // --- Process each uploaded file and add content into doc / collect PDFs ---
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
          doc.addPage();
          try {
            const imgProps = doc.getImageProperties(imageData);
            const ratio = Math.min(
              (pageWidth - 2 * margin) / imgProps.width,
              (pageHeight - 2 * margin) / imgProps.height,
            );
            const w = imgProps.width * ratio;
            const h = imgProps.height * ratio;
            doc.addImage(imageData, 'JPEG', (pageWidth - w) / 2, (pageHeight - h) / 2, w, h);
          } catch {
            doc.setFont('times', 'normal');
            doc.setFontSize(11);
            doc.text(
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
            doc.addPage();
            let ty = margin;
            doc.setFont('times', 'bold');
            doc.setFontSize(11);
            doc.text(`Document: ${file.name}`, margin, ty);
            ty += 10;
            doc.setFont('times', 'normal');
            doc.setFontSize(10);
            const textLines = doc.splitTextToSize(
              rawText || '(No text content extracted)',
              pageWidth - 2 * margin,
            );
            for (const line of textLines) {
              if (ty > pageHeight - margin) {
                doc.addPage();
                ty = margin;
              }
              doc.text(line, margin, ty);
              ty += 5.5;
            }
          } catch {
            doc.addPage();
            doc.setFont('times', 'normal');
            doc.setFontSize(11);
            doc.text(`[${file.name}: could not extract text content]`, margin, margin + 12);
          }
        }
      }

      // --- Merge jsPDF cover+content with any uploaded PDFs via pdf-lib ---
      let finalBlob: Blob;

      if (pdfPageBuffers.length > 0) {
        const { PDFDocument } = await import('pdf-lib');
        const mergedDoc = await PDFDocument.create();

        // Copy pages from jsPDF master (cover + images + DOCX text)
        const masterPdf = await PDFDocument.load(doc.output('arraybuffer'));
        const masterPages = await mergedDoc.copyPages(masterPdf, masterPdf.getPageIndices());
        masterPages.forEach((p) => mergedDoc.addPage(p));

        // Append each uploaded PDF's pages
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
        finalBlob = new Blob([mergedBytes], { type: 'application/pdf' });
      } else {
        finalBlob = doc.output('blob');
      }

      const payloadSizeValidation = validateAppsScriptPayloadSize(finalBlob.size);
      if (!payloadSizeValidation.ok) {
        throw new Error(
          `${payloadSizeValidation.error} Current upload backend cannot safely handle large payloads.`,
        );
      }

      const baseName = `${user.name}_${user.prfId}_${activeAssessment.type || 'Assessment'}_${course?.code || ''}_Handwritten`;
      const fileName = baseName.replace(/[^a-z0-9._-]/gi, '_') + '.pdf';
      const category = `Handwritten_${sanitizeDrivePathSegment(activeAssessment.type || 'Notes')}`;
      const path = buildCanonicalDrivePath(facultyName, course || null, category);

      const driveId = await syncFileWithRetry(
        finalBlob,
        fileName,
        path,
        settings.googleAppsScriptUrl,
        undefined,
        {
          maxAttempts: 3,
          baseDelayMs: 1000,
          onRetry: (attempt, maxAttempts) => {
            toastInfo(`Upload interrupted. Retrying (${attempt}/${maxAttempts})...`);
          },
        },
      );

      if (driveId) {
        setUploadedNotesDriveId(driveId);
        setUploadedNotesName(files.length > 1 ? `${files.length} Files Merged` : files[0].name);
      }
    } catch (error: any) {
      setNotesUploadError(error.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploadingNotes(false);
    }
  };

  useEffect(() => {
    if (!activeAssessment || !user?.id) return;

    const limit = activeAssessment.timeLimit ? parseInt(activeAssessment.timeLimit.toString()) : 0;
    const defaultSeconds = limit > 0 ? limit * 60 : null;
    const savedAnswers = resumeAttempt?.draftAnswers || {};
    const savedTime =
      typeof resumeAttempt?.remainingTime === 'number'
        ? resumeAttempt.remainingTime
        : defaultSeconds;

    setAnswers(savedAnswers);
    setTimeLeft(savedTime);

    const shouldResumeRunningTimer =
      typeof savedTime === 'number' && limit > 0 && savedTime < limit * 60 && savedTime > 0;

    if (shouldResumeRunningTimer) {
      startTimerCountdown();
    } else {
      setIsTimerRunning(false);
    }

    if (!resumeAttempt && !hasInitializedAttemptRef.current) {
      startExamAttempt(activeAssessment.id, user.id, defaultSeconds ?? undefined);
      hasInitializedAttemptRef.current = true;
    }

    autosaveSignatureRef.current = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeAssessment?.id, user?.id]);

  useEffect(() => {
    if (!activeAssessment || !user?.id) return;

    // Uses refs (not reactive state) so this effect only re-runs when the exam
    // session changes — NOT on every timer tick or keystroke.
    const persistDraft = () => {
      // GUARD: Ensure refs are set before using
      // NOTE: Callers must update answersRef/timeLeftRef whenever answers/timeLeft change.
      if (!answersRef.current) return;
      if (typeof timeLeftRef.current === 'undefined') return;
      const signature = `${JSON.stringify(answersRef.current)}::${timeLeftRef.current ?? 'null'}`;
      if (signature === autosaveSignatureRef.current) return;
      autosaveSignatureRef.current = signature;
      saveExamAttemptDraft(
        activeAssessment.id,
        user.id,
        answersRef.current,
        timeLeftRef.current ?? undefined,
      );
    };

    const interval = setInterval(persistDraft, 30000);

    const handleBeforeUnload = () => persistDraft();
    const handleVisibilitySave = () => {
      if (document.hidden) persistDraft();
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
  }, [activeAssessment?.id, user?.id, saveExamAttemptDraft, activeAssessment]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const isMob = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if (document.hidden && examState && !isMob) {
        setTabSwitchCount((prev) => {
          const next = prev + 1;
          if (next <= 2) {
            toastInfo(`Tab switch detected (${next}/2 grace). Please stay on the exam page.`);
          } else {
            toastError(
              'Repeated tab switching detected. Your activity will be flagged for review.',
            );
          }
          return next;
        });
      }
    };
    const handlePaste = (e: ClipboardEvent) => {
      if (examState) {
        if (activeAssessment && isReportComponent(activeAssessment.type)) return;
        e.preventDefault();
        toastError('Pasting is not allowed during the exam!');
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('paste', handlePaste);

    if (
      examState &&
      (!questions[examState] || questions[examState].length === 0) &&
      !localQuestions[examState]
    ) {
      if (activeAssessment?.driveFileId && settings?.googleAppsScriptUrl) {
        const fetchQs = async () => {
          setFetchingExamQuestions(true);
          try {
            const fetched = await getFileContent(
              activeAssessment.driveFileId!,
              settings.googleAppsScriptUrl!,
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
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('paste', handlePaste);
      if (timerRef.current) clearInterval(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examState, activeAssessment, questions, settings]);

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
      className={`min-h-screen p-4 md:p-8 font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}
    >
      {showTimerWarning && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-[999] animate-in slide-in-from-top duration-300">
          <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-2xl shadow-2xl shadow-amber-500/30">
            <span className="material-symbols-outlined animate-bounce">timer</span>
            <div>
              <p className="font-bold text-sm">1 Minute Remaining!</p>
              <p className="text-xs text-white/80">Please wrap up your answers and submit.</p>
            </div>
          </div>
        </div>
      )}

      <div
        className={`w-full max-w-[98%] mx-auto p-6 md:p-14 rounded-[2.5rem] md:rounded-[3.5rem] border shadow-2xl ${isDarkMode ? 'bg-slate-900 border-primary/10' : 'bg-white border-primary/20'}`}
      >
        <div
          className={`flex flex-col md:flex-row items-center justify-between mb-10 border-b pb-8 gap-6 ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}
        >
          <div className="w-full md:w-1/3 flex flex-col md:items-start gap-1">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl md:text-3xl font-black tracking-tight leading-tight truncate">
                {activeAssessment.title}
              </h1>
              {tabSwitchCount > 0 && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/20 text-red-500 shrink-0">
                  <span className="material-symbols-outlined text-sm">flag</span>
                  <span className="text-[10px] font-bold uppercase tracking-wider">
                    Activity Flag
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="w-full md:flex-1 flex flex-col md:flex-row items-center md:justify-center gap-3 order-3 md:order-2 mt-2 md:mt-0">
            {activeAssessment.allowNotesUpload && (
              <>
                <label
                  className={`flex items-center justify-center gap-3 border-2 transition-all shadow-lg shrink-0
                  ${isMobile ? 'w-full py-4 rounded-2xl' : 'px-6 py-2.5 rounded-2xl h-[52px]'}
                  ${
                    isUploadingNotes
                      ? 'border-amber-300 bg-amber-50 text-amber-700 animate-pulse'
                      : uploadedNotesDriveId
                        ? 'border-emerald-500 bg-emerald-500 text-white'
                        : 'border-emerald-500 bg-emerald-500 text-white cursor-pointer'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg">
                    {isUploadingNotes ? 'hourglass_empty' : 'add_photo_alternate'}
                  </span>
                  <span className="text-[11px] font-semibold uppercase tracking-wide">
                    {isUploadingNotes ? 'Uploading...' : 'Upload Notes'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.bmp,.tiff"
                    className="hidden"
                    disabled={isUploadingNotes}
                    onChange={handleNotesUpload}
                  />
                </label>
                {!isMobile && (
                  <div
                    className={`text-[10px] max-w-[200px] leading-tight opacity-70 space-y-1.5 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}
                  >
                    <p>Upload handwritten answers here before finalizing your submission.</p>
                    <p className="font-bold text-amber-500">
                      Formats: .pdf, .doc, .docx, .jpg, .png, .webp, .heic, .gif
                    </p>
                    <p className="font-bold text-amber-500">Max: 30MB per file.</p>
                  </div>
                )}
                {isMobile && (
                  <div
                    className={`text-[10px] text-center w-full flex flex-col items-center gap-1.5 mt-2 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}
                  >
                    <p className="opacity-70">* Upload handwritten answers here first.</p>
                    <span className="font-bold text-[9px] uppercase tracking-wide text-amber-500 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20">
                      Accepted: PDF, DOC, DOCX, JPG, PNG, WEBP &bull; Max: 30MB
                    </span>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="w-full md:w-1/3 flex justify-between md:justify-end order-2 md:order-3">
            {timeLeft !== null && (
              <div
                className={`text-xl md:text-2xl font-black px-4 py-2 md:p-4 rounded-xl md:rounded-2xl flex items-center shadow-xl ${isDarkMode ? 'bg-primary/10 text-primary' : 'bg-primary/20 text-primary'}`}
              >
                <span className="material-symbols-outlined mr-2">timer</span>
                {formatTime(timeLeft)}
              </div>
            )}
          </div>
        </div>

        {fetchingExamQuestions ? (
          <div className="py-32 flex flex-col items-center justify-center">
            <div className="size-16 border-4 border-primary border-t-transparent rounded-full animate-spin mb-8"></div>
            <p className="font-black text-slate-400 uppercase tracking-[0.3em] text-xs">
              Securing Question Paper...
            </p>
          </div>
        ) : (
          <div className="space-y-12 md:space-y-16">
            {activeQuestions.map((q, idx) => (
              <div key={q.id} className="space-y-6">
                <div className="flex items-start gap-4">
                  <div
                    className={`size-8 rounded-lg ${isDarkMode ? 'bg-primary/20 text-primary' : 'bg-primary text-slate-900'} flex items-center justify-center font-black text-xs shrink-0`}
                  >
                    {idx + 1}
                  </div>
                  <div className="flex-1 space-y-4">
                    <h3 className="text-lg md:text-2xl font-black leading-snug">
                      {renderTextWithLinks(q.text)}
                    </h3>
                  </div>
                </div>
                {q.type === 'mcq' && q.options ? (
                  <div className="space-y-3">
                    {q.options.map((opt, optIdx) => (
                      <label
                        key={optIdx}
                        className={`flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer ${answers[q.id] === opt ? 'border-primary bg-primary/20' : 'border-slate-800 bg-slate-900'}`}
                      >
                        <input
                          type="radio"
                          checked={answers[q.id] === opt}
                          onChange={() => {
                            if (!isTimerRunning && timeLeft) startTimerCountdown();
                            setAnswers({ ...answers, [q.id]: opt });
                          }}
                          className="hidden"
                        />
                        <span className="font-bold">{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea
                    className="w-full p-5 md:p-10 rounded-[1.5rem] md:rounded-[2rem] border-2 outline-none font-bold text-lg bg-slate-900 border-slate-800 text-slate-200 focus:border-primary"
                    rows={6}
                    placeholder="Draft your response..."
                    value={answers[q.id] || ''}
                    onChange={(e) => {
                      if (!isTimerRunning && timeLeft) startTimerCountdown();
                      setAnswers({ ...answers, [q.id]: e.target.value });
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        <div className="mt-12 md:mt-20 pt-8 border-t flex flex-col items-center justify-center sticky bottom-4 z-40">
          <button
            onClick={() => setShowSubmitConfirm(true)}
            disabled={isUploadingNotes}
            className="bg-primary text-slate-950 px-12 py-6 rounded-[1.5rem] font-semibold uppercase tracking-wide shadow-2xl hover:scale-[1.02] hover:shadow-primary/30 transition-all"
          >
            {isUploadingNotes ? 'Upload in Progress...' : 'Finalize & Submit'}
          </button>
        </div>
      </div>

      {showSubmitConfirm && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4 bg-[#0a0f1c]/80 backdrop-blur-sm">
          <div className="relative w-full md:w-auto max-w-[95vw] p-8 md:p-10 rounded-[2rem] shadow-2xl bg-[#131b2c] border border-white/5">
            <div className="flex flex-col items-center text-center gap-4">
              <div className="size-16 rounded-full bg-[#1e2332] flex items-center justify-center mb-1 shrink-0">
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
                <p className="text-[#9ca3af] text-sm md:text-base font-medium px-4">
                  Generating your answer document and uploading to Drive. Please wait…
                </p>
              ) : (
                <p className="text-[#9ca3af] text-sm md:text-base font-medium md:whitespace-nowrap px-4">
                  Warning: After submitting, you{' '}
                  <span className="text-amber-500 font-bold">cannot re-attempt</span> this
                  assessment without explicit faculty permission.
                </p>
              )}

              <div className="flex gap-4 w-full mt-6 md:mt-8 px-4">
                <button
                  onClick={() => {
                    if (!isSubmitting) setShowSubmitConfirm(false);
                  }}
                  disabled={isSubmitting}
                  className="flex-1 py-5 px-6 rounded-[1rem] font-bold text-[13px] uppercase tracking-wide transition-colors bg-[#232a3b] text-slate-300 hover:bg-[#2d364b] hover:text-white whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (isUploadingNotes || isSubmitting) return;
                    handleFinishExam();
                  }}
                  disabled={isUploadingNotes || isSubmitting}
                  className={`flex-1 py-5 px-6 rounded-[1rem] font-bold text-[13px] uppercase tracking-wide transition-all flex items-center justify-center gap-2 whitespace-nowrap ${isUploadingNotes || isSubmitting ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-[#34d399] text-slate-950 hover:brightness-110 shadow-[0_0_20px_rgba(52,211,153,0.3)] hover:shadow-[0_0_25px_rgba(52,211,153,0.4)]'}`}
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
