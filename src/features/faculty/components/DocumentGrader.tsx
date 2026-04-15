import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Assessment,
  Student,
  Course,
  Submission,
  Question,
  UniversitySettings,
  Mark,
} from '../../../shared/types/types';
import { getFileContent, syncFileWithRetry } from '../../../shared/services/googleDriveService';
import { useDeviceType } from '../../../shared/hooks/useDeviceType';
import { toastError, toastSuccess, toastInfo } from '../../../shared/utils/toast';
import { uploadPolicies, validateSingleFile } from '../../../shared/utils/fileValidator';
import { useAppContext } from '../../../shared/context/AppContext';
import { buildCanonicalDrivePath, resolveSemesterSession } from '../../../shared/utils/drivePaths';
import { getAssessmentTypeDisplayName } from '../../../shared/utils/assessmentType';
import {
  buildPdfDocumentHtml,
  buildPdfQuestionBlocksHtml,
  pdfDocumentVariants,
  renderPdfHtmlToBlob,
} from '../../../shared/utils/pdfDocument';

interface DocumentGraderProps {
  assessment: Assessment;
  students: Student[];
  initialStudentIndex: number;
  course: Course;
  submissions: Record<string, Submission>;
  marks: Record<string, Mark>;
  questions: Question[];
  settings: UniversitySettings;
  onSaveMarks: (
    aId: string,
    sId: string,
    qMarks: Record<string, number>,
    total: number,
    isFinalized: boolean,
    gradingMeta?: { notesScore?: number; useNotesScore?: boolean },
  ) => void;
  onDeleteSubmission: (sId: string) => void;
  onReopenAttempt: (aId: string, sId: string, reason: string) => Promise<void>;
  onReopenMarks: (aId: string, sId: string, reason: string) => Promise<void>;
  onExit: () => void;
}

const DocumentGrader: React.FC<DocumentGraderProps> = ({
  assessment,
  students,
  initialStudentIndex,
  course,
  submissions,
  marks,
  questions,
  settings,
  onSaveMarks,
  onDeleteSubmission: _onDeleteSubmission,
  onReopenAttempt,
  onReopenMarks,
  onExit,
}) => {
  // ── Hooks (all unconditional — before any derived values that could throw) ──
  const navigate = useNavigate();
  const { user, updateSubmissions, isLoading } = useAppContext();
  const deviceType = useDeviceType();

  const [currentIndex, setCurrentIndex] = useState(initialStudentIndex);
  const [localMarks, setLocalMarks] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [localQuestions, setLocalQuestions] = useState<Question[]>(questions || []);
  const [loadingContent, setLoadingContent] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [reportText, setReportText] = useState('');
  // typedPdfDriveId / notesScore / useNotesScore are reset by the student-init useEffect on mount
  const [typedPdfDriveId, setTypedPdfDriveId] = useState<string | null>(null);
  const [isGeneratingTypedPdf, setIsGeneratingTypedPdf] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Notes Score Feature
  const [notesScore, setNotesScore] = useState<number>(0);
  const [useNotesScore, setUseNotesScore] = useState<boolean>(false);

  const contentRef = useRef<HTMLDivElement>(null);
  const navScrollRef = useRef<HTMLDivElement>(null);
  const answerCacheRef = useRef<Map<string, Record<string, any>>>(new Map());
  const questionCacheRef = useRef<Map<string, Question[]>>(new Map());

  // ── Derived values (safe now that all hooks are declared above) ─────────────
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';
  const assessmentLabel = getAssessmentTypeDisplayName(assessment?.title || assessment?.type || '');
  const student = students?.[currentIndex];
  const hasRequiredData = !!assessment && !!student && !!course && submissions && marks;
  // Only attempt to access keys if all required data is present
  const submissionKey = hasRequiredData ? `${assessment.id}_${student.id}` : '';
  const submission = hasRequiredData ? submissions[submissionKey] : undefined;
  const mark = hasRequiredData ? marks[submissionKey] : undefined;

  // Safety guard — render a loading placeholder while Firestore hydrates after a refresh.
  // Without this, assessment/student/course are undefined and the JSX below throws,
  // triggering the ErrorBoundary before the redirect useEffect can fire.
  // (This early-return is placed AFTER all hooks so React's rules-of-hooks are satisfied.)

  // Warn before browser refresh/close — triggers native "Leave page?" dialog
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, []);

  // Guard: once Firestore finishes loading, redirect to faculty home if required context is missing
  useEffect(() => {
    if (isLoading) return;
    if (!assessment || !student || !course || !submissions || !marks) {
      toastError(
        'Session context lost. Please select an assessment to evaluate from the faculty dashboard.',
      );
      setTimeout(() => {
        navigate('/faculty', { replace: true });
      }, 500);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, assessment, student, course, submissions, marks]);

  const sanitizeQuestionMarks = (
    marksToSanitize: Record<string, number> | undefined,
    sourceQuestions: Question[],
  ): Record<string, number> => {
    if (!marksToSanitize) return {};
    const validIds = new Set(sourceQuestions.map((q) => String(q.id)));
    const cleaned: Record<string, number> = {};
    Object.entries(marksToSanitize).forEach(([key, value]) => {
      if (!validIds.has(String(key))) return;
      cleaned[String(key)] = Number(value) || 0;
    });
    return cleaned;
  };

  const computeQuestionTotal = (
    marksToCompute: Record<string, number>,
    sourceQuestions: Question[],
  ): number => {
    const validIds = new Set(sourceQuestions.map((q) => String(q.id)));
    return Object.entries(marksToCompute).reduce((sum, [key, value]) => {
      if (!validIds.has(String(key))) return sum;
      return sum + (Number(value) || 0);
    }, 0);
  };

  // Initialize state when student changes
  useEffect(() => {
    const sourceQuestions = questions || [];
    const hasQuestionStructure = sourceQuestions.length > 0;
    const sanitizedFromSubmission = sanitizeQuestionMarks(
      submission?.questionMarks,
      sourceQuestions,
    );
    const sanitizedFromMark = sanitizeQuestionMarks(mark?.questionMarks, sourceQuestions);

    if (hasQuestionStructure) {
      // For question-based assessments, never hydrate synthetic keys like "total".
      setLocalMarks(
        Object.keys(sanitizedFromSubmission).length > 0
          ? sanitizedFromSubmission
          : sanitizedFromMark,
      );
    } else {
      // Direct grading mode uses a single local "total" input.
      setLocalMarks({ total: mark?.score ?? 0 });
    }
    setAnswers(submission?.answers || {});
    setLocalQuestions(questions || []);
    setTypedPdfDriveId(submission?.driveFileId || null);
    setIsDirty(false);
    setReportText('');
    setLoadingContent(false); // always clear spinner when switching students
    setFetchError(null);
    setNotesScore(mark?.notesScore || 0);
    // Respect explicit submissionMethod — NEVER infer from empty answers
    // (answers are stripped after Drive PDF upload — see AppContext attemptExam)
    if (submission?.submissionMethod === 'handwritten') {
      setUseNotesScore(true);
    } else if (submission?.submissionMethod === 'typed') {
      setUseNotesScore(false);
    } else {
      // Legacy submission (no submissionMethod field): preserve existing mark preference
      setUseNotesScore(mark?.useNotesScore ?? false);
    }

    // Fetch content if needed — cancelled flag prevents stale responses from overwriting newer student data
    let cancelled = false;
    const fetchData = async () => {
      if (!settings?.googleAppsScriptUrl) return;

      // For answers, prioritize answersJsonDriveId if available.
      // If it's a typed submission, only fetch from the JSON ID, never from driveFileId (PDF).
      const answersIdToFetch =
        submission?.answersJsonDriveId ||
        (submission?.submissionMethod !== 'typed' ? submission?.driveFileId : undefined);
      const questionFileId = assessment?.driveFileId;
      const cachedAnswers = answersIdToFetch
        ? answerCacheRef.current.get(answersIdToFetch)
        : undefined;
      const cachedQuestions = questionFileId
        ? questionCacheRef.current.get(questionFileId)
        : undefined;

      if (cachedAnswers && (!submission?.answers || Object.keys(submission.answers).length === 0)) {
        setAnswers(cachedAnswers);
      }
      if (cachedQuestions && questions.length === 0) {
        setLocalQuestions(cachedQuestions);
      }

      const shouldFetchAnswers =
        submission &&
        (!submission.answers || Object.keys(submission.answers).length === 0) &&
        answersIdToFetch &&
        !cachedAnswers;
      const shouldFetchQuestions = questions.length === 0 && questionFileId && !cachedQuestions;

      if (shouldFetchAnswers || shouldFetchQuestions) {
        setLoadingContent(true);
        try {
          const [fetchedAnswers, fetchedQs] = await Promise.all([
            shouldFetchAnswers
              ? getFileContent(answersIdToFetch, settings.googleAppsScriptUrl!)
              : Promise.resolve(null),
            shouldFetchQuestions
              ? getFileContent(questionFileId, settings.googleAppsScriptUrl!)
              : Promise.resolve(null),
          ]);

          if (!cancelled && fetchedAnswers) {
            answerCacheRef.current.set(answersIdToFetch, fetchedAnswers);
            setAnswers(fetchedAnswers);
          }
          if (!cancelled && fetchedQs) {
            questionCacheRef.current.set(questionFileId, fetchedQs as Question[]);
            setLocalQuestions(fetchedQs as Question[]);
          }
        } catch {
          if (!cancelled) setFetchError('Error fetching content from Drive.');
        } finally {
          // Always clear the spinner — even if cancelled, we already reset it
          // synchronously at the top of this effect for the new student.
          setLoadingContent(false);
        }
      }
    };

    fetchData();
    return () => {
      cancelled = true;
    };
  }, [currentIndex, assessment, questions, settings, submission, mark]);

  // Auto-scroll active student chip into view on nav
  useEffect(() => {
    if (!navScrollRef.current) return;
    const activeChip =
      navScrollRef.current.querySelector<HTMLButtonElement>('[data-active="true"]');
    if (activeChip)
      activeChip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [currentIndex]);

  // Auto-grade Quiz
  useEffect(() => {
    if (
      assessment?.type === 'Quiz' &&
      localQuestions.length > 0 &&
      Object.keys(answers).length > 0
    ) {
      const newMarks: Record<string, number> = {};
      localQuestions.forEach((q) => {
        if (q.correctAnswer && answers[q.id] === q.correctAnswer) {
          newMarks[q.id] = q.marks;
        } else {
          newMarks[q.id] = 0;
        }
      });
      setLocalMarks(newMarks);
    }
  }, [assessment?.type, localQuestions, answers]);

  // ── Early return: render placeholder while Firestore loads or after refresh ─
  // All hooks are declared above; this conditional return is safe.
  if (isLoading || !hasRequiredData) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-slate-50">
        <div className="size-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-xs font-bold uppercase tracking-widest text-slate-400">Loading…</p>
      </div>
    );
  }

  const totalScore =
    localQuestions.length > 0
      ? computeQuestionTotal(localMarks, localQuestions)
      : Number(localMarks.total || 0);
  const isFinalized = mark?.isFinalized || false;

  const effectiveScore = useNotesScore ? notesScore : totalScore;

  const handleSave = async (finalize: boolean = false) => {
    if (isSaving) return;
    if (effectiveScore > assessment.maxScore) {
      toastError(
        `Cannot save. Total score (${effectiveScore}) exceeds max marks (${assessment.maxScore}) for this component.`,
      );
      return;
    }
    if (
      finalize &&
      !window.confirm('Are you sure you want to FINALIZE this evaluation? Marks will be locked.')
    )
      return;
    setIsSaving(true);
    try {
      const marksToPersist =
        localQuestions.length > 0 ? sanitizeQuestionMarks(localMarks, localQuestions) : {};
      await onSaveMarks(assessment.id, student.id, marksToPersist, effectiveScore, finalize, {
        useNotesScore,
        notesScore,
      });
      setIsDirty(false);
      toastSuccess('Marks saved successfully.');
    } catch {
      toastError('Failed to save marks. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings.googleAppsScriptUrl) return;

    const fileValidation = validateSingleFile(file, uploadPolicies.gradingDocument, 'Upload file');
    if (!fileValidation.ok) {
      toastError(fileValidation.error || 'Invalid file selected.');
      return;
    }

    const ext = file.name.split('.').pop();
    // Rename: StudentName_Component_Subject.ext
    const fileName = `${student.name.replace(/\s+/g, '_')}_${assessment.type.replace(/\s+/g, '_')}_${course.code}.${ext}`;
    const facultyName = user?.name || 'Unknown Faculty';
    const category = 'Report';
    const path = buildCanonicalDrivePath(
      facultyName,
      course,
      category,
      assessment.type,
      resolveSemesterSession(course, settings),
    );

    setLoadingContent(true);
    try {
      const fileId = await syncFileWithRetry(
        file,
        fileName,
        path,
        settings.googleAppsScriptUrl,
        submission?.driveFileId,
        {
          maxAttempts: 3,
          baseDelayMs: 1000,
          onRetry: (attempt, maxAttempts) => {
            toastInfo(`Upload interrupted. Retrying (${attempt}/${maxAttempts})...`);
          },
        },
      );
      // Update submission with new file ID

      // Store locally to be saved on 'Save Draft'
      // Note: We need to ensure we save this fileId to the submission record!
      setAnswers({ ...answers, uploadedFileId: fileId, uploadedFileName: fileName });
      toastSuccess("File uploaded successfully! Click 'Save Draft' to persist.");
      setIsDirty(true);
    } catch {
      toastError('File upload failed. Please try again.');
    } finally {
      setLoadingContent(false);
    }
  };

  const createAndStoreTypedPdf = async (): Promise<string | null> => {
    if (!settings?.googleAppsScriptUrl) {
      toastError('Google Drive sync is not configured.');
      return null;
    }

    if (!submission) {
      toastError('No submission found for this student.');
      return null;
    }

    const answerEntries = Object.entries(answers || {}).filter(([k]) => !k.startsWith('_'));
    if (answerEntries.length === 0 && localQuestions.length === 0) {
      toastInfo('No typed answers available to export.');
      return null;
    }

    setIsGeneratingTypedPdf(true);
    try {
      const sourceQuestions: Question[] = localQuestions.length > 0 ? localQuestions : questions;
      const componentTitle = assessment.scheme || assessment.type;
      const fileName =
        `${student.name}_${student.prfId}_${assessment.type}_${course.code}_TypedAnswers.pdf`.replace(
          /[^a-z0-9._-]/gi,
          '_',
        );
      const html = buildPdfDocumentHtml(settings, {
        componentTitle,
        subtitle: pdfDocumentVariants['typed-submission'].subtitle,
        metadataRows: [
          { label: 'Student Name: ', value: student.name },
          { label: 'PRF No: ', value: student.prfId },
          { label: 'Subject: ', value: course.title || '' },
          { label: 'Course Code: ', value: course.code || '' },
          { label: 'Semester: ', value: course.semester || '' },
          {
            label: 'Submitted At: ',
            value: submission.submittedAt
              ? new Date(submission.submittedAt).toLocaleString()
              : new Date().toLocaleString(),
          },
        ],
        bodyHtml: buildPdfQuestionBlocksHtml({
          questions: sourceQuestions,
          answers,
          assessmentType: assessment.type,
          showAnswers: true,
          highlightSelectedChoice: true,
          showAutoGradedScore: true,
        }),
      });
      const blob = await renderPdfHtmlToBlob(html, {
        filename: fileName,
        html2canvasScale: 2,
      });
      const category = 'Submissions';
      const path = buildCanonicalDrivePath(
        user?.name || 'Unknown Faculty',
        course,
        category,
        assessment.type,
        resolveSemesterSession(course, settings),
      );

      const driveId = await syncFileWithRetry(
        blob,
        fileName,
        path,
        settings.googleAppsScriptUrl,
        submission.driveFileId,
        {
          maxAttempts: 3,
          baseDelayMs: 1000,
          onRetry: (attempt, maxAttempts) => {
            toastInfo(`Generating typed PDF... retry ${attempt}/${maxAttempts}`);
          },
        },
      );

      if (!driveId) {
        toastError('Could not generate typed answers PDF.');
        return null;
      }

      await updateSubmissions({
        id: submission.id,
        driveFileId: driveId,
      });

      setTypedPdfDriveId(driveId);
      toastSuccess('Typed answers PDF generated and saved to Drive.');
      return driveId;
    } catch {
      toastError('Failed to generate typed answers PDF.');
      return null;
    } finally {
      setIsGeneratingTypedPdf(false);
    }
  };

  const handleTypedPdfAction = async () => {
    const existingId = typedPdfDriveId || submission?.driveFileId;
    if (existingId) {
      window.open(`https://drive.google.com/uc?export=download&id=${existingId}`, '_blank');
      return;
    }

    const generatedId = await createAndStoreTypedPdf();
    if (generatedId) {
      window.open(`https://drive.google.com/uc?export=download&id=${generatedId}`, '_blank');
    }
  };

  if (!assessment || !student || !course || !submissions || !marks) {
    // Render nothing while redirecting
    return null;
  }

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

  return (
    <div className="fixed inset-0 bg-slate-100 z-[100] flex flex-col">
      <div className="bg-white border-b-2 border-slate-100 shrink-0 px-4 md:px-6 py-4 landscape:py-1.5 flex flex-wrap lg:flex-nowrap justify-between items-center gap-4 landscape:gap-2 shadow-md z-[110]">
        <div className="flex items-center gap-2 md:gap-4 w-full lg:w-auto">
          <button
            onClick={onExit}
            className="size-10 shrink-0 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors"
          >
            <span className="material-symbols-outlined text-slate-400">arrow_back</span>
          </button>
          <div className="flex flex-col min-w-0 flex-1">
            <h2 className="font-black text-sm md:text-lg text-slate-800 tracking-tight truncate">
              {assessmentLabel}
            </h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide landscape:hidden">
              {course.code}
            </p>
          </div>
        </div>

        {/* Mobile / Tablet — horizontal scroll chip strip */}
        {(isMobile || isTablet) && (
          <div className="flex items-center gap-2 w-full landscape:gap-1">
            {/* Chip strip */}
            <div
              ref={navScrollRef}
              className="flex-1 overflow-x-auto no-scrollbar flex gap-2 snap-x py-1 px-0.5"
            >
              {students.map((s, i) => {
                const isActive = currentIndex === i;
                const isGraded = !!marks[`${assessment.id}_${s.id}`]?.isFinalized;
                const hasSub = !!submissions[`${assessment.id}_${s.id}`];
                return (
                  <button
                    key={s.id}
                    data-active={isActive ? 'true' : 'false'}
                    onClick={() => {
                      if (isDirty && !window.confirm('You have unsaved changes. Discard them?'))
                        return;
                      setCurrentIndex(i);
                    }}
                    className={`snap-start shrink-0 flex flex-col items-center justify-center px-3 py-1.5 rounded-full transition-all border font-bold text-center ${
                      isActive
                        ? 'bg-primary/15 text-primary border-primary/30 shadow-sm'
                        : 'bg-slate-100 text-slate-600 border-transparent hover:bg-slate-200'
                    }`}
                  >
                    <span className="text-[11px] font-black leading-tight whitespace-nowrap flex items-center gap-1">
                      {hasSub && (
                        <span
                          className={`size-1.5 rounded-full shrink-0 ${isGraded ? 'bg-primary' : 'bg-amber-400'}`}
                        ></span>
                      )}
                      {i + 1}. {s.name.split(' ')[0]}
                    </span>
                    <span
                      className={`text-[8px] font-bold uppercase tracking-wide leading-none mt-0.5 ${isActive ? 'text-primary/70' : 'text-slate-400'}`}
                    >
                      {s.prfId}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Reopen action buttons */}
            {(() => {
              const sub = submissions[`${assessment.id}_${students[currentIndex].id}`];
              const canReopenSubmission =
                !!sub &&
                ((sub.attempts ?? 0) >= 1 || sub.status === 'submitted' || sub.status === 'graded');
              if (!canReopenSubmission) return null;
              return (
                <div className="flex items-center gap-1.5 shrink-0">
                  {canReopenSubmission && (
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        if (
                          !window.confirm(
                            `Reopen ${students[currentIndex].name}'s ${assessmentLabel} attempt?\n\nThis will permanently delete their current submission and move associated Drive files to the Trash. They will be able to re-submit from scratch.`,
                          )
                        )
                          return;
                        try {
                          await onReopenAttempt(
                            assessment.id,
                            students[currentIndex].id,
                            'Offline reopen request approved by evaluator.',
                          );
                          toastSuccess('Submission reopened successfully.');
                        } catch (error: any) {
                          toastError(error?.message || 'Failed to reopen submission.');
                        }
                      }}
                      className="size-9 rounded-full border border-amber-400 bg-amber-100 text-amber-700 hover:bg-amber-200 flex items-center justify-center shadow-sm shrink-0"
                      title="Reopen Submission"
                    >
                      <span className="material-symbols-outlined text-sm font-bold">
                        restart_alt
                      </span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* Notes Score Panel — shown when allowNotesUpload or any explicit submission method */}
        {(assessment.allowNotesUpload || submission?.submissionMethod) && (
          <div
            className={`flex items-center gap-3 px-4 py-2 landscape:py-1 rounded-2xl border w-full lg:w-auto overflow-x-auto transition-colors ${
              submission?.submissionMethod === 'handwritten'
                ? 'bg-amber-50 border-amber-200'
                : 'bg-blue-50 border-blue-200'
            }`}
          >
            <span
              className={`material-symbols-outlined text-lg shrink-0 ${
                submission?.submissionMethod === 'handwritten' ? 'text-amber-500' : 'text-blue-500'
              }`}
            >
              {submission?.submissionMethod === 'handwritten' ? 'edit_note' : 'description'}
            </span>
            <div className="flex flex-col shrink-0">
              <p
                className={`text-[9px] font-semibold uppercase tracking-wide ${
                  submission?.submissionMethod === 'handwritten'
                    ? 'text-amber-600'
                    : 'text-blue-600'
                }`}
              >
                {submission?.submissionMethod ? 'Submission Mode' : 'Scoring Mode'}
              </p>

              {/* LOCKED mode badge — for explicit typed/handwritten submissionMethod */}
              {submission?.submissionMethod === 'typed' && (
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[9px] font-black px-2 py-1 rounded-lg bg-slate-900 text-white uppercase tracking-wide">
                    Q&amp;A
                  </span>
                  <span className="material-symbols-outlined text-[12px] text-slate-400">lock</span>
                </div>
              )}
              {submission?.submissionMethod === 'handwritten' && (
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-[9px] font-black px-2 py-1 rounded-lg bg-amber-500 text-white uppercase tracking-wide">
                    Notes
                  </span>
                  <span className="material-symbols-outlined text-[12px] text-amber-400">lock</span>
                </div>
              )}

              {/* TOGGLE — only for legacy submissions with no explicit submissionMethod */}
              {!submission?.submissionMethod && (
                <div className="flex items-center gap-2 mt-1">
                  <button
                    onClick={() => {
                      setUseNotesScore(false);
                      setIsDirty(true);
                    }}
                    className={`text-[9px] font-semibold uppercase tracking-wide px-2 py-1 rounded-lg transition-all ${
                      !useNotesScore
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    Q&amp;A
                  </button>
                  <span className="text-slate-300 text-xs">|</span>
                  <button
                    onClick={() => {
                      setUseNotesScore(true);
                      setIsDirty(true);
                    }}
                    className={`text-[9px] font-semibold uppercase tracking-wide px-2 py-1 rounded-lg transition-all ${
                      useNotesScore ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-blue-50'
                    }`}
                  >
                    Notes
                  </button>
                </div>
              )}
            </div>

            {/* Notes score input — only when Notes mode is active */}
            {useNotesScore && (
              <div className="flex items-center gap-2 ml-2 pl-3 border-l border-blue-200 shrink-0">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={assessment.maxScore}
                  className="w-16 border-2 border-blue-300 bg-white rounded-xl p-2 text-center font-black text-lg text-blue-700 outline-none focus:border-blue-500 transition-all"
                  value={notesScore}
                  onChange={(e) => {
                    setNotesScore(
                      Math.max(0, Math.min(parseFloat(e.target.value) || 0, assessment.maxScore)),
                    );
                    setIsDirty(true);
                  }}
                />
                <span className="text-[10px] font-black text-blue-400">
                  / {assessment.maxScore}
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-2 md:gap-4 items-center w-full lg:w-auto justify-between lg:justify-end landscape:py-0">
          <div
            className={`px-3 md:px-4 py-2 rounded-xl text-[10px] font-semibold uppercase tracking-wide border shrink-0 lg:flex-none text-center transition-colors ${
              effectiveScore > assessment.maxScore
                ? 'bg-red-50 border-red-300 text-red-700'
                : 'bg-slate-100 border-slate-200'
            }`}
          >
            Score:{' '}
            <span
              className={`text-lg ml-1 md:ml-2 font-black ${effectiveScore > assessment.maxScore ? 'text-red-600' : 'text-primary'}`}
            >
              {effectiveScore}
            </span>{' '}
            <span className="text-slate-400 font-black">/ {assessment.maxScore}</span>
            {effectiveScore > assessment.maxScore && (
              <span className="ml-2 text-[8px] text-red-600 font-black uppercase tracking-wider">
                ⚠ Exceeds Max
              </span>
            )}
            {useNotesScore && (
              <span className="ml-1 md:ml-2 text-[8px] text-blue-500 uppercase font-bold hidden sm:inline">
                (Notes)
              </span>
            )}
          </div>
          <div className="flex gap-2 flex-1 lg:flex-none">
            {isFinalized ? (
              <button
                onClick={async () => {
                  try {
                    await onReopenMarks(
                      assessment.id,
                      student.id,
                      submission
                        ? 'Grading reopened by faculty for re-evaluation.'
                        : 'Grading reopened for student without a submission record.',
                    );
                    toastSuccess('Grading unlocked. You can now re-evaluate this student.');
                  } catch (err: any) {
                    toastError(err?.message || 'Failed to reopen grading.');
                  }
                }}
                className="flex-1 lg:flex-none inline-flex items-center justify-center px-4 md:px-6 py-2 rounded-xl font-semibold text-[10px] md:text-xs uppercase tracking-wide shadow-lg transition-all border border-slate-900 bg-slate-900 text-white hover:bg-slate-800 hover:scale-105"
              >
                Reopen Grade
              </button>
            ) : (
              <button
                onClick={() => handleSave(true)}
                disabled={isSaving || (!!fetchError && !useNotesScore)}
                className={`flex-1 lg:flex-none inline-flex items-center justify-center px-4 md:px-6 py-2 rounded-xl font-black text-xs uppercase tracking-wide shadow-lg transition-all border ${
                  isSaving || (!!fetchError && !useNotesScore)
                    ? 'bg-slate-300 border-slate-300 text-white/90 cursor-not-allowed'
                    : 'bg-slate-900 border-slate-900 text-white hover:bg-slate-800 hover:scale-105'
                }`}
              >
                {isSaving ? 'Saving…' : 'Save'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Body Layout */}
      <div className="flex flex-1 relative min-h-0 w-full overflow-hidden">
        {/* Left Sidebar Roster (Desktop only) */}
        {!isMobile && !isTablet && (
          <div className="w-80 shrink-0 bg-white border-r-2 border-slate-100 flex flex-col h-full overflow-hidden relative z-[95]">
            <div className="p-6 border-b border-slate-50">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">
                Submission Roster
              </h3>
              <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold">
                {students.length} Students Enrolled
              </p>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1">
              {students.map((s, i) => {
                const sub = submissions[`${assessment.id}_${s.id}`];
                const hasSub = !!sub;
                const isGraded = !!marks[`${assessment.id}_${s.id}`]?.isFinalized;
                const isActive = currentIndex === i;
                const canReopenSubmission =
                  !!sub &&
                  ((sub.attempts ?? 0) >= 1 ||
                    sub.status === 'submitted' ||
                    sub.status === 'graded');
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      if (isDirty && !window.confirm('You have unsaved changes. Discard them?'))
                        return;
                      setCurrentIndex(i);
                    }}
                    className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all group ${isActive ? 'bg-primary/10 text-primary border border-primary/20 shadow-sm' : 'hover:bg-slate-50 border border-transparent text-slate-600'}`}
                  >
                    <div className="relative">
                      <div
                        className={`size-10 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-offset-2 transition-all ${isActive ? 'ring-primary' : 'ring-transparent'}`}
                      >
                        <img
                          src={`https://api.dicebear.com/7.x/initials/svg?seed=${s.name}`}
                          alt={s.name}
                          className="rounded-full"
                        />
                      </div>
                      {hasSub && (
                        <span className="absolute -bottom-1 -right-1 block h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-white"></span>
                      )}
                    </div>
                    <div className="flex flex-col items-start min-w-0 max-w-[150px]">
                      <span className="text-xs font-black truncate w-full flex-1 text-left">
                        {s.name}
                      </span>
                      <span
                        className={`text-[9px] font-bold uppercase tracking-wider ${isActive ? 'text-primary/60' : 'text-slate-400'}`}
                      >
                        {s.prfId}
                      </span>
                    </div>
                    {isGraded && (
                      <span className="material-symbols-outlined text-green-500 text-sm ml-auto">
                        verified
                      </span>
                    )}
                    {canReopenSubmission && (
                      <div className="ml-auto flex items-center gap-1.5">
                        {canReopenSubmission && (
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              if (
                                !window.confirm(
                                  `Reopen ${s.name}'s ${assessmentLabel} attempt?\n\nThis will permanently delete their current submission and move associated Drive files to the Trash. They will be able to re-submit from scratch.`,
                                )
                              )
                                return;
                              try {
                                await onReopenAttempt(
                                  assessment.id,
                                  s.id,
                                  'Offline reopen request approved by evaluator.',
                                );
                                toastSuccess('Submission reopened successfully.');
                              } catch (error: any) {
                                toastError(error?.message || 'Failed to reopen submission.');
                              }
                            }}
                            className="size-8 rounded-full border border-amber-300/60 bg-amber-100 text-amber-700 hover:bg-amber-200 flex items-center justify-center"
                            title="Reopen Submission"
                          >
                            <span className="material-symbols-outlined text-sm">restart_alt</span>
                          </button>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 text-[8px] font-semibold uppercase tracking-wide text-slate-400">
                <span className="size-2 rounded-full bg-green-500"></span> Submitted
              </div>
              <div className="flex items-center gap-2 text-[8px] font-semibold uppercase tracking-wide text-slate-400">
                <span className="size-2 rounded-full bg-slate-200"></span> Pending
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 bg-slate-50/50 overflow-y-auto relative z-[90] pb-32">
          <div
            ref={contentRef}
            className="w-[95%] max-w-[1500px] mx-auto my-10 bg-white p-[40px] md:p-[60px] mb-20 md:mb-10 shadow-xl shadow-slate-200/50 min-h-[1100px] text-black font-serif border border-slate-100 rounded-3xl relative"
          >
            <header className="text-center mb-8">
              {settings.headerImageUrl && (
                <img
                  src={settings.headerImageUrl}
                  alt="Header"
                  className="max-h-[85px] mx-auto mb-4"
                />
              )}
              <div className="border-b-2 border-black pb-5 mb-5">
                <h1 className="text-[22pt] font-bold uppercase m-0">
                  {settings.name || 'University Name'}
                </h1>
                <h2 className="text-[16pt] font-bold m-0 mt-2 text-slate-800">
                  {settings.school || 'School'}
                </h2>
                <h3 className="text-[14pt] font-bold uppercase m-0 mt-4">{assessmentLabel}</h3>
              </div>
            </header>

            <section className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-[11pt]">
              <div className="grid grid-cols-2 gap-x-8 gap-y-1">
                <div>
                  <strong>Student:</strong> {student.name}
                </div>
                <div>
                  <strong>Enrollment:</strong> {student.prfId}
                </div>
                <div>
                  <strong>Subject:</strong> {course.title}
                </div>
                <div>
                  <strong>Course Code:</strong> {course.code || '—'}
                </div>
                <div>
                  <strong>Date:</strong> {new Date().toLocaleDateString()}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {submission?.notesDriveFileId && (
                  <a
                    href={`https://drive.google.com/file/d/${submission.notesDriveFileId}/view`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-5 py-2.5 bg-blue-50 border-2 border-blue-200 text-blue-700 rounded-2xl text-[10px] font-semibold uppercase tracking-wide hover:bg-blue-100 transition-all shadow-sm"
                  >
                    <span className="material-symbols-outlined text-sm">description</span>
                    View Handwritten Notes
                  </a>
                )}

                <button
                  type="button"
                  onClick={handleTypedPdfAction}
                  disabled={
                    isGeneratingTypedPdf ||
                    !submission ||
                    submission?.submissionMethod === 'handwritten'
                  }
                  title={
                    submission?.submissionMethod === 'handwritten'
                      ? 'Not available for handwritten submissions'
                      : typedPdfDriveId || submission?.driveFileId
                        ? "Download student's typed answers PDF"
                        : 'Generate and download typed answers PDF from saved responses'
                  }
                  className={`flex items-center gap-2 px-5 py-2.5 border-2 rounded-2xl text-[10px] font-semibold uppercase tracking-wide transition-all shadow-sm ${
                    isGeneratingTypedPdf ||
                    !submission ||
                    submission?.submissionMethod === 'handwritten'
                      ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                      : typedPdfDriveId || submission?.driveFileId
                        ? 'bg-indigo-50 border-indigo-200 text-indigo-700 hover:bg-indigo-100'
                        : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-sm">
                    {isGeneratingTypedPdf ? 'hourglass_top' : 'download_for_offline'}
                  </span>
                  <span>
                    {isGeneratingTypedPdf
                      ? 'Preparing...'
                      : typedPdfDriveId || submission?.driveFileId
                        ? 'Download Typed Answers'
                        : 'Generate Typed PDF'}
                  </span>
                </button>
              </div>
            </section>

            <section className="space-y-6">
              {/* Marks overflow warning */}
              {effectiveScore > assessment.maxScore && (
                <div className="flex items-center gap-3 px-5 py-3 bg-red-50 border-2 border-red-300 rounded-2xl text-red-700">
                  <span className="material-symbols-outlined text-red-500 shrink-0">warning</span>
                  <p className="text-[11px] font-black uppercase tracking-wide">
                    Warning: The total graded score ({effectiveScore}) exceeds the maximum allowed
                    marks ({assessment.maxScore}) for this component. Please review the marks before
                    saving.
                  </p>
                </div>
              )}
              {/* Task Instructions */}
              {false && (
                <div className="mb-8 p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 break-inside-avoid">
                  {/* Task Instructions */}
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <h4 className="font-bold mb-2 text-blue-800 flex items-center gap-2">
                      <span className="material-symbols-outlined text-sm">info</span>
                      Task Instructions
                    </h4>
                    <p className="text-sm text-blue-700">
                      {assessment.type.toLowerCase().includes('field visit') &&
                        'Submit a detailed report of your field visit including observations, learnings, and key takeaways. Attach any supporting documents or photos.'}
                      {assessment.type.toLowerCase().includes('student driven') &&
                        'Document your student-driven activity with objectives, methodology, outcomes, and self-reflection. Include evidence of your work.'}
                      {assessment.type.toLowerCase().includes('literature') &&
                        'Provide a comprehensive review of the literature/book including summary, critical analysis, key arguments, and your perspective.'}
                      {assessment.type.toLowerCase().includes('book review') &&
                        'Submit your book review with summary, critical analysis, and personal insights. Reference key chapters and themes.'}
                    </p>
                  </div>
                  <h4 className="font-bold mb-4 uppercase text-xs tracking-wide text-slate-500">
                    Report Submission
                  </h4>
                  <div className="space-y-4">
                    <textarea
                      className="w-full p-4 border rounded-xl text-sm font-sans"
                      rows={6}
                      placeholder="Paste report content here..."
                      value={reportText || answers['reportText'] || ''}
                      onChange={(e) => {
                        setReportText(e.target.value);
                        setAnswers({ ...answers, reportText: e.target.value });
                        setIsDirty(true);
                      }}
                    />
                    <div className="flex items-center gap-4">
                      <span className="text-xs font-bold text-slate-400">OR</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        onChange={handleFileUpload}
                        className="text-sm"
                      />
                    </div>
                  </div>
                </div>
              )}

              {loadingContent ? (
                <div className="py-20 flex flex-col items-center gap-4 text-slate-400">
                  <span className="animate-spin material-symbols-outlined text-4xl">sync</span>
                  <p className="font-bold text-xs uppercase tracking-wide">
                    Fetching Content from Drive...
                  </p>
                </div>
              ) : fetchError ? (
                <div className="py-10 flex flex-col items-center gap-4">
                  <div className="flex flex-col items-center gap-2 text-red-400">
                    <span className="material-symbols-outlined text-4xl">error</span>
                    <p className="font-bold text-xs uppercase tracking-wide">{fetchError}</p>
                  </div>
                  {useNotesScore && submission?.notesDriveFileId && (
                    <p className="text-xs font-semibold text-amber-600 text-center mt-2 max-w-md">
                      You can still evaluate this handwritten submission using Notes scoring mode.
                      Use the &ldquo;View Handwritten Notes&rdquo; button above to review the
                      document, then enter the score in the Notes score field.
                    </p>
                  )}
                  {!useNotesScore && (
                    <p className="text-xs font-semibold text-red-500 text-center mt-2 max-w-md">
                      Cannot grade in Q&amp;A mode without fetched answers. If this is a handwritten
                      submission, switch to Notes scoring mode.
                    </p>
                  )}
                </div>
              ) : localQuestions.length === 0 ? (
                <div className="text-center py-10 italic border rounded-xl bg-slate-50">
                  <p className="mb-4 font-bold text-slate-500">Direct Grading Component</p>
                  <div className="flex items-center justify-center gap-4">
                    <strong>Score:</strong>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max={assessment.maxScore}
                      className="w-24 border-2 border-slate-300 p-2 text-center font-bold text-xl rounded-lg"
                      value={localMarks['total'] || ''}
                      onChange={(e) => {
                        const val = Math.max(
                          0,
                          Math.min(assessment.maxScore, parseFloat(e.target.value) || 0),
                        );
                        setLocalMarks({ ...localMarks, total: val });
                        setIsDirty(true);
                      }}
                    />
                    <span className="text-slate-400">/ {assessment.maxScore}</span>
                  </div>
                </div>
              ) : (
                localQuestions.map((q, i) => (
                  <div
                    key={q.id}
                    className="p-8 border-2 border-slate-100 rounded-2xl bg-white space-y-6 break-inside-avoid"
                  >
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex-1">
                        <span className="text-[9pt] font-black uppercase tracking-[0.2em] text-primary/40 mb-2 block">
                          Question {i + 1}
                        </span>
                        <div className="text-[12pt] font-bold text-slate-900 leading-relaxed">
                          {renderTextWithLinks(q.text)}
                        </div>
                        {q.imageUrl && (
                          <div className="mt-4 rounded-xl overflow-hidden border border-slate-100 bg-slate-50 max-w-lg">
                            <img
                              src={q.imageUrl}
                              alt={`Question ${i + 1}`}
                              className="w-full h-auto object-contain max-h-[400px]"
                              onError={(e) => {
                                (e.target as HTMLImageElement).parentElement!.style.display =
                                  'none';
                              }}
                            />
                          </div>
                        )}
                      </div>
                      <div className="text-[10pt] font-black text-slate-300 whitespace-nowrap">
                        {q.marks} PTS
                      </div>
                    </div>

                    {q.options ? (
                      <div className="grid grid-cols-2 gap-3 pl-4">
                        {q.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`p-4 rounded-xl border text-[11pt] flex items-center gap-3 ${answers[q.id] === opt ? 'bg-primary/5 border-primary/20 text-primary font-bold shadow-sm' : 'bg-slate-50 border-slate-100 text-slate-600'}`}
                          >
                            <span className="size-6 rounded-full bg-white border border-inherit flex items-center justify-center text-[10px] font-black">
                              {String.fromCharCode(65 + idx)}
                            </span>
                            {opt}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="mb-4 italic text-[11pt] pl-4 text-slate-800 whitespace-pre-wrap border-l-2 border-slate-200 ml-2">
                        {answers[q.id] || 'No response recorded.'}
                      </div>
                    )}

                    <div className="flex justify-end items-center gap-3">
                      <span className="text-[9pt] font-semibold uppercase tracking-wide text-slate-400">
                        Marks:
                      </span>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={q.marks}
                        disabled={assessment.type.toLowerCase().includes('quiz')}
                        className={`w-16 border rounded-lg p-1 text-center font-bold ${assessment.type.toLowerCase().includes('quiz') ? 'bg-slate-100 text-slate-500 cursor-not-allowed border-slate-200' : 'border-slate-300 text-slate-800'}`}
                        value={localMarks[q.id] || 0}
                        onChange={(e) => {
                          const val = Math.max(
                            0,
                            Math.min(q.marks, parseFloat(e.target.value) || 0),
                          );
                          setLocalMarks({ ...localMarks, [q.id]: val });
                          setIsDirty(true);
                        }}
                      />
                      <span className="text-slate-400 text-sm">/ {q.marks}</span>
                    </div>
                  </div>
                ))
              )}
            </section>

            <footer className="mt-16 pt-8 border-t-2 border-black flex justify-between items-end">
              <div className="text-right ml-auto">
                <div className="w-48 border-b border-black mb-1"></div>
                <p className="text-[10pt] font-bold uppercase">Examiner Signature</p>
                {isFinalized && (
                  <p className="text-[8pt] text-slate-500 mt-1">
                    Digitally Signed by {mark?.evaluatedBy} on{' '}
                    {mark?.evaluatedAt ? new Date(mark.evaluatedAt).toLocaleDateString() : 'N/A'}
                  </p>
                )}
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DocumentGrader;
