import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import {
  buildPdfDocumentHtml,
  renderPdfHtmlToBlob,
  pdfDocumentVariants,
} from '../../../shared/utils/pdfDocument';
import {
  Course,
  Student,
  Assessment,
  Mark,
  Submission,
  Question,
  UniversitySettings,
  Faculty,
} from '../../../shared/types/types';
import {
  syncFileWithRetry,
  syncJsonFileWithVerification,
  getFileContent,
  deleteFile,
} from '../../../shared/services/googleDriveService';
import { syncSubmission } from '../../../shared/utils/syncUtils';
import { useDeviceType } from '../../../shared/hooks/useDeviceType';
import {
  assessmentTypeMatches,
  getAssessmentTypeDisplayName,
} from '../../../shared/utils/assessmentType';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  uploadPolicies,
  validateAppsScriptPayloadSize,
  validateManyFiles,
} from '../../../shared/utils/fileValidator';
import { buildCanonicalDrivePath, resolveSemesterSession } from '../../../shared/utils/drivePaths';
import {
  generateAcademicSessionRange,
  getAcademicSessionStartYear,
  getConfiguredAcademicSession,
  normalizeAcademicSession,
} from '../../../shared/utils/academicSession';

interface StudentPortalProps {
  user: Student;
  courses: Course[];
  assessments: Assessment[];
  marks: Record<string, Mark>;
  submissions: Record<string, Submission>;
  questions: Record<string, Question[]>;
  faculty: Faculty[];
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onAttemptExam: (
    aId: string,
    sId: string,
    answers: Record<string, any>,
    driveFileId?: string,
    remainingTime?: number,
    attemptCount?: number,
    notesDriveFileId?: string,
    submissionMethod?: 'typed' | 'handwritten',
    answersJsonDriveId?: string,
  ) => Promise<void>;
  onChangePassword: (newPass: string) => void;
  settings: UniversitySettings;
}

const GUIDELINE_ITEMS = [
  { icon: 'priority_high', text: 'All questions are mandatory' },
  { icon: 'schedule', text: 'Timer starts on first keystroke' },
  { icon: 'content_paste_off', text: 'Clipboard pasting is disabled' },
  { icon: 'upload_file', text: 'Handwritten notes can be uploaded before submission' },
  { icon: 'lock', text: 'Typing and handwritten modes lock each other' },
  { icon: 'menu_book', text: 'Read the full question paper before writing' },
];

const StudentPortal: React.FC<StudentPortalProps> = ({
  user,
  courses,
  assessments,
  marks,
  submissions,
  questions,
  faculty,
  isDarkMode,
  onToggleTheme,
  onLogout,
  onAttemptExam,
  onChangePassword,
  settings,
}) => {
  const navigate = useNavigate();
  const location = useLocation();

  const [examState, setExamState] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = useState<'tracks' | 'settings'>('tracks');
  const [activeSubjectFilter, setActiveSubjectFilter] = useState<string>('');
  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';
  const [newPassword, setNewPassword] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Session & Semester Switch (mirrors Admin portal logic)
  // Default to the school's running global session, not the student's enrollment batch year.
  const [viewFilter, setViewFilter] = useState({
    type: (user.semester && parseInt(user.semester) % 2 !== 0 ? 'Odd' : 'Even') as
      | 'All'
      | 'Odd'
      | 'Even',
    session: getConfiguredAcademicSession(settings?.academicSession),
  });

  const [showInstructions, setShowInstructions] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const [pasteWarning, setPasteWarning] = useState(false);
  const [showTimerWarning, setShowTimerWarning] = useState(false);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [_isSubmitting, _setIsSubmitting] = useState(false);
  const [localQuestions, setLocalQuestions] = useState<Record<string, Question[]>>({});
  const [fetchingExamQuestions, setFetchingExamQuestions] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [isUploadingNotes, setIsUploadingNotes] = useState(false);
  const [uploadedNotesDriveId, setUploadedNotesDriveId] = useState<string | null>(null);
  const [uploadedNotesName, setUploadedNotesName] = useState<string | null>(null);
  const [, setUploadedNotesSize] = useState<string | null>(null);
  const [notesUploadError, setNotesUploadError] = useState<string | null>(null);
  const [attemptMethod, setAttemptMethod] = useState<'typed' | 'handwritten' | null>(null);
  const [viewingResultId, setViewingResultId] = useState<string | null>(null);
  const [instructionCountdown, setInstructionCountdown] = useState<number>(0);
  const [guidelinesPopupOpen, setGuidelinesPopupOpen] = useState(false);
  const examStateRef = useRef<string | null>(null);
  const answersRef = useRef<Record<string, any>>({});
  const timeLeftRef = useRef<number | null>(null);
  const uploadedNotesDriveIdRef = useRef<string | null>(null);
  const attemptMethodRef = useRef<'typed' | 'handwritten' | null>(null);
  const hasLocalStateChangesRef = useRef(false);
  const guidelinesShownSessionKey = `student-guidelines-shown-${user.id}`;
  const guidelinesDismissedSessionKey = `student-guidelines-dismissed-${user.id}`;
  const visibleAssessmentSnapshotKey = `student-visible-assessments-${user.id}`;
  const previousVisibleAssessmentsKey = `student-previous-visible-assessments-${user.id}`;

  useEffect(() => {
    attemptMethodRef.current = attemptMethod;
  }, [attemptMethod]);

  useEffect(() => {
    examStateRef.current = examState;
  }, [examState]);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    timeLeftRef.current = timeLeft;
  }, [timeLeft]);

  useEffect(() => {
    uploadedNotesDriveIdRef.current = uploadedNotesDriveId;
  }, [uploadedNotesDriveId]);

  useEffect(() => {
    hasLocalStateChangesRef.current = false;
  }, [examState]);

  useEffect(() => {
    if (examState) return;

    setAnswers({});
    setUploadedNotesDriveId(null);
    setUploadedNotesName(null);
    setAttemptMethod(null);
    setTimeLeft(null);
  }, [examState]);

  useEffect(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    if (segments[0] !== 'student') return;

    if (segments[1] === 'settings') {
      setActiveTab('settings');
      setShowInstructions(null);
      setExamState(null);
      return;
    }

    if (segments[1] === 'instructions' && segments[2]) {
      const targetAssessment = assessments.find((a) => a.id === segments[2]);
      if (!targetAssessment?.published) {
        navigate('/student');
        return;
      }
      setActiveTab('tracks');
      setShowInstructions(segments[2]);
      setExamState(null);
      return;
    }

    if (segments[1] === 'exam' && segments[2]) {
      const targetAssessment = assessments.find((a) => a.id === segments[2]);
      if (!targetAssessment?.published) {
        navigate('/student');
        return;
      }
      setActiveTab('tracks');
      setShowInstructions(null);
      setExamState(segments[2]);
      return;
    }

    setActiveTab('tracks');
    setShowInstructions(null);
    setExamState(null);
  }, [location.pathname, assessments, navigate]);

  const handleNotesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length === 0 || !settings?.googleAppsScriptUrl) return;

    // Prevent duplicate uploads for the same assessment/student
    if (isUploadingNotes) return;
    if (uploadedNotesDriveId) {
      setNotesUploadError(
        'A notes submission already exists for this assessment. Please delete it before uploading again.',
      );
      return;
    }

    const fileValidation = validateManyFiles(files, uploadPolicies.notes, 'Notes file');
    if (!fileValidation.ok) {
      setNotesUploadError(fileValidation.error || 'Invalid notes file.');
      return;
    }

    setNotesUploadError(null);
    setIsUploadingNotes(true);

    try {
      const assessment = assessments.find((a) => a.id === examState);
      const course = courses.find((c) => c.id === assessment?.courseId);

      // Robust Faculty Lookup
      let courseFaculty = faculty.find((f) => f.id === course?.facultyId);
      if (!courseFaculty && course?.facultyId) {
        // Fallback: try finding by name if ID lookup fails or is mismatched
        courseFaculty = faculty.find((f) => f.name === course.facultyId);
      }
      const facultyName = courseFaculty?.name || 'Unknown Faculty';

      if (import.meta.env.DEV) {
        console.log('[DriveSync] Student Notes Upload - Faculty Lookup:', {
          courseId: assessment?.courseId,
          facultyId: course?.facultyId,
          found: !!courseFaculty,
          facultyName,
        });
      }

      let finalFile: File | Blob;
      let finalFileName: string;

      // 1. Process Files
      const imageFiles = files.filter((f) => f.type.startsWith('image/'));

      if (imageFiles.length === 0 && files.length === 1) {
        // Single non-image file (PDF, doc, docx) - pass through to Drive as-is
        finalFile = files[0];
        const fileExt = (files[0].name.split('.').pop() || 'pdf').toLowerCase();
        finalFileName = `${user.name}_${user.prfId}_${assessment?.type || 'Assessment'}_${course?.code || ''}_Notes.${fileExt}`;
      } else if (imageFiles.length > 0) {
        // Convert images to PDF with Cover Page (HTML path — identical to question papers)
        const componentType = assessment?.scheme || assessment?.type || 'Assessment';
        const coverHtml = buildPdfDocumentHtml(settings, {
          componentTitle: componentType,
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

        // Add images as subsequent pages via jsPDF
        const contentDoc = new jsPDF();
        const pageWidth = contentDoc.internal.pageSize.getWidth();
        const pageHeight = contentDoc.internal.pageSize.getHeight();

        for (let i = 0; i < imageFiles.length; i++) {
          const imgFile = imageFiles[i];

          const imageData = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target?.result as string);
            reader.readAsDataURL(imgFile);
          });

          if (i > 0) contentDoc.addPage();
          const imgProps = contentDoc.getImageProperties(imageData);
          const ratio = Math.min(pageWidth / imgProps.width, pageHeight / imgProps.height);
          const width = imgProps.width * ratio;
          const height = imgProps.height * ratio;

          contentDoc.addImage(
            imageData,
            'JPEG',
            (pageWidth - width) / 2,
            (pageHeight - height) / 2,
            width,
            height,
          );
        }

        // Merge cover + image pages via pdf-lib
        const { PDFDocument } = await import('pdf-lib');
        const mergedDoc = await PDFDocument.create();

        const coverPdf = await PDFDocument.load(coverBuffer);
        const coverPages = await mergedDoc.copyPages(coverPdf, coverPdf.getPageIndices());
        coverPages.forEach((p) => mergedDoc.addPage(p));

        const contentPdf = await PDFDocument.load(contentDoc.output('arraybuffer'));
        const contentPages = await mergedDoc.copyPages(contentPdf, contentPdf.getPageIndices());
        contentPages.forEach((p) => mergedDoc.addPage(p));

        const mergedBytes = await mergedDoc.save();
        finalFile = new Blob([mergedBytes as any], { type: 'application/pdf' });
        finalFileName = `${user.name}_${user.prfId}_${assessment?.type || 'Assessment'}_${course?.code || ''}_Notes.pdf`;
      } else {
        throw new Error('Please upload a single PDF/doc file, or one or more image files.');
      }

      const payloadValidation = validateAppsScriptPayloadSize(finalFile.size);
      if (!payloadValidation.ok) {
        setNotesUploadError(payloadValidation.error || 'Final file is too large for upload.');
        setIsUploadingNotes(false);
        return;
      }

      const fileName = finalFileName.replace(/[^a-z0-9._-]/gi, '_');
      const category = 'Submissions';
      const path = buildCanonicalDrivePath(
        facultyName,
        course || null,
        category,
        assessment?.type || 'Handwritten',
        resolveSemesterSession(course, settings),
      );

      if (import.meta.env.DEV) {
        console.log('[DriveSync] 📂 Generated Canonical Path:', path);
        console.log('[DriveSync] 📄 File Name:', fileName);
      }

      const driveId = await syncFileWithRetry(
        finalFile,
        fileName,
        path,
        settings.googleAppsScriptUrl,
        undefined,
        {
          maxAttempts: 3,
          baseDelayMs: 1000,
        },
      );
      if (driveId) {
        // Cleanup previous upload from Drive if it exists to prevent orphaned "draft" files
        if (uploadedNotesDriveId) {
          deleteFile(uploadedNotesDriveId, settings.googleAppsScriptUrl).catch((err) =>
            console.error('Failed to cleanup previous notes upload:', err),
          );
        }
        hasLocalStateChangesRef.current = true;
        setUploadedNotesDriveId(driveId);
        setUploadedNotesName(files.length > 1 ? `${files.length} Files Merged` : files[0].name);
        setUploadedNotesSize((finalFile.size / (1024 * 1024)).toFixed(2) + ' MB');
        if (!attemptMethod) setAttemptMethod('handwritten');
      }
    } catch (error: any) {
      console.error('Notes Upload Error:', error);
      setNotesUploadError(error.message || 'Upload failed. Please try again.');
    } finally {
      setIsUploadingNotes(false);
    }
  };

  // Helper to check assessment type
  const isDirectMarkingComponent = useCallback((type: string) => {
    return assessmentTypeMatches(type, ['viva', 'attendance', 'internal viva voce']);
  }, []);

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

  const handleFinishExam = async () => {
    const currentExamState = examStateRef.current;
    const assessment = assessments.find((a) => a.id === currentExamState);
    if (!assessment) {
      alert('This assessment is no longer available. It may have been removed by the faculty.');
      navigate('/student');
      setExamState(null);
      return;
    }

    if (currentExamState) {
      _setIsSubmitting(true);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }

      // --- Generate and Sync Typed Answers PDF (Standardized with ExamInterface) ---
      let driveFileId: string | undefined = undefined;
      let answersJsonDriveId: string | undefined = undefined;
      const latestAnswers = answersRef.current;
      const currentAttemptMethod = attemptMethodRef.current;
      const subId = `${assessment.id}_${user.id}`;
      const existingSub = submissions[subId];
      const currentAttempts = existingSub?.attempts ?? 0;
      const nextAttempt = currentAttempts + 1;

      if (
        currentAttemptMethod === 'typed' &&
        settings?.googleAppsScriptUrl &&
        Object.keys(latestAnswers).length > 0
      ) {
        const course = courses.find((c) => c.id === assessment.courseId);
        // Robust Faculty Lookup
        let courseFaculty = faculty.find((f) => f.id === course?.facultyId);
        if (!courseFaculty && course?.facultyId) {
          courseFaculty = faculty.find((f) => f.name === course.facultyId);
        }
        const facultyName = courseFaculty?.name || 'Unknown Faculty';
        const assessmentQuestions = (questions[assessment.id] || []) as Question[];

        try {
          if (import.meta.env.DEV) {
            console.log('[DriveSync] Starting typed submission sync from StudentPortal...', {
              facultyName,
              courseCode: course?.code,
              answersCount: Object.keys(latestAnswers).length,
            });
          }

          if (course) {
            driveFileId = await syncSubmission(
              course,
              assessment,
              user,
              {
                ...(existingSub || {}),
                answers: latestAnswers,
                driveFileId: existingSub?.driveFileId,
              } as Submission,
              settings,
              settings.googleAppsScriptUrl,
              facultyName,
              assessmentQuestions,
            );
          }

          if (import.meta.env.DEV && driveFileId) {
            console.log('[DriveSync] 🚀 Typed PDF Sync Successful:', driveFileId);
          }
        } catch (error) {
          console.error('[DriveSync] Typed PDF Sync Failed (falling back to background):', error);
          // Don't block submission — background sync in AppContext will try again if possible
        }
      }

      if (
        currentAttemptMethod === 'typed' &&
        settings?.googleAppsScriptUrl &&
        Object.keys(latestAnswers).length > 0
      ) {
        const course = courses.find((c) => c.id === assessment.courseId);
        let courseFaculty = faculty.find((f) => f.id === course?.facultyId);
        if (!courseFaculty && course?.facultyId) {
          courseFaculty = faculty.find((f) => f.name === course.facultyId);
        }
        const facultyName = courseFaculty?.name || 'Unknown Faculty';

        if (course) {
          try {
            const jsonFileName =
              `${user.name}_${user.prfId}_${assessment.type}_${course.code}_answers.json`.replace(
                /[^a-z0-9._-]/gi,
                '_',
              );
            const jsonPath = buildCanonicalDrivePath(
              facultyName,
              course,
              'Submissions',
              assessment.type,
              resolveSemesterSession(course, settings),
            );

            answersJsonDriveId = await syncJsonFileWithVerification(
              latestAnswers,
              jsonFileName,
              jsonPath,
              settings.googleAppsScriptUrl,
              existingSub?.answersJsonDriveId,
            );

            if (import.meta.env.DEV && answersJsonDriveId) {
              console.log('[DriveSync] JSON Backup Sync Successful:', answersJsonDriveId);
            }
          } catch (error) {
            console.error(
              '[DriveSync] Typed JSON Backup Sync Failed (keeping Firestore answers):',
              error,
            );
          }
        }
      }

      const latestTimeLeft = timeLeftRef.current;
      const latestNotesDriveId = uploadedNotesDriveIdRef.current;

      try {
        await onAttemptExam(
          currentExamState,
          user.id,
          latestAnswers,
          driveFileId,
          latestTimeLeft !== null ? latestTimeLeft : undefined,
          nextAttempt,
          latestNotesDriveId || undefined,
          currentAttemptMethod || undefined,
          answersJsonDriveId,
        );

        _setIsSubmitting(false);
        navigate('/student');
        setAnswers({});
        hasLocalStateChangesRef.current = false;
        setTimeLeft(null);
        setUploadedNotesDriveId(null);
        setUploadedNotesName(null);
        setAttemptMethod(null);
        setUploadedNotesSize(null);
        setNotesUploadError(null);
        alert('Submission Recorded Successfully.');
      } catch (error) {
        console.error('[Submission] Failed to record submission:', error);
        _setIsSubmitting(false);
        alert('Unable to record submission. Please try again.');
      }
    }
  };

  const handleApplySettings = async () => {
    if (newPassword) {
      if (newPassword.length < 4) return alert('Password must be 4+ characters.');
      onChangePassword(newPassword);
      setNewPassword('');
    }
  };

  const startTimerCountdown = () => {
    if (timerRef.current) return;

    setIsTimerRunning(true);
    setShowTimerWarning(false);

    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          handleFinishExam();
          return 0;
        }
        if (prev === 61) {
          // 1 minute left (next tick is 60)
          setShowTimerWarning(true);
          setTimeout(() => setShowTimerWarning(false), 5000);
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleStartExam = (assessmentId: string) => {
    const assessment = assessments.find((a) => a.id === assessmentId);
    if (assessment) {
      navigate(`/student/exam/${assessmentId}`);
      // Ensure timeLimit is parsed as integer
      const limit = assessment.timeLimit ? parseInt(assessment.timeLimit.toString()) : 0;
      if (limit > 0) {
        setTimeLeft(limit * 60);
        setIsTimerRunning(false); // Don't start yet
      } else {
        setTimeLeft(null);
      }
    }
  };

  useEffect(() => {
    if (showInstructions) {
      setInstructionCountdown(10);
      const interval = setInterval(() => {
        setInstructionCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(interval);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(interval);
    }
  }, [showInstructions]);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (examState) {
        const activeAssessment = assessments.find((a) => a.id === examState);
        // Allow paste only for report-based components
        if (activeAssessment && isReportComponent(activeAssessment.type)) {
          return; // Allow paste
        }
        e.preventDefault();
        // Show warning toast
        setPasteWarning(true);
        setTimeout(() => setPasteWarning(false), 3000);
      }
    };

    document.addEventListener('paste', handlePaste);

    // Fetch questions if missing
    if (
      examState &&
      (!questions[examState] || questions[examState].length === 0) &&
      !localQuestions[examState]
    ) {
      const assessment = assessments.find((a) => a.id === examState);
      if (assessment?.driveFileId && settings?.googleAppsScriptUrl) {
        const fetchQs = async () => {
          setFetchingExamQuestions(true);
          try {
            const fetched = await getFileContent(
              assessment.driveFileId!,
              settings.googleAppsScriptUrl!,
            );
            if (fetched) {
              setLocalQuestions((prev) => ({ ...prev, [examState]: fetched }));
            }
          } catch {
            alert('Error loading question paper from Drive.');
          } finally {
            setFetchingExamQuestions(false);
          }
        };
        fetchQs();
      }
    }

    return () => {
      document.removeEventListener('paste', handlePaste);
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [examState, questions, settings, assessments, localQuestions]);

  const safeCourses = useMemo(() => (Array.isArray(courses) ? courses : []), [courses]);
  const safeAssessments = useMemo(
    () => (Array.isArray(assessments) ? assessments : []),
    [assessments],
  );

  // Calculate which semester the student would be in for the selected session.
  // As sessions advance, students get promoted: each year = 2 semesters forward.
  const targetSemester = (() => {
    if (viewFilter.session === 'All') return user.semester;
    const currentSem = parseInt(user.semester);
    const currentSessionYear = getAcademicSessionStartYear(settings?.academicSession);
    const selectedSessionYear = getAcademicSessionStartYear(viewFilter.session);
    if (isNaN(currentSem) || isNaN(currentSessionYear) || isNaN(selectedSessionYear))
      return user.semester;
    const yearDiff = selectedSessionYear - currentSessionYear;
    const currentParity = currentSem % 2 === 0 ? 'Even' : 'Odd';
    let target: number;
    if (viewFilter.type === currentParity) {
      target = currentSem + yearDiff * 2;
    } else if (viewFilter.type === 'Odd') {
      // Student is Even-parity, viewing Odd (which comes before Even in the same session)
      target = currentSem - 1 + yearDiff * 2;
    } else {
      // Student is Odd-parity, viewing Even (which comes after Odd in the same session)
      target = currentSem + 1 + yearDiff * 2;
    }
    return target > 0 ? target.toString() : '0';
  })();

  const studentCoursesBase = safeCourses.filter((c) => {
    if (c.programId !== user.programId) return false;
    // Match the projected semester for the selected session
    if (c.semester !== targetSemester) return false;
    if (user.specialization && c.specialization && c.specialization !== user.specialization)
      return false;
    // Session filter: only exclude when the course HAS a year that doesn't match the
    // selected global session. Courses without a year are visible in all sessions.
    if (
      viewFilter.session !== 'All' &&
      normalizeAcademicSession(c.year) &&
      normalizeAcademicSession(c.year) !== viewFilter.session
    ) {
      return false;
    }
    return true;
  });
  const assignedCourseIds = useMemo(
    () => new Set(studentCoursesBase.map((c) => c.id)),
    [studentCoursesBase],
  );
  const courseAssessmentOrder = safeAssessments.reduce<Record<string, number>>(
    (acc, assessment, index) => {
      if (!assignedCourseIds.has(assessment.courseId)) return acc;
      if (isDirectMarkingComponent(assessment.type)) return acc;
      acc[assessment.courseId] = index;
      return acc;
    },
    {},
  );
  const allStudentCourses = [...studentCoursesBase].sort((a, b) => {
    const assessmentOrderDiff =
      (courseAssessmentOrder[b.id] ?? -1) - (courseAssessmentOrder[a.id] ?? -1);
    if (assessmentOrderDiff !== 0) return assessmentOrderDiff;
    return a.title.localeCompare(b.title);
  });

  useEffect(() => {
    if (allStudentCourses.length === 0) {
      if (activeSubjectFilter !== '') setActiveSubjectFilter('');
      return;
    }

    const filterIsAssigned = allStudentCourses.some((c) => c.id === activeSubjectFilter);
    if (!filterIsAssigned) {
      setActiveSubjectFilter(allStudentCourses[0].id);
    }
  }, [allStudentCourses, activeSubjectFilter]);

  const pendingAssessmentsUnfiltered = safeAssessments.filter((a) => {
    if (!assignedCourseIds.has(a.courseId)) return false;
    if (!a.published) return false;
    // Session filter: legacy assessments without session pass through
    if (viewFilter.session !== 'All' && a.session && a.session !== viewFilter.session) return false;
    const course = safeCourses.find((c) => c.id === a.courseId);
    if (!course || isDirectMarkingComponent(a.type)) return false;
    const sub = submissions[`${a.id}_${user.id}`];
    const mark = marks[`${a.id}_${user.id}`];
    const isAttemptLocked = sub && sub.attempts >= 1;
    const isPastDeadline = a.deadline ? new Date(a.deadline) < new Date() : false;
    const isReopenedInProgress = !!sub && (sub.attempts ?? 0) === 0 && sub.status === 'in_progress';
    return !mark && !isAttemptLocked && (!isPastDeadline || !sub || isReopenedInProgress);
  });

  const completedAssessmentsUnfiltered = safeAssessments.filter((a) => {
    if (!assignedCourseIds.has(a.courseId)) return false;
    if (!a.published) return false;
    // Session filter: legacy assessments without session pass through
    if (viewFilter.session !== 'All' && a.session && a.session !== viewFilter.session) return false;
    const course = safeCourses.find((c) => c.id === a.courseId);
    if (!course || isDirectMarkingComponent(a.type)) return false;
    const sub = submissions[`${a.id}_${user.id}`];
    const mark = marks[`${a.id}_${user.id}`];
    const isAttemptLocked = sub && sub.attempts >= 1;
    return !!mark || !!(sub && isAttemptLocked);
  });

  const visiblePublishedAssessments = useMemo(
    () =>
      safeAssessments.filter((assessment) => {
        if (!assignedCourseIds.has(assessment.courseId)) return false;
        if (!assessment.published) return false;
        if (
          viewFilter.session !== 'All' &&
          assessment.session &&
          assessment.session !== viewFilter.session
        )
          return false;
        const course = safeCourses.find((item) => item.id === assessment.courseId);
        if (!course || isDirectMarkingComponent(assessment.type)) return false;
        return true;
      }),
    [assignedCourseIds, isDirectMarkingComponent, safeAssessments, safeCourses, viewFilter.session],
  );

  const newlyAddedComponents = useMemo(() => {
    const rawSnapshot = sessionStorage.getItem(visibleAssessmentSnapshotKey);
    if (!rawSnapshot) return [];

    let snapshotIds: string[] = [];
    try {
      const parsed = JSON.parse(rawSnapshot);
      snapshotIds = Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string')
        : [];
    } catch {
      snapshotIds = [];
    }

    const groups = new Map<
      string,
      {
        courseId: string;
        courseTitle: string;
        items: Array<{ id: string; title: string; type: string }>;
      }
    >();

    visiblePublishedAssessments.forEach((assessment) => {
      if (snapshotIds.includes(assessment.id)) return;
      const course = safeCourses.find((item) => item.id === assessment.courseId);
      const courseTitle = course?.title || 'Subject';
      if (!groups.has(courseTitle)) {
        groups.set(courseTitle, { courseId: assessment.courseId, courseTitle, items: [] });
      }
      groups.get(courseTitle)?.items.push({
        id: assessment.id,
        title: assessment.title,
        type: assessment.scheme || assessment.type,
      });
    });

    return Array.from(groups.values()).sort((a, b) => a.courseTitle.localeCompare(b.courseTitle));
  }, [safeCourses, visibleAssessmentSnapshotKey, visiblePublishedAssessments]);

  useEffect(() => {
    if (activeTab !== 'tracks' || showInstructions || viewingResultId || examState) return;

    const hasSnapshot = Boolean(sessionStorage.getItem(visibleAssessmentSnapshotKey));

    if (!hasSnapshot) {
      let previousVisibleIds: string[] = [];
      try {
        const parsed = JSON.parse(localStorage.getItem(previousVisibleAssessmentsKey) || '[]');
        previousVisibleIds = Array.isArray(parsed)
          ? parsed.filter((item): item is string => typeof item === 'string')
          : [];
      } catch {
        previousVisibleIds = [];
      }
      sessionStorage.setItem(visibleAssessmentSnapshotKey, JSON.stringify(previousVisibleIds));
    }

    const hasShownPopup = sessionStorage.getItem(guidelinesShownSessionKey) === '1';
    const isDismissed = sessionStorage.getItem(guidelinesDismissedSessionKey) === '1';
    if (!hasShownPopup && !isDismissed) {
      sessionStorage.setItem(guidelinesShownSessionKey, '1');
      setGuidelinesPopupOpen(true);
    }
  }, [
    activeTab,
    examState,
    guidelinesDismissedSessionKey,
    guidelinesShownSessionKey,
    previousVisibleAssessmentsKey,
    showInstructions,
    viewingResultId,
    visibleAssessmentSnapshotKey,
    visiblePublishedAssessments,
  ]);

  const closeGuidelinesPopup = () => {
    const currentVisibleIds = visiblePublishedAssessments.map((assessment) => assessment.id).sort();
    localStorage.setItem(previousVisibleAssessmentsKey, JSON.stringify(currentVisibleIds));
    sessionStorage.setItem(visibleAssessmentSnapshotKey, JSON.stringify(currentVisibleIds));
    sessionStorage.setItem(guidelinesDismissedSessionKey, '1');
    setGuidelinesPopupOpen(false);
  };

  if (viewingResultId) {
    const assessment = assessments.find((a) => a.id === viewingResultId);
    if (!assessment) {
      return (
        <div
          className={`min-h-screen p-8 flex flex-col items-center justify-center ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}
        >
          <div className="size-20 rounded-full bg-red-500/10 text-red-500 flex items-center justify-center mb-6">
            <span className="material-symbols-outlined text-4xl">error</span>
          </div>
          <h2 className="text-2xl font-black tracking-tight">Assessment Removed</h2>
          <p className="text-slate-500 mt-2 text-center max-w-md">
            The results report for this assessment is no longer available. It may have been
            de-published or removed by the faculty.
          </p>
          <button
            onClick={() => setViewingResultId(null)}
            className="mt-8 px-10 py-4 bg-primary text-slate-950 font-bold rounded-2xl shadow-xl shadow-primary/20 transition-all hover:-translate-y-1 active:scale-95 text-xs uppercase tracking-widest"
          >
            Go Back
          </button>
        </div>
      );
    }
    const course = courses.find((c) => c.id === assessment?.courseId);
    const sub = submissions[`${viewingResultId}_${user.id}`];
    const qList = localQuestions[viewingResultId] || questions[viewingResultId] || [];

    return (
      <div
        className={`fixed inset-0 z-[200] overflow-y-auto ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-800'}`}
      >
        <div
          className={`sticky top-0 z-50 px-6 py-4 flex flex-wrap justify-between items-center backdrop-blur-3xl border-b gap-4 ${isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white/80 border-slate-200'}`}
        >
          <div className="flex items-center gap-4">
            <button
              onClick={() => setViewingResultId(null)}
              className={`size-10 rounded-full flex items-center justify-center transition-colors ${isDarkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
            >
              <span className="material-symbols-outlined">arrow_back</span>
            </button>
            <div>
              <h2 className="font-black text-lg tracking-tight uppercase tracking-tight">
                {assessment?.title} Report
              </h2>
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                {course?.title} • SEM {user.semester}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-4 ml-auto">
            <div
              className={`px-5 py-2 rounded-2xl border flex flex-col items-center ${isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-100 text-emerald-600'}`}
            >
              <span className="text-[9px] font-semibold uppercase tracking-wide opacity-60">
                Evaluation Status
              </span>
              <span className="text-xl font-black">Completed</span>
            </div>
            <button
              onClick={() => setViewingResultId(null)}
              className="hidden md:block bg-slate-900 dark:bg-primary text-white dark:text-slate-950 px-8 py-3 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl transition-all hover:-translate-y-1"
            >
              Close Report
            </button>
          </div>
        </div>

        <div className="max-w-4xl mx-auto py-12 px-6 space-y-8 pb-24">
          {qList.length === 0 ? (
            <div className="py-20 flex flex-col items-center text-slate-400 text-center">
              <span className="material-symbols-outlined text-6xl mb-4 opacity-20">
                inventory_2
              </span>
              <p className="font-bold text-sm uppercase tracking-wide">
                Question paper details not cached.
              </p>
              <p className="text-xs mt-2 italic px-8">
                Full report requires recent assessment sync.
              </p>
            </div>
          ) : (
            qList.map((q, i) => {
              const response = sub?.answers?.[q.id];
              const isCorrect = q.type === 'mcq' ? response === q.correctAnswer : null;

              return (
                <div
                  key={q.id}
                  className={`p-8 md:p-10 rounded-[2.5rem] border shadow-sm transition-all hover:shadow-md ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
                >
                  <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-8">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <span
                          className={`size-7 rounded-lg flex items-center justify-center font-black text-xs ${isDarkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}
                        >
                          {i + 1}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                        >
                          Evaluation Task
                        </span>
                      </div>
                      <h4 className="text-xl font-black leading-snug">
                        {renderTextWithLinks(q.text)}
                      </h4>
                    </div>
                    <div
                      className={`px-6 py-3 rounded-2xl border-2 flex flex-col items-center min-w-[120px] ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-100 text-slate-600'}`}
                    >
                      <span className="text-[9px] font-semibold uppercase tracking-wide opacity-60">
                        Question Weight
                      </span>
                      <span className="text-lg font-black">{q.marks}</span>
                    </div>
                  </div>

                  {q.imageUrl && (
                    <div className="mb-8 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 max-w-2xl">
                      <img
                        src={q.imageUrl}
                        alt=""
                        className="w-full h-auto object-contain max-h-[500px]"
                      />
                    </div>
                  )}

                  <div className="space-y-6">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-sm text-slate-400">
                          history_edu
                        </span>
                        <h5 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          Your Recorded Response
                        </h5>
                      </div>
                      <div
                        className={`p-6 rounded-2xl border leading-relaxed text-sm ${isDarkMode ? 'bg-slate-950/50 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'} whitespace-pre-wrap font-medium`}
                      >
                        {response || (
                          <span className="italic opacity-50">
                            No response provided during attempt.
                          </span>
                        )}
                      </div>
                    </div>

                    {q.type === 'mcq' && q.correctAnswer && (
                      <div
                        className={`p-5 rounded-2xl border flex items-start gap-4 ${isCorrect ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600' : 'bg-red-500/10 border-red-500/20 text-red-600'}`}
                      >
                        <span
                          className={`material-symbols-outlined text-xl mt-0.5 ${isCorrect ? 'text-emerald-500' : 'text-red-500'}`}
                        >
                          {isCorrect ? 'check_circle' : 'cancel'}
                        </span>
                        <div>
                          <p className="text-[10px] font-semibold uppercase tracking-wide mb-1">
                            {isCorrect
                              ? 'Assessment Result: Correct'
                              : 'Assessment Result: Incorrect'}
                          </p>
                          <p className="text-xs font-bold leading-none">
                            {isCorrect
                              ? 'The response matches the expected answer.'
                              : `Correct expected option: ${q.correctAnswer}`}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  }

  if (showInstructions) {
    const assessment = assessments.find((a) => a.id === showInstructions);
    if (!assessment) {
      return (
        <div
          className={`fixed inset-0 z-[250] flex items-center justify-center p-4 ${isDarkMode ? 'bg-slate-950/90' : 'bg-slate-900/60'} backdrop-blur-xl shadow-2xl`}
        >
          <div
            className={`max-w-md w-full p-10 rounded-[2.5rem] border animate-in zoom-in-95 duration-300 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300 shadow-2xl'} flex flex-col items-center text-center`}
          >
            <div className="size-16 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mb-6">
              <span className="material-symbols-outlined text-3xl">warning</span>
            </div>
            <h2
              className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              Assessment Unavailable
            </h2>
            <p className="text-sm font-medium text-slate-500 mt-3 leading-relaxed">
              This assessment is no longer available or has been removed from the portal. Please
              contact your faculty if you believe this is an error.
            </p>
            <button
              onClick={() => {
                setShowInstructions(null);
                navigate('/student');
              }}
              className="mt-8 w-full py-4 bg-primary text-slate-950 font-bold rounded-2xl shadow-lg shadow-primary/20 transition-all hover:brightness-110 active:scale-95 uppercase text-[10px] tracking-widest"
            >
              Return to Dashboard
            </button>
          </div>
        </div>
      );
    }
    return (
      <div
        className={`fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto px-4 py-4 md:p-4 ${isDarkMode ? 'bg-slate-950/80' : 'bg-slate-900/60'} backdrop-blur-lg`}
      >
        <div
          className={`flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[2rem] border animate-in zoom-in duration-300 md:max-h-[calc(100dvh-3rem)] ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300 shadow-2xl'}`}
        >
          <div className={`flex-1 overflow-y-auto px-5 pb-5 pt-6 md:px-8 md:pb-8 md:pt-8`}>
            <h2
              className={`text-center text-xl font-black tracking-tight md:text-3xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              Exam Instructions
            </h2>
            <div
              className={`mt-5 rounded-2xl border p-4 md:mt-8 md:p-6 ${isDarkMode ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-100 border-slate-300'}`}
            >
              <h3
                className={`mb-4 text-sm font-bold md:text-base ${isDarkMode ? 'text-white' : 'text-slate-800'}`}
              >
                Assessment: {getAssessmentTypeDisplayName(assessment.title || assessment.type)}
              </h3>
              <ul
                className={`space-y-3 text-[13px] font-medium list-disc list-inside md:text-sm ${isDarkMode ? 'text-slate-300' : 'text-slate-700'}`}
              >
                <li>
                  You have{' '}
                  <span className="font-bold">{assessment.timeLimit || 'unlimited'} minutes</span>{' '}
                  to complete this assessment.
                </li>
                <li>
                  <span className="font-bold text-primary">All questions are mandatory.</span>
                </li>
                <li className="text-red-600 dark:text-red-400 font-bold uppercase tracking-wider">
                  No Exit Policy: Once you start, you cannot go back. You must Finalize & Submit to
                  leave the exam.
                </li>
                <li>Please read the question paper carefully before starting.</li>
                <li>
                  <span className="font-bold">
                    Timer will start depleting ONLY once you start typing your answers.
                  </span>
                </li>
                <li>
                  <span className="font-bold text-amber-500">
                    Submission methods (Manual Typing vs Handwritten Notes) are mutually exclusive.
                  </span>
                  <span className="ml-1 opacity-80">
                    Choosing one (by typing or uploading) will lock the other method.
                  </span>
                </li>
                <li>
                  Pasting content from your clipboard is <span className="font-bold">blocked</span>{' '}
                  during the exam.
                </li>
              </ul>
            </div>
          </div>
          <div
            className={`sticky bottom-0 flex flex-col gap-3 border-t px-5 py-4 md:flex-row md:gap-4 md:px-8 md:py-6 ${isDarkMode ? 'border-slate-800 bg-slate-900/95' : 'border-slate-200 bg-white/95'} backdrop-blur`}
          >
            <button
              onClick={() => navigate('/student')}
              className={`flex-1 rounded-xl py-3.5 text-sm font-bold transition-all md:py-4 ${isDarkMode ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-slate-200 hover:bg-slate-300 text-slate-900'}`}
            >
              Cancel
            </button>
            <button
              disabled={instructionCountdown > 0}
              onClick={() => handleStartExam(assessment.id)}
              className={`flex-1 rounded-xl py-3.5 text-sm font-bold transition-all md:py-4 ${instructionCountdown > 0 ? 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed text-slate-500' : 'bg-primary text-slate-900 hover:brightness-110'}`}
            >
              Accept & Start {instructionCountdown > 0 ? `(${instructionCountdown}s)` : ''}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (examState) {
    const activeAssessment = assessments.find((a) => a.id === examState);

    if (!activeAssessment) {
      return (
        <div
          className={`min-h-screen p-8 flex flex-col items-center justify-center ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}
        >
          <span className="material-symbols-outlined text-6xl text-red-500 mb-4">error</span>
          <h2 className="text-2xl font-bold">Assessment Not Found</h2>
          <p className="text-slate-500 mt-2">
            The assessment could not be found. It may have been removed.
          </p>
          <button
            onClick={() => navigate('/student')}
            className="mt-8 px-6 py-3 bg-primary text-slate-900 font-bold rounded-lg"
          >
            Go Back
          </button>
        </div>
      );
    }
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
        {timeLeft !== null && (
          <div className="fixed top-4 right-4 md:top-6 md:right-6 z-[950]">
            <div
              className={`text-base md:text-lg font-black px-4 py-2 rounded-xl md:rounded-2xl flex items-center shadow-2xl border backdrop-blur-md ${
                timeLeft <= 60
                  ? isDarkMode
                    ? 'bg-red-500/20 text-red-300 border-red-400/40'
                    : 'bg-red-100 text-red-700 border-red-300'
                  : isDarkMode
                    ? 'bg-primary/15 text-primary border-primary/30'
                    : 'bg-primary/20 text-primary border-primary/30'
              }`}
            >
              <span className="material-symbols-outlined mr-2">timer</span>
              {formatTime(timeLeft)}
            </div>
          </div>
        )}

        {/* Paste Warning Toast */}
        {pasteWarning && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[999] animate-in slide-in-from-top duration-300">
            <div className="flex items-center gap-3 px-6 py-4 bg-gradient-to-r from-red-500 to-rose-500 text-white rounded-2xl shadow-2xl shadow-red-500/30">
              <span className="material-symbols-outlined animate-pulse">block</span>
              <div>
                <p className="font-bold text-sm">Pasting is not allowed!</p>
                <p className="text-xs text-white/80">You cannot paste content during the exam.</p>
              </div>
            </div>
          </div>
        )}

        {/* Timer Warning Toast */}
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
            <div className="w-full md:w-1/4">
              <h1 className="text-2xl md:text-3xl font-black tracking-tight leading-tight">
                {getAssessmentTypeDisplayName(activeAssessment.title || activeAssessment.type)}
              </h1>
              <div className="flex items-center gap-3 mt-3">
                <span
                  className={`text-[10px] font-semibold uppercase text-primary bg-primary/10 px-3 py-1.5 rounded-full tracking-wide inline-block border ${isDarkMode ? 'border-primary/20' : 'border-primary/10'}`}
                >
                  Attempting CIE Unit
                </span>
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                  {activeQuestions.length} Questions
                </span>
              </div>
            </div>

            {/* Top Center Upload Button - Always visible, conditionally active */}
            <div className="w-full md:flex-1 flex md:justify-center order-3 md:order-2 mt-2 md:mt-0">
              {(['field', 'student', 'literature', 'book'].some((t) =>
                activeAssessment.type.toLowerCase().includes(t),
              ) ||
                !['viva', 'attendance', 'quiz'].some((t) =>
                  activeAssessment.type.toLowerCase().includes(t),
                )) && (
                <div className="flex flex-col md:items-center gap-1 group relative w-full md:w-auto">
                  {attemptMethod === 'typed' ? (
                    <div
                      title="File upload is disabled because you have started typing answers."
                      className={`flex items-center justify-center gap-3 border-2 transition-all shadow-lg shrink-0
                      ${isMobile ? 'w-full py-4 rounded-[1.5rem]' : 'px-8 py-3 rounded-2xl h-[52px]'}
                      ${isDarkMode ? 'border-amber-500/30 bg-amber-500/10 text-amber-500 cursor-not-allowed opacity-70 select-none' : 'border-amber-400 bg-amber-50 text-amber-600 cursor-not-allowed opacity-70 select-none'}`}
                    >
                      <span className="material-symbols-outlined text-lg">lock</span>
                      <span className="text-[11px] font-semibold uppercase tracking-wide leading-none">
                        Upload Locked
                      </span>
                    </div>
                  ) : (
                    <label
                      className={`flex items-center justify-center gap-3 border-2 transition-all shadow-lg 
                    ${isMobile ? 'w-full py-4 rounded-2xl' : 'px-6 py-2.5 rounded-2xl h-[52px]'} 
                    ${
                      attemptMethod === 'typed'
                        ? 'opacity-40 grayscale cursor-not-allowed border-dashed border-slate-300 bg-slate-100 dark:bg-slate-900/50'
                        : !activeAssessment.allowNotesUpload
                          ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 opacity-50 grayscale cursor-not-allowed text-slate-400'
                          : isUploadingNotes
                            ? 'border-amber-300 bg-amber-50 text-amber-700 animate-pulse cursor-wait'
                            : uploadedNotesDriveId
                              ? 'border-emerald-500 bg-emerald-500 text-white cursor-default'
                              : notesUploadError
                                ? 'border-red-400 bg-red-50 text-red-700 cursor-pointer'
                                : 'border-emerald-500 bg-emerald-500 text-white hover:scale-105 hover:shadow-emerald-500/20 cursor-pointer'
                    }`}
                    >
                      <span className="material-symbols-outlined text-lg">
                        {attemptMethod === 'typed'
                          ? 'lock'
                          : isUploadingNotes
                            ? 'hourglass_empty'
                            : uploadedNotesDriveId
                              ? 'verified'
                              : notesUploadError
                                ? 'error'
                                : 'add_photo_alternate'}
                      </span>
                      <div className="flex flex-col">
                        <span className="text-[11px] font-semibold uppercase tracking-wide leading-none">
                          {attemptMethod === 'typed'
                            ? 'Method Locked: Typing Started'
                            : isUploadingNotes
                              ? 'Uploading...'
                              : uploadedNotesDriveId
                                ? 'Handwritten Notes Attached'
                                : isMobile
                                  ? 'Upload Notes via Camera/Files'
                                  : 'Upload Handwritten Notes'}
                        </span>
                        {!isUploadingNotes &&
                          !uploadedNotesDriveId &&
                          !notesUploadError &&
                          !isMobile && (
                            <span className="text-[8px] font-bold opacity-80 uppercase mt-0.5">
                              {attemptMethod === 'typed'
                                ? 'Reopen attempt to switch'
                                : 'PDF or IMAGES • Multi-Select OK'}
                            </span>
                          )}
                        {uploadedNotesName && (
                          <span className="text-[9px] font-bold truncate max-w-[150px]">
                            {uploadedNotesName}
                          </span>
                        )}
                        {notesUploadError && (
                          <span className="text-[8px] font-bold text-red-500">
                            {notesUploadError}
                          </span>
                        )}
                      </div>
                      {activeAssessment.allowNotesUpload && (
                        <input
                          type="file"
                          multiple
                          id="handwritten-notes-upload"
                          name="handwritten-notes-upload"
                          accept=".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.bmp,.tiff,capture=camera"
                          className="hidden"
                          disabled={isUploadingNotes || attemptMethod === 'typed'}
                          onChange={handleNotesUpload}
                        />
                      )}
                    </label>
                  )}

                  {!activeAssessment.allowNotesUpload && (
                    <div className="absolute top-full mt-3 left-1/2 -translate-x-1/2 w-56 p-4 bg-slate-900 text-white text-[10px] font-bold rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none text-center shadow-2xl border border-white/10 z-[1000]">
                      The faculty has not enabled handwritten notes upload for this unit.
                      <div className="absolute bottom-full left-1/2 -translate-x-1/2 border-8 border-transparent border-b-slate-900"></div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="w-full md:w-1/4 flex justify-between md:justify-end order-2 md:order-3">
              {isMobile && (
                <div className="text-right flex flex-col justify-center">
                  <span
                    className={`text-[10px] font-semibold uppercase text-primary bg-primary/10 px-3 py-1.5 rounded-full tracking-wide inline-block border ${isDarkMode ? 'border-primary/20' : 'border-primary/10'}`}
                  >
                    Unit Check
                  </span>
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
              <p className="text-[10px] text-slate-500 mt-2">
                Fetching assessment data from University Drive
              </p>
            </div>
          ) : (
            <div className="space-y-12 md:space-y-16">
              {activeQuestions.length === 0 ? (
                <div className="py-20 text-center border-4 border-dashed rounded-[3rem] border-slate-200">
                  <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">
                    inventory_2
                  </span>
                  <p className="text-slate-400 font-bold uppercase tracking-wide">
                    No questions found for this assessment.
                  </p>
                </div>
              ) : (
                activeQuestions.map((q, idx) => (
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
                        {q.imageUrl && (
                          <div className="relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 max-w-2xl">
                            <img
                              src={q.imageUrl}
                              alt={`Question ${idx + 1}`}
                              className="w-full h-auto object-contain max-h-[500px]"
                              onError={(e) => {
                                (e.target as HTMLImageElement).parentElement!.style.display =
                                  'none';
                              }}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                    {q.type === 'mcq' && q.options ? (
                      <div className="space-y-3">
                        {q.options.map((opt, optIdx) => (
                          <label
                            key={optIdx}
                            className={`flex items-center gap-4 p-4 rounded-xl border-2 transition-all ${attemptMethod === 'handwritten' ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'} ${
                              answers[q.id] === opt
                                ? isDarkMode
                                  ? 'border-primary bg-primary/20'
                                  : 'border-primary bg-primary/10'
                                : isDarkMode
                                  ? 'border-slate-800 bg-slate-900 hover:bg-slate-800'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                          >
                            <div
                              className={`size-6 rounded-full border-2 flex items-center justify-center ${answers[q.id] === opt ? 'border-primary' : 'border-slate-400'}`}
                            >
                              {answers[q.id] === opt && (
                                <div className="size-3 rounded-full bg-primary"></div>
                              )}
                            </div>
                            <input
                              type="radio"
                              disabled={attemptMethod === 'handwritten'}
                              name={`question_${q.id}`}
                              value={opt}
                              checked={answers[q.id] === opt}
                              onChange={() => {
                                if (!isTimerRunning && timeLeft !== null && timeLeft > 0) {
                                  startTimerCountdown();
                                }
                                hasLocalStateChangesRef.current = true;
                                if (!attemptMethod) setAttemptMethod('typed');
                                setAnswers({ ...answers, [q.id]: opt });
                              }}
                              className="hidden"
                            />
                            <span
                              className={`font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}
                            >
                              {opt}
                            </span>
                          </label>
                        ))}
                      </div>
                    ) : (
                      <textarea
                        id={`answer_${q.id}`}
                        name={`answer_${q.id}`}
                        className={`w-full p-5 md:p-10 rounded-[1.5rem] md:rounded-[2rem] border-2 outline-none font-bold text-sm md:text-lg transition-all ${attemptMethod === 'handwritten' ? 'cursor-not-allowed opacity-50' : ''} ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-200 focus:border-primary' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-primary'}`}
                        rows={isMobile || isTablet ? 4 : 6}
                        placeholder={
                          attemptMethod === 'handwritten'
                            ? 'Method Locked: Handwritten Notes Uploaded'
                            : 'Draft your academic response here...'
                        }
                        value={answers[q.id] || ''}
                        disabled={attemptMethod === 'handwritten'}
                        onChange={(e) => {
                          if (!isTimerRunning && timeLeft !== null && timeLeft > 0) {
                            startTimerCountdown();
                          }
                          hasLocalStateChangesRef.current = true;
                          if (!attemptMethod) setAttemptMethod('typed');
                          setAnswers({ ...answers, [q.id]: e.target.value });
                        }}
                      />
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          <div
            className={`mt-12 md:mt-20 pt-8 pb-4 border-t flex justify-center sticky bottom-4 z-20 ${isDarkMode ? 'border-slate-800 bg-slate-950/90 md:bg-transparent backdrop-blur-3xl md:backdrop-filter-none' : 'border-slate-200 bg-slate-100/90 md:bg-transparent backdrop-blur-3xl md:backdrop-filter-none'}`}
          >
            <button
              onClick={() => setShowSubmitConfirm(true)}
              disabled={isUploadingNotes}
              className={`font-semibold px-12 py-5 md:px-24 md:py-6 rounded-[1.5rem] md:rounded-[2rem] shadow-2xl transition-all text-xs md:text-sm uppercase tracking-wide w-full md:w-auto flex items-center justify-center gap-2
                ${isUploadingNotes ? 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-50' : 'bg-primary text-slate-950 shadow-primary/20 hover:scale-[1.03]'}`}
            >
              {isUploadingNotes ? (
                <>
                  <span className="animate-spin material-symbols-outlined text-sm">sync</span>
                  Upload in Progress...
                </>
              ) : (
                'Finalize & Submit'
              )}
            </button>
          </div>
        </div>

        {/* Custom Confirmation Dialog */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-[300] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
            <div
              className={`w-full max-w-md p-8 rounded-[2rem] shadow-2xl animate-in zoom-in-95 duration-200 ${isDarkMode ? 'bg-slate-900 border border-slate-800' : 'bg-white'}`}
            >
              <div className="flex flex-col items-center text-center gap-4">
                <div className="size-16 rounded-full bg-amber-500/10 text-amber-500 flex items-center justify-center mb-2">
                  <span className="material-symbols-outlined text-3xl">warning</span>
                </div>
                <h3
                  className={`text-xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                >
                  Finalize Submission?
                </h3>
                <p
                  className={`text-sm font-medium leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  Warning: After submitting, you{' '}
                  <span className="text-amber-500 font-bold">cannot re-attempt</span> this
                  assessment without explicit faculty permission.
                </p>

                <div className="flex gap-3 w-full mt-6">
                  <button
                    onClick={() => setShowSubmitConfirm(false)}
                    className={`flex-1 py-4 rounded-xl font-semibold text-[10px] uppercase tracking-wide transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => {
                      if (isUploadingNotes) return;
                      setShowSubmitConfirm(false);
                      handleFinishExam();
                    }}
                    disabled={isUploadingNotes}
                    className={`flex-1 py-4 rounded-xl font-semibold text-[10px] uppercase tracking-wide transition-all flex items-center justify-center gap-2
                      ${isUploadingNotes ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-primary text-slate-900 hover:brightness-110 shadow-lg shadow-primary/20'}`}
                  >
                    {isUploadingNotes ? 'Waiting for Upload...' : 'Confirm Submit'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-800'}`}
    >
      <header
        className={`flex items-center justify-between border-b backdrop-blur-3xl px-5 md:px-12 py-5 sticky top-0 z-50 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}
      >
        <div className="flex items-center gap-3">
          <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg text-slate-950 font-bold text-sm shrink-0">
            CA
          </div>
          <div>
            <h2 className="text-lg md:text-xl font-black tracking-tighter">Student Portal</h2>
            <div className="flex items-center gap-1.5 text-[10px] md:text-xs font-bold uppercase tracking-widest text-slate-500">
              <span className="shrink-0">Hi, {user.name.split(' ')[0]}</span>
              <span className="opacity-40">•</span>
              <span className="text-primary font-black">{user.prfId}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 md:gap-6">
          {/* Desktop/Tablet Semester Filter */}
          <div className="hidden md:block">
            <select
              className={`px-3 py-1.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
              value={`${viewFilter.type}|${viewFilter.session}`}
              onChange={(e) => {
                const [type, session] = e.target.value.split('|');
                setViewFilter({ type, session });
              }}
            >
              {generateAcademicSessionRange(settings?.academicSession).map((sess) => (
                <React.Fragment key={sess}>
                  <option value={`Odd|${sess}`}>Odd Sem ({sess})</option>
                  <option value={`Even|${sess}`}>Even Sem ({sess})</option>
                </React.Fragment>
              ))}
              <option value="All|All">Full History</option>
            </select>
          </div>

          <div
            className={`hidden lg:flex p-1 rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200/50'}`}
          >
            <button
              onClick={() => navigate('/student')}
              className={`px-4 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wide transition-all ${activeTab === 'tracks' ? (isDarkMode ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}
            >
              Academic Tracks
            </button>
            <button
              onClick={() => navigate('/student/settings')}
              className={`px-4 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wide transition-all ${activeTab === 'settings' ? (isDarkMode ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}
            >
              Profile & Security
            </button>
          </div>

          {/* Desktop Logout */}
          <button
            onClick={onLogout}
            className="hidden lg:flex items-center justify-center bg-red-500 text-white hover:bg-red-600 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wide transition-colors shadow-sm"
          >
            Sign Out
          </button>

          {/* Mobile Right Actions */}
          <div className="flex lg:hidden items-center gap-2">
            <button
              onClick={() => navigate('/student')}
              className={`size-9 rounded-xl flex items-center justify-center transition-all ${activeTab === 'tracks' ? 'bg-primary text-slate-900 shadow-lg' : isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}
            >
              <span className="material-symbols-outlined text-xl font-bold">grid_view</span>
            </button>
            <button
              onClick={() => navigate('/student/settings')}
              className={`size-9 rounded-xl flex items-center justify-center transition-all ${activeTab === 'settings' ? 'bg-primary text-slate-900 shadow-lg' : isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-600'}`}
            >
              <span className="material-symbols-outlined text-xl">manage_accounts</span>
            </button>
            <button
              onClick={onToggleTheme}
              aria-label={isDarkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className={`size-9 rounded-xl flex items-center justify-center transition-all ${
                isDarkMode ? 'bg-slate-800 text-amber-300' : 'bg-slate-100 text-slate-700'
              }`}
            >
              <span className="material-symbols-outlined text-xl">
                {isDarkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              onClick={onLogout}
              className={`size-9 rounded-xl flex items-center justify-center bg-red-500/10 text-red-500 transition-all border ${isDarkMode ? 'border-red-500/20' : 'border-red-100'}`}
            >
              <span className="material-symbols-outlined text-xl">logout</span>
            </button>
          </div>

          {!(isMobile || isTablet) && (
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl hover:bg-slate-200 transition-all flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-3xl">
                {isMobileMenuOpen ? 'close' : 'menu'}
              </span>
            </button>
          )}
        </div>
      </header>

      {/* Mobile Sub-Header Filter */}
      <div
        className={`md:hidden px-5 py-3 border-b sticky top-[81px] z-40 backdrop-blur-3xl ${isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white/80 border-slate-200'}`}
      >
        <select
          className={`w-full px-4 py-2.5 rounded-2xl text-[11px] font-black uppercase tracking-wider outline-none border transition-all ${isDarkMode ? 'bg-slate-800 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
          value={`${viewFilter.type}|${viewFilter.session}`}
          onChange={(e) => {
            const [type, session] = e.target.value.split('|');
            setViewFilter({ type, session });
          }}
        >
          {generateAcademicSessionRange(settings?.academicSession).map((sess) => (
            <React.Fragment key={sess}>
              <option value={`Odd|${sess}`}>Odd Sem ({sess})</option>
              <option value={`Even|${sess}`}>Even Sem ({sess})</option>
            </React.Fragment>
          ))}
          <option value="All|All">Full History</option>
        </select>
      </div>

      {isMobileMenuOpen && !(isMobile || isTablet) && (
        <div
          className={`lg:hidden fixed inset-0 z-[100] p-6 pt-24 ${isDarkMode ? 'bg-slate-950' : 'bg-white'} animate-in fade-in zoom-in duration-300`}
        >
          <div className="flex flex-col gap-3">
            <button
              onClick={() => {
                navigate('/student');
                setIsMobileMenuOpen(false);
              }}
              className={`p-5 rounded-2xl text-left font-semibold uppercase tracking-wide text-[11px] flex items-center gap-4 transition-all ${activeTab === 'tracks' ? 'bg-primary text-slate-900 shadow-xl' : isDarkMode ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
            >
              <span className="material-symbols-outlined">analytics</span> Academic Tracks
            </button>
            <button
              onClick={() => {
                navigate('/student/settings');
                setIsMobileMenuOpen(false);
              }}
              className={`p-5 rounded-2xl text-left font-semibold uppercase tracking-wide text-[11px] flex items-center gap-4 transition-all ${activeTab === 'settings' ? 'bg-primary text-slate-900 shadow-xl' : isDarkMode ? 'bg-slate-900 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
            >
              <span className="material-symbols-outlined">manage_accounts</span> Profile & Security
            </button>
            <div
              className={`h-px my-4 w-full ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`}
            ></div>
            <button
              onClick={onLogout}
              className="p-5 rounded-2xl bg-red-500 text-white text-left font-bold uppercase tracking-wide text-[11px] flex items-center gap-4 transition-all shadow-sm"
            >
              <span className="material-symbols-outlined">logout</span> Sign Out
            </button>
          </div>
        </div>
      )}

      {activeTab === 'tracks' && !showInstructions && !examState && guidelinesPopupOpen && (
        <div
          className="fixed inset-0 z-[2147483647] flex items-center justify-center bg-slate-950/50 px-4 py-6 backdrop-blur-sm"
          style={{ zIndex: 2147483647 }}
        >
          <div
            className={`flex flex-col overflow-hidden rounded-[1.4rem] border shadow-2xl ${
              isMobile || isTablet
                ? 'h-[60dvh] w-full max-w-[22rem]'
                : 'h-auto max-h-[72dvh] w-[min(88vw,56rem)]'
            } rounded-[2.25rem] border text-slate-900`}
            style={{
              backgroundColor: 'rgba(250, 241, 239, 1)',
              opacity: 1,
              boxShadow: '0 24px 80px rgba(0,0,0,0.55)',
              borderColor: 'rgba(229, 186, 181, 0.95)',
            }}
          >
            <div
              className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b px-4 py-3 md:px-6 md:py-4"
              style={{
                backgroundColor: 'rgba(250, 241, 239, 1)',
                borderColor: 'rgba(229, 186, 181, 0.95)',
              }}
            >
              <div className="min-w-0">
                <p className="text-[8px] font-black uppercase tracking-[0.28em] text-red-600">
                  Student Notice
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <span className="material-symbols-outlined shrink-0 text-[15px] text-amber-600 md:text-[18px]">
                    warning
                  </span>
                  <h3 className="text-sm font-black leading-tight tracking-tight md:text-xl">
                    Mandatory Exam Guidelines
                  </h3>
                </div>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500 md:text-xs">
                  Review this once before starting any component in this login session.
                </p>
              </div>
              <button
                type="button"
                onClick={closeGuidelinesPopup}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-slate-700 transition-colors hover:bg-white/50"
                style={{ borderColor: 'rgba(209, 122, 111, 0.55)' }}
                aria-label="Close guidelines"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <div
              className="flex-1 overflow-y-auto px-4 py-3 md:px-6 md:py-5"
              style={{ backgroundColor: 'rgba(250, 241, 239, 1)' }}
            >
              <ul className="space-y-2 text-[11px] leading-relaxed text-slate-700 md:text-xs">
                {GUIDELINE_ITEMS.map((item) => (
                  <li key={item.text} className="flex items-start gap-2">
                    <span className="material-symbols-outlined mt-0.5 text-[14px] text-red-500">
                      {item.icon}
                    </span>
                    <span className="font-semibold">{item.text}</span>
                  </li>
                ))}
              </ul>

              <div
                className="mt-4 rounded-[1.5rem] border px-3 py-3 md:px-4 md:py-4"
                style={{
                  backgroundColor: 'rgba(255, 248, 247, 1)',
                  borderColor: 'rgba(229, 186, 181, 0.95)',
                }}
              >
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[15px] text-emerald-600">
                    notifications_active
                  </span>
                  <h4 className="text-[10px] font-black uppercase tracking-wide md:text-[11px]">
                    Components Added Since Login
                  </h4>
                </div>
                {newlyAddedComponents.length === 0 ? (
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-600 md:text-xs">
                    No new subject components have been added since this login session started.
                  </p>
                ) : (
                  <div
                    className={`mt-3 space-y-3 overflow-y-auto pr-1 ${isMobile || isTablet ? 'max-h-[18dvh]' : 'max-h-[24dvh]'}`}
                  >
                    {newlyAddedComponents.map((group) => (
                      <div key={group.courseId}>
                        <p className="text-[11px] font-black md:text-xs">{group.courseTitle}</p>
                        <ul className="mt-1 space-y-1 text-[10px] leading-relaxed text-slate-700 md:text-[11px]">
                          {group.items.map((item) => (
                            <li key={item.id}>
                              {getAssessmentTypeDisplayName(item.title || item.type)} (
                              {getAssessmentTypeDisplayName(item.type)})
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="w-full px-5 md:px-12 py-8 md:py-12 space-y-10 md:space-y-12">
        <div className="space-y-5">
          <div className="w-full relative">
            <div className="flex gap-3 overflow-x-auto pt-2 pb-4 px-1 custom-scrollbar items-center">
              {allStudentCourses.map((course: any) => {
                const hasPending = pendingAssessmentsUnfiltered.some(
                  (a: any) => a.courseId === course.id,
                );
                return (
                  <button
                    key={course.id}
                    onClick={() => setActiveSubjectFilter(course.id)}
                    className={`relative shrink-0 px-6 py-3 rounded-full font-bold text-xs transition-all flex items-center gap-2 ${activeSubjectFilter === course.id ? 'bg-primary text-slate-900 shadow-md' : isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-slate-700' : 'bg-white text-slate-500 hover:bg-slate-200 border border-slate-200'}`}
                  >
                    {hasPending && (
                      <span className="absolute top-0 right-0 -mt-1 -mr-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                      </span>
                    )}
                    {course.title}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {activeTab === 'tracks' ? (
          (() => {
            const selectedCourseId = activeSubjectFilter || allStudentCourses[0]?.id || '';
            const pendingAssessments = selectedCourseId
              ? pendingAssessmentsUnfiltered.filter((a) => a.courseId === selectedCourseId)
              : [];
            const completedAssessments = selectedCourseId
              ? completedAssessmentsUnfiltered.filter((a) => a.courseId === selectedCourseId)
              : [];

            if (allStudentCourses.length === 0) {
              return (
                <div
                  className={`p-8 md:p-12 rounded-[2rem] border text-center ${isDarkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-600'}`}
                >
                  <span className="material-symbols-outlined text-5xl opacity-50">menu_book</span>
                  <h3 className="mt-4 text-lg font-black">No Assigned Subjects</h3>
                  <p className="mt-2 text-sm">
                    No courses are currently assigned to your program, semester, specialization, and
                    session.
                  </p>
                </div>
              );
            }

            return (
              <div className="space-y-8">
                {/* Side by side cards for Pending and Completed exams */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Pending Exams Card */}
                  <div
                    className={`p-6 md:p-8 rounded-[2rem] border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}
                  >
                    <div className="flex items-center gap-3 mb-6">
                      <div
                        className={`size-10 rounded-xl flex items-center justify-center ${isDarkMode ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-100 text-amber-600'}`}
                      >
                        <span className="material-symbols-outlined">pending_actions</span>
                      </div>
                      <div>
                        <h3
                          className={`text-lg font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          Pending Exams
                        </h3>
                        <p
                          className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                        >
                          Awaiting Submission
                        </p>
                      </div>
                    </div>

                    {isMobile || isTablet ? (
                      <div className="flex flex-col gap-4">
                        {pendingAssessments.length === 0 ? (
                          <div
                            className={`py-8 text-center rounded-[1.5rem] border ${isDarkMode ? 'border-slate-800 text-slate-600 bg-slate-900/50' : 'border-slate-100 text-slate-400 bg-slate-50'}`}
                          >
                            <span className="material-symbols-outlined text-3xl mb-2 block opacity-50">
                              check_circle
                            </span>
                            <p className="text-xs font-bold">No pending exams</p>
                          </div>
                        ) : (
                          pendingAssessments.map((ass) => {
                            const course = courses.find((c) => c.id === ass.courseId);
                            const sub = submissions[`${ass.id}_${user.id}`];
                            const isReopened =
                              !!sub && (sub.attempts ?? 0) === 0 && sub.status === 'in_progress';
                            const isPastDeadline = ass.deadline
                              ? new Date(ass.deadline) < new Date()
                              : false;
                            const missedDeadline = isPastDeadline && !sub;

                            return (
                              <div
                                key={ass.id}
                                className={`p-4 rounded-[1.5rem] border flex flex-col gap-4 ${isDarkMode ? 'bg-slate-800/50 border-slate-700/50' : 'bg-slate-50 border-slate-100'}`}
                              >
                                <div className="flex justify-between items-start gap-3">
                                  <div>
                                    <h4
                                      className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                    >
                                      {getAssessmentTypeDisplayName(ass.title || ass.type)}
                                    </h4>
                                    <p
                                      className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                    >
                                      {getAssessmentTypeDisplayName(ass.type)} • {course?.code}
                                    </p>
                                    {isReopened && (
                                      <span
                                        className={`mt-2 inline-flex items-center gap-1 text-[9px] font-black uppercase tracking-wide px-2 py-1 rounded-md border ${isDarkMode ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40' : 'bg-emerald-100 text-emerald-700 border-emerald-300'}`}
                                      >
                                        <span className="material-symbols-outlined text-[12px]">
                                          replay
                                        </span>
                                        Reopened
                                      </span>
                                    )}
                                  </div>
                                  <span
                                    className={`text-[10px] font-bold px-2 py-1 rounded-md ${isPastDeadline ? (isDarkMode ? 'bg-red-500/20 text-red-400' : 'bg-red-100 text-red-600') : isDarkMode ? 'bg-amber-500/20 text-amber-400' : 'bg-amber-100 text-amber-600'}`}
                                  >
                                    {ass.deadline
                                      ? new Date(ass.deadline).toLocaleDateString()
                                      : 'No Deadline'}
                                  </span>
                                </div>
                                <button
                                  onClick={() => {
                                    if (!missedDeadline) {
                                      if (sub && sub.attempts >= 1) return;
                                      navigate(`/student/instructions/${ass.id}`);
                                    }
                                  }}
                                  disabled={missedDeadline}
                                  className={`w-full py-3 rounded-xl font-semibold text-[10px] uppercase tracking-wide transition-all ${missedDeadline ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-primary text-slate-950 shadow-sm hover:brightness-110'}`}
                                >
                                  {missedDeadline ? 'Missed Deadline' : 'Start Exam'}
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr
                              className={`text-[9px] font-semibold uppercase tracking-wide border-b ${isDarkMode ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'}`}
                            >
                              <th className="pb-3 pr-4">Sr.</th>
                              <th className="pb-3 pr-4">Assessment</th>
                              <th className="pb-3 pr-4">Course</th>
                              <th className="pb-3 pr-4">Deadline</th>
                              <th className="pb-3 text-right">Action</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}
                          >
                            {pendingAssessments.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={5}
                                  className={`py-8 text-center ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                                >
                                  <span className="material-symbols-outlined text-3xl mb-2 block opacity-50">
                                    check_circle
                                  </span>
                                  <p className="text-xs font-bold">No pending exams</p>
                                </td>
                              </tr>
                            ) : (
                              pendingAssessments.map((ass, idx) => {
                                const course = courses.find((c) => c.id === ass.courseId);
                                const sub = submissions[`${ass.id}_${user.id}`];
                                const isReopened =
                                  !!sub &&
                                  (sub.attempts ?? 0) === 0 &&
                                  sub.status === 'in_progress';
                                const isPastDeadline = ass.deadline
                                  ? new Date(ass.deadline) < new Date()
                                  : false;
                                const missedDeadline = isPastDeadline && !sub;

                                return (
                                  <tr
                                    key={ass.id}
                                    className={`${isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}
                                  >
                                    <td
                                      className={`py-4 pr-4 font-bold ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                    >
                                      {idx + 1}
                                    </td>
                                    <td className="py-4 pr-4">
                                      <p
                                        className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                      >
                                        {ass.title}
                                      </p>
                                      <p
                                        className={`text-[9px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                      >
                                        {ass.type}
                                      </p>
                                      {isReopened && (
                                        <span
                                          className={`mt-1 inline-flex items-center gap-1 text-[8px] font-black uppercase tracking-wide px-2 py-1 rounded-md border ${isDarkMode ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40' : 'bg-emerald-100 text-emerald-700 border-emerald-300'}`}
                                        >
                                          <span className="material-symbols-outlined text-[10px]">
                                            replay
                                          </span>
                                          Reopened
                                        </span>
                                      )}
                                    </td>
                                    <td
                                      className={`py-4 pr-4 text-xs font-bold truncate max-w-[150px] cursor-help ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                                      title={`Course Code: ${course?.code || 'N/A'}`}
                                    >
                                      {course?.title || 'N/A'}
                                    </td>
                                    <td className="py-4 pr-4">
                                      {ass.deadline ? (
                                        <span
                                          className={`text-[10px] font-bold ${isPastDeadline ? 'text-red-500' : 'text-amber-500'}`}
                                        >
                                          {new Date(ass.deadline).toLocaleDateString()}
                                        </span>
                                      ) : (
                                        <span
                                          className={`text-[10px] font-bold ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                                        >
                                          No deadline
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-4 text-right">
                                      <button
                                        onClick={() => {
                                          if (!missedDeadline) {
                                            if (sub && sub.attempts >= 1) return;
                                            navigate(`/student/instructions/${ass.id}`);
                                          }
                                        }}
                                        disabled={missedDeadline}
                                        className={`px-4 py-2 rounded-lg font-semibold text-[9px] uppercase tracking-wide transition-all ${
                                          missedDeadline
                                            ? 'bg-red-500/10 text-red-500 border border-red-500/20'
                                            : 'bg-primary text-slate-950 shadow-sm hover:brightness-110'
                                        }`}
                                      >
                                        {missedDeadline ? 'Missed' : 'Start'}
                                      </button>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Completed Exams Card */}
                  <div
                    className={`p-6 md:p-8 rounded-[2rem] border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}
                  >
                    <div className="flex items-center gap-3 mb-6">
                      <div
                        className={`size-10 rounded-xl flex items-center justify-center ${isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}
                      >
                        <span className="material-symbols-outlined">task_alt</span>
                      </div>
                      <div>
                        <h3
                          className={`text-lg font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          Completed Exams
                        </h3>
                        <p
                          className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                        >
                          Submitted & Evaluated
                        </p>
                      </div>
                    </div>

                    {isMobile || isTablet ? (
                      <div className="flex flex-col gap-4">
                        {completedAssessments.length === 0 ? (
                          <div
                            className={`py-8 text-center rounded-[1.5rem] border ${isDarkMode ? 'border-slate-800 text-slate-600 bg-slate-900/50' : 'border-slate-100 text-slate-400 bg-slate-50'}`}
                          >
                            <span className="material-symbols-outlined text-3xl mb-2 block opacity-50">
                              quiz
                            </span>
                            <p className="text-xs font-bold">No completed exams yet</p>
                          </div>
                        ) : (
                          completedAssessments.map((ass) => {
                            const course = courses.find((c) => c.id === ass.courseId);

                            return (
                              <div
                                key={ass.id}
                                className={`p-4 rounded-[1.5rem] border flex items-center justify-between gap-3 ${isDarkMode ? 'bg-slate-800/50 border-slate-700/50' : 'bg-slate-50 border-slate-100'}`}
                              >
                                <div>
                                  <h4
                                    className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                  >
                                    {getAssessmentTypeDisplayName(ass.title || ass.type)}
                                  </h4>
                                  <p
                                    className={`text-[10px] font-bold uppercase tracking-wide mt-1 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                  >
                                    {getAssessmentTypeDisplayName(ass.type)} •{' '}
                                    {course?.code || 'N/A'}
                                  </p>
                                </div>
                                <div
                                  className={`size-8 rounded-full flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}
                                >
                                  <span className="material-symbols-outlined text-[16px]">
                                    check
                                  </span>
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr
                              className={`text-[9px] font-semibold uppercase tracking-wide border-b ${isDarkMode ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'}`}
                            >
                              <th className="pb-3 pr-4">Sr.</th>
                              <th className="pb-3 pr-4">Assessment</th>
                              <th className="pb-3 pr-4">Course</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}
                          >
                            {completedAssessments.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={3}
                                  className={`py-8 text-center ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                                >
                                  <span className="material-symbols-outlined text-3xl mb-2 block opacity-50">
                                    quiz
                                  </span>
                                  <p className="text-xs font-bold">No completed exams yet</p>
                                </td>
                              </tr>
                            ) : (
                              completedAssessments.map((ass, idx) => {
                                const course = courses.find((c) => c.id === ass.courseId);

                                return (
                                  <tr
                                    key={ass.id}
                                    className={`${isDarkMode ? 'hover:bg-slate-800/50' : 'hover:bg-slate-50'}`}
                                  >
                                    <td
                                      className={`py-4 pr-4 font-bold ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                    >
                                      {idx + 1}
                                    </td>
                                    <td className="py-4 pr-4">
                                      <p
                                        className={`text-sm font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                      >
                                        {ass.title}
                                      </p>
                                      <p
                                        className={`text-[9px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                      >
                                        {getAssessmentTypeDisplayName(ass.type)}
                                      </p>
                                    </td>
                                    <td
                                      className={`py-4 pr-4 text-xs font-bold truncate max-w-[150px] cursor-help ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                                      title={`Course Code: ${course?.code || 'N/A'}`}
                                    >
                                      {course?.title || 'N/A'}
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()
        ) : (
          <div className="max-w-2xl mx-auto space-y-10 animate-in slide-in-from-bottom-6 duration-500">
            <div
              className={`p-8 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] border shadow-2xl space-y-10 md:space-y-12 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
            >
              <div className="space-y-8">
                <h2 className="text-2xl md:text-3xl font-black tracking-tight text-center md:text-left">
                  Identity Management
                </h2>

                <form
                  className="space-y-6"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleApplySettings();
                  }}
                >
                  <div className="space-y-3">
                    <label
                      className={`text-[10px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                    >
                      Security
                    </label>
                  </div>

                  <div className="space-y-3">
                    <label
                      className={`text-[10px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                    >
                      Update Security Password
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className={`w-full rounded-2xl px-6 py-4 outline-none border-2 font-bold text-sm transition-all ${isDarkMode ? 'bg-slate-950 border-slate-700 text-white focus:border-primary' : 'bg-slate-50 border-slate-200 text-slate-800 focus:border-primary'}`}
                      placeholder="Enter minimum 4 digits"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-primary text-slate-950 py-5 rounded-[1.5rem] md:rounded-[2rem] font-semibold text-[11px] uppercase tracking-wide shadow-2xl shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all mt-6"
                  >
                    Apply Profile Updates
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Floating Theme Toggle (Desktop only) */}
      {!isMobile && (
        <button
          onClick={onToggleTheme}
          className={`fixed bottom-8 right-8 z-[100] size-16 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 ${isDarkMode ? 'bg-white text-slate-900' : 'bg-slate-900 text-white'}`}
        >
          <span className="material-symbols-outlined text-2xl animate-in fade-in zoom-in">
            {isDarkMode ? 'light_mode' : 'dark_mode'}
          </span>
        </button>
      )}
    </div>
  );
};

export default StudentPortal;
