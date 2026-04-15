import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../shared/services/firebase';
import { Assessment, Question, AssessmentTemplate } from '../../../shared/types/types';
import AssessmentWizard from '../components/AssessmentWizard';
import DocumentGrader from '../components/DocumentGrader';
import { buildStudentEvaluationWorkbook } from '../../../shared/utils/excelGenerator';
import { exportToXLSX } from '../../../shared/utils/xlsxExport';
import { exportToCSV } from '../../../shared/utils/csvExport';
import { calculateStudentCieTotal } from '../../../shared/utils/markCalculations';
import { useAppContext } from '../../../shared/context/AppContext';
import { useDeviceType } from '../../../shared/hooks/useDeviceType';
import { toastError, toastSuccess, toastInfo } from '../../../shared/utils/toast';
import { syncQuestionPaper, syncMarksheet } from '../../../shared/utils/syncUtils';
import { getAssessmentTypeDisplayName } from '../../../shared/utils/assessmentType';
import {
  generateAcademicSessionRange,
  getConfiguredAcademicSession,
  normalizeAcademicSession,
} from '../../../shared/utils/academicSession';

interface FacultyPortalProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const FacultyPortal: React.FC<FacultyPortalProps> = ({ isDarkMode, onToggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    user,
    courses,
    assessments,
    questionsMap: questions,
    students,
    marksMap: marks,
    submissionsMap: submissions,
    assessmentTemplates,
    programs,
    settings,
    logout: onLogout,
    saveAssessment: onAddAssessment,
    editAssessment: onUpdateAssessment,
    deleteAssessment: onDeleteAssessment,
    deleteSubmission: onDeleteSubmission,
    saveMarks: onSaveMarks,
    unlockExamAttempt: onUnlockExamAttempt,
    unlockMarks: onUnlockMarks,
    updateCourse: onUpdateCourse,
  } = useAppContext();

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'assessments' | 'students' | 'reports'>(
    'assessments',
  );
  const [reportView, setReportView] = useState<'student' | 'component'>('student');
  const [showWizard, setShowWizard] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [gradingState, setGradingState] = useState<{ aId: string; sId: string } | null>(null);
  const [deletingAssessmentId, setDeletingAssessmentId] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmText, setConfirmText] = useState('');

  // Session & Semester Switch (mirrors Admin portal logic)
  const [viewFilter, setViewFilter] = useState({
    type: 'Even' as 'All' | 'Odd' | 'Even',
    session: getConfiguredAcademicSession(settings?.academicSession),
  });

  useEffect(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    if (segments[0] !== 'faculty') return;

    if (segments.length === 1) {
      setActiveCourseId(null);
      setActiveSubTab('assessments');
      setGradingState(null);
      return;
    }

    if (segments[1] === 'course' && segments[2]) {
      const courseId = segments[2];
      setActiveCourseId(courseId);

      if (segments[3] === 'grading' && segments[4] && segments[5]) {
        setGradingState({ aId: segments[4], sId: segments[5] });
        return;
      }

      const tab = segments[3];
      if (tab === 'students' || tab === 'reports' || tab === 'assessments') {
        setActiveSubTab(tab);
      } else {
        setActiveSubTab('assessments');
      }
      setGradingState(null);
    }
  }, [location.pathname]);

  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile' || deviceType === 'tablet';
  const isPhone = deviceType === 'mobile';

  // Only show courses assigned to this faculty member, filtered by session & semester
  const myCourses = courses.filter((c) => {
    // Session-aware faculty ownership check
    if (viewFilter.session !== 'All') {
      const sessionOwner = c.sessionFaculty?.[viewFilter.session];
      if (sessionOwner) {
        // Explicit session mapping exists — use it
        if (sessionOwner !== user.id) return false;
      } else {
        // No session mapping — fall back to current facultyId (legacy behavior)
        if (c.facultyId !== user.id) return false;
        // For legacy courses with a year set, filter by session
        if (
          normalizeAcademicSession(c.year) &&
          normalizeAcademicSession(c.year) !== viewFilter.session
        ) {
          return false;
        }
      }
    } else {
      // "All" filter — show if faculty appears anywhere in history or is current owner
      const inHistory = c.facultyHistory?.includes(user.id);
      if (c.facultyId !== user.id && !inHistory) return false;
    }
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(c.semester);
    if (isNaN(sem)) return true;
    return viewFilter.type === 'Odd' ? sem % 2 !== 0 : sem % 2 === 0;
  });

  // Student roster is only valid for the current running session.
  // Future/past sessions have no reliable student data until promotions occur.
  const isCurrentSession =
    viewFilter.session === 'All' ||
    viewFilter.session === getConfiguredAcademicSession(settings?.academicSession);

  // Use full courses list to resolve the active course � prevents losing the course view
  // if there's any facultyId data inconsistency after the user has already navigated in
  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const courseAssessments = assessments.filter((a) => {
    if (a.courseId !== activeCourseId) return false;
    if (viewFilter.session !== 'All') {
      const effectiveSession = a.session || getConfiguredAcademicSession(settings?.academicSession);
      if (effectiveSession !== viewFilter.session) return false;
    }
    return true;
  });
  // Students belong to a course by program + semester only.
  // Their user.year is their enrollment batch, not the running global session.
  const enrolledStudents = isCurrentSession
    ? students.filter(
        (s) => s.programId === activeCourse?.programId && s.semester === activeCourse?.semester,
      )
    : [];

  // Find Program Name
  // Sort students for the report
  const sortedStudents = [...enrolledStudents].sort((a, b) => {
    const nameCompare = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    if (nameCompare !== 0) return nameCompare;
    return a.prfId.localeCompare(b.prfId, undefined, { sensitivity: 'base' });
  });

  // Calculate component columns for the report
  const componentCols = courseAssessments.map((a) => ({
    id: a.id,
    header: `${getAssessmentTypeDisplayName(a.type)} (${a.maxScore})`,
    maxScore: a.maxScore,
  }));
  const totalSubjectMarks = componentCols.reduce((sum, c) => sum + c.maxScore, 0);
  const getReportAssessmentLabel = (assessment: Assessment) =>
    assessment.title?.trim() || getAssessmentTypeDisplayName(assessment.type);

  const studentReportCards = sortedStudents.map((student) => {
    const cieTotal = calculateStudentCieTotal(courseAssessments, student.id, marks, false);

    return {
      student,
      cieTotal,
      components: courseAssessments.map((assessment) => {
        const mark = marks[`${assessment.id}_${student.id}`];
        const isOverflow = mark != null && mark.score > assessment.maxScore;

        return {
          assessment,
          label: getReportAssessmentLabel(assessment),
          mark,
          isOverflow,
        };
      }),
    };
  });

  const componentReportCards = courseAssessments.map((assessment) => {
    const studentMarks = sortedStudents.map((student) => {
      const mark = marks[`${assessment.id}_${student.id}`];
      const isOverflow = mark != null && mark.score > assessment.maxScore;

      return {
        student,
        mark,
        isOverflow,
      };
    });

    return {
      assessment,
      label: getReportAssessmentLabel(assessment),
      studentMarks,
    };
  });

  const availableTemplates: AssessmentTemplate[] =
    activeCourse?.evaluationScheme && activeCourse.evaluationScheme.length > 0
      ? activeCourse.evaluationScheme.map((comp) => ({
          id: comp.id,
          name: comp.name,
          defaultMaxScore: comp.maxMarks,
        }))
      : assessmentTemplates;

  const handleEdit = (assessment: Assessment) => {
    setEditingAssessment(assessment);
    setShowWizard(true);
  };

  const handleTogglePublishAssessment = async (assessment: Assessment) => {
    const nextPublished = !assessment.published;
    try {
      await onUpdateAssessment(
        { ...assessment, published: nextPublished },
        questions[assessment.id] || [],
      );
      toastSuccess(
        nextPublished
          ? `${getAssessmentTypeDisplayName(assessment.title || assessment.type)} is now published for students.`
          : `${getAssessmentTypeDisplayName(assessment.title || assessment.type)} has been unpublished.`,
      );

      // When publishing, auto-sync the question paper PDF to Drive in background
      if (nextPublished && settings?.googleAppsScriptUrl) {
        const course = courses.find((c) => c.id === assessment.courseId);
        let qs = questions[assessment.id] || [];

        // Fallback: if questions haven't loaded into React state yet, fetch from Firestore
        if (qs.length === 0) {
          try {
            const qDoc = await getDoc(doc(db, 'questions', assessment.id));
            if (qDoc.exists()) {
              qs = (qDoc.data().questions as Question[]) || [];
            }
          } catch (e) {
            console.warn('[QP SYNC] Firestore fallback failed:', e);
          }
        }

        if (course && qs.length > 0) {
          void syncQuestionPaper(
            course,
            assessment,
            qs,
            settings,
            settings.googleAppsScriptUrl,
            user?.name || 'Faculty',
            assessment.pdfFileId || undefined,
          )
            .then((fileId) => {
              // Persist the Drive file ID back so future publishes overwrite correctly
              void onUpdateAssessment({ ...assessment, published: true, pdfFileId: fileId }, qs);
            })
            .catch((err) => console.error('[QP SYNC] FAILED:', err));
        }
      }
    } catch {
      toastError('Failed to update publish status. Please try again.');
    }
  };

  const handleDeleteAssessment = async () => {
    if (!deletingAssessmentId || confirmText.toLowerCase() !== 'delete') return;

    setIsDeleting(true);
    try {
      await onDeleteAssessment(deletingAssessmentId);
      toastSuccess('Assessment and associated data deleted');
      setDeletingAssessmentId(null);
      setConfirmText('');
    } catch (error) {
      console.error('[DeleteAssessment] Error:', error);
      toastError('Failed to delete assessment');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSaveAssessment = async (a: Assessment, q: Question[]) => {
    // Duplicate check: One component type can be generated only once per subject per session
    const isDuplicate = courseAssessments.some(
      (existing) =>
        existing.type === a.type && existing.id !== a.id && existing.session === a.session,
    );

    if (isDuplicate) {
      toastError(
        `A ${getAssessmentTypeDisplayName(a.type)} component already exists for this subject. Please edit the existing one or choose a different type.`,
      );
      return;
    }

    const maxAllowed = Number(activeCourse?.ciaMaxMarks ?? 40);
    const siblingTotal = courseAssessments
      .filter((existing) => existing.id !== a.id && existing.session === a.session)
      .reduce((sum, existing) => sum + Number(existing.maxScore || 0), 0);
    const nextTotal = siblingTotal + Number(a.maxScore || 0);

    if (nextTotal > maxAllowed) {
      toastError(
        `Component total would become ${nextTotal}, which exceeds the course limit of ${maxAllowed}.`,
      );
      return;
    }

    if (editingAssessment) {
      try {
        await onUpdateAssessment(a, q);
      } catch (error: any) {
        toastError(error?.message || 'Failed to update component.');
        return;
      }

      // Auto-resync the PDF if the assessment is already published to ensure Drive is up-to-date
      if (a.published && settings?.googleAppsScriptUrl) {
        const course = courses.find((c) => c.id === a.courseId);
        if (course && q.length > 0) {
          void syncQuestionPaper(
            course,
            a,
            q,
            settings,
            settings.googleAppsScriptUrl,
            user?.name || 'Faculty',
            a.pdfFileId || undefined,
          )
            .then((fileId) => {
              // Persist the NEW Drive file ID back to assessment doc so future edits work correctly
              void onUpdateAssessment({ ...a, pdfFileId: fileId }, q);
            })
            .catch((err) => console.error('[QP EDIT SYNC DEBUG] FAILED:', err));
        }
      }
    } else {
      try {
        await onAddAssessment(a, q);
      } catch (error: any) {
        toastError(error?.message || 'Failed to create component.');
        return;
      }
    }
    setShowWizard(false);
    setEditingAssessment(null);
  };

  const handleCancelWizard = () => {
    setShowWizard(false);
    setEditingAssessment(null);
  };

  // --- Export Logic ---

  const handleExportXLSX = async () => {
    if (!activeCourse) return;
    const { workbook, fileName } = buildStudentEvaluationWorkbook(
      activeCourse,
      user.name,
      enrolledStudents,
      courseAssessments,
      marks,
      programs,
      settings,
    );

    // 1. Local Download (Immediate UX)
    exportToXLSX(workbook, fileName.replace('.xlsx', '_modern.xlsx'));

    // 2. Drive Sync (if configured)
    if (settings?.googleAppsScriptUrl) {
      toastInfo('Synchronizing report to Google Drive...');
      try {
        const fileId = await syncMarksheet(
          activeCourse,
          courseAssessments,
          enrolledStudents,
          marks,
          programs,
          settings,
          settings.googleAppsScriptUrl,
          user.name,
        );

        if (fileId && fileId !== activeCourse.marksheetDriveId) {
          // Update course doc with the new fileId for future overwrites
          await onUpdateCourse({ ...activeCourse, marksheetDriveId: fileId });
        }
        toastSuccess('Successfully synchronized to Google Drive.');
      } catch (error) {
        console.error('[DRIVE SYNC ERROR]:', error);
        toastError('Local export succeeded, but Google Drive sync failed.');
      }
    }
  };

  const handleExportCSV = () => {
    if (!activeCourse) return;
    const { wsData, fileName } = buildStudentEvaluationWorkbook(
      activeCourse,
      user.name,
      enrolledStudents,
      courseAssessments,
      marks,
      programs,
      settings,
    );
    exportToCSV(wsData, fileName.replace('.xlsx', '.csv'));
  };

  // PDF export removed as per user request

  const sessionDropdownOptions = (() => {
    return (
      <React.Fragment>
        {generateAcademicSessionRange(settings?.academicSession).map((sess) => (
          <React.Fragment key={sess}>
            <option value={`Odd|${sess}`}>Odd Sem ({sess})</option>
            <option value={`Even|${sess}`}>Even Sem ({sess})</option>
          </React.Fragment>
        ))}
        <option value="All|All">Full History</option>
      </React.Fragment>
    );
  })();

  const sessionSelectBox = (
    <select
      className={`px-3 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white hover:bg-slate-800' : 'bg-white border-slate-200 text-slate-900 shadow-sm hover:bg-slate-50'}`}
      value={`${viewFilter.type}|${viewFilter.session}`}
      onChange={(e) => {
        const [type, session] = e.target.value.split('|');
        setViewFilter({ type: type as 'All' | 'Odd' | 'Even', session });
      }}
    >
      {sessionDropdownOptions}
    </select>
  );

  if (gradingState) {
    const assessment = assessments.find((a) => a.id === gradingState.aId)!;
    const _student = enrolledStudents.find((s) => s.id === gradingState.sId)!;
    return (
      <DocumentGrader
        assessment={assessment}
        students={enrolledStudents}
        initialStudentIndex={enrolledStudents.findIndex((s) => s.id === gradingState.sId)}
        course={activeCourse!}
        submissions={submissions}
        marks={marks}
        questions={questions[gradingState.aId] || []}
        settings={settings}
        onSaveMarks={onSaveMarks}
        onDeleteSubmission={onDeleteSubmission}
        onReopenAttempt={onUnlockExamAttempt}
        onReopenMarks={onUnlockMarks}
        onExit={() => navigate(`/faculty/course/${activeCourseId}/assessments`)}
      />
    );
  }

  return (
    <div
      className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-700'}`}
    >
      {/* Hidden Export Table */}

      <div className="flex flex-col min-h-screen overflow-hidden">
        <main
          className={`flex-1 overflow-y-auto transition-colors duration-300 ${isDarkMode ? 'bg-slate-900' : 'bg-slate-50'}`}
        >
          <header
            className={`sticky top-0 z-10 px-6 lg:px-10 py-5 backdrop-blur-xl border-b flex flex-col transition-colors duration-300 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}
          >
            {/* Top Row: User Info & Global Actions */}
            <div className="w-full flex justify-between items-center">
              <div className="flex items-center gap-3 w-[70%] md:w-auto">
                {activeCourse && (
                  <button
                    onClick={() => navigate('/faculty')}
                    className={`flex items-center justify-center size-10 rounded-full transition-colors mr-1 sm:mr-2 flex-shrink-0 ${isDarkMode ? 'text-slate-400 hover:bg-white/10 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'}`}
                  >
                    <span className="material-symbols-outlined">arrow_back</span>
                  </button>
                )}
                <div
                  className="size-10 md:size-12 rounded-full border-2 border-primary/20 shadow-md bg-cover bg-center cursor-pointer flex-shrink-0"
                  title="Dashboard"
                  onClick={() => navigate('/faculty')}
                  style={{
                    backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')`,
                  }}
                ></div>
                <div
                  className="flex flex-col cursor-pointer overflow-hidden min-w-0"
                  onClick={() => navigate('/faculty')}
                >
                  <span
                    className={`text-sm md:text-base font-black leading-tight truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    {user.name}
                  </span>
                  <span className="text-[10px] sm:text-xs font-semibold text-slate-500 truncate mt-0.5">
                    {user.email || 'faculty@university.edu'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-3 flex-shrink-0">
                {/* Desktop Session Dropdown */}
                {!activeCourse && <div className="hidden lg:block mr-2">{sessionSelectBox}</div>}

                <button
                  onClick={onToggleTheme}
                  className={`size-10 rounded-xl flex items-center justify-center transition-all flex-shrink-0 ${isDarkMode ? 'bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                  title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
                >
                  <span className="material-symbols-outlined text-[20px]">
                    {isDarkMode ? 'light_mode' : 'dark_mode'}
                  </span>
                </button>
                <button
                  onClick={onLogout}
                  className="size-10 rounded-xl flex items-center justify-center bg-red-500 text-white transition-all hover:bg-red-600 shadow-sm flex-shrink-0"
                  title="Sign Out"
                >
                  <span className="material-symbols-outlined text-[20px] ml-1">logout</span>
                </button>
              </div>
            </div>

            {/* Mobile Dropdown Row */}
            {!activeCourse && (
              <div className="flex justify-end w-full mt-4 lg:hidden">{sessionSelectBox}</div>
            )}

            {/* Active Course Title & Tabs Row */}
            {activeCourse && (
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mt-6 lg:mt-8 gap-4 w-full border-t pt-5 dark:border-slate-800/50 border-slate-200/50">
                <div className="flex flex-col">
                  <h2
                    className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    {activeCourse.title}
                  </h2>
                  <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1">
                    {activeCourse.code} • CIE Management
                  </p>
                </div>

                <div
                  className={`flex p-1.5 rounded-2xl w-full lg:w-auto overflow-x-auto border transition-colors ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-200/50 border-slate-200'}`}
                >
                  {['assessments', 'students', 'reports'].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => navigate(`/faculty/course/${activeCourseId}/${tab}`)}
                      className={`flex-1 lg:flex-none px-5 py-2.5 sm:py-2 rounded-xl text-[10px] font-semibold uppercase tracking-wide transition-all whitespace-nowrap ${activeSubTab === tab ? (isDarkMode ? 'bg-white text-slate-900' : 'bg-white text-slate-900 shadow-md') : 'text-slate-500 hover:text-primary'}`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </header>

          <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10">
            {!activeCourse ? (
              <div className="space-y-6 sm:space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center mb-6 sm:mb-8 pl-2">
                  <div>
                    <h3
                      className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                    >
                      My Academic Load
                    </h3>
                    <p className="text-xs font-semibold text-slate-500 mt-1">
                      Assigned subjects for current semester
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-4 md:gap-6">
                  {myCourses.length === 0 ? (
                    <div
                      className={`col-span-full py-32 flex flex-col items-center border-4 border-dashed rounded-[3rem] transition-colors ${isDarkMode ? 'bg-slate-950/20 border-slate-800' : 'bg-white border-slate-200'}`}
                    >
                      <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">
                        assignment_late
                      </span>
                      <p className="text-slate-400 font-black uppercase text-xs tracking-[0.4em] text-center">
                        Awaiting Assessment Assignments
                        <br />
                        <span className="text-[10px] lowercase tracking-normal text-slate-500">
                          Coordinate with administration for subject mapping.
                        </span>
                      </p>
                    </div>
                  ) : (
                    myCourses.map((course) => {
                      const courseEnrolledStudents = isCurrentSession
                        ? students.filter(
                            (s) =>
                              s.programId === course.programId && s.semester === course.semester,
                          )
                        : [];
                      const course_assessments = assessments.filter((a) => {
                        if (a.courseId !== course.id) return false;
                        if (viewFilter.session !== 'All') {
                          const effectiveSession =
                            a.session || getConfiguredAcademicSession(settings?.academicSession);
                          if (effectiveSession !== viewFilter.session) return false;
                        }
                        return true;
                      });
                      const totalExpectedMarks =
                        course_assessments.length * courseEnrolledStudents.length;
                      let gradedCount = 0;
                      course_assessments.forEach((a) => {
                        courseEnrolledStudents.forEach((s) => {
                          if (marks[`${a.id}_${s.id}`]?.isFinalized) gradedCount++;
                        });
                      });
                      const dynamicProgress =
                        totalExpectedMarks > 0
                          ? Math.round((gradedCount / totalExpectedMarks) * 100)
                          : 0;

                      return (
                        <div
                          key={course.id}
                          onClick={() => navigate(`/faculty/course/${course.id}/assessments`)}
                          className={`cursor-pointer rounded-3xl p-6 flex flex-col justify-between hover:translate-y-[-2px] hover:shadow-xl transition-all border group relative overflow-hidden ${isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:border-primary/40' : 'bg-white border-slate-200 hover:border-primary/40 shadow-sm'}`}
                        >
                          <div className="relative z-10">
                            <div className="flex justify-between items-start mb-6">
                              <div className="flex flex-col gap-1.5 flex-1 pr-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[8px] font-semibold uppercase tracking-wider text-primary px-2 py-0.5 rounded-md bg-primary/5 border border-primary/10">
                                    Sem {course.semester}
                                  </span>
                                  <span
                                    className={`text-[8px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
                                  >
                                    {course.code}
                                  </span>
                                  <span
                                    className={`text-[8px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400 w-fit' : 'bg-slate-100 text-slate-500 w-fit'}`}
                                  >
                                    {course.specialization}
                                  </span>
                                </div>
                                <h4
                                  className={`text-base font-black leading-tight mt-1 line-clamp-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                >
                                  {course.title}
                                </h4>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mt-4 border-t border-slate-100 dark:border-slate-800/50 pt-4">
                              <div className="flex flex-col">
                                <span
                                  className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                >
                                  {courseEnrolledStudents.length}
                                </span>
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-tight">
                                  Strength
                                </span>
                              </div>
                              <div className="flex flex-col items-end">
                                <span
                                  className={`text-sm font-black ${dynamicProgress === 100 ? 'text-emerald-500' : isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                >
                                  {dynamicProgress}%
                                </span>
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-tight">
                                  Grading
                                </span>
                              </div>
                            </div>

                            {/* Minimal Progress Bar */}
                            <div className="mt-4 h-1 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all duration-700 ${dynamicProgress === 100 ? 'bg-emerald-500' : 'bg-primary'}`}
                                style={{ width: `${dynamicProgress}%` }}
                              ></div>
                            </div>

                            {/* Assessment Components List */}
                            {course_assessments.length > 0 && (
                              <div className="mt-5 flex flex-wrap gap-2 pt-4 border-t border-slate-100 dark:border-slate-800/50 relative z-20">
                                {course_assessments.map((a) => {
                                  const isFullyGraded =
                                    courseEnrolledStudents.length > 0 &&
                                    courseEnrolledStudents.every(
                                      (s) => marks[`${a.id}_${s.id}`]?.isFinalized,
                                    );

                                  let btnColorClass = isDarkMode
                                    ? 'bg-slate-700 text-slate-300'
                                    : 'bg-slate-200 text-slate-700';

                                  if (a.published) {
                                    if (isFullyGraded) {
                                      btnColorClass = 'bg-emerald-500 text-white shadow-sm';
                                    } else {
                                      btnColorClass = 'bg-glass-violet text-white shadow-sm';
                                    }
                                  }

                                  return (
                                    <span
                                      key={a.id}
                                      className={`px-2.5 py-1 rounded-full text-[9px] font-bold uppercase tracking-wider ${btnColorClass}`}
                                    >
                                      {getAssessmentTypeDisplayName(a.type || a.title)}
                                    </span>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {/* Background Glow Effect */}
                          <div className="absolute -right-10 -bottom-10 size-32 bg-primary/5 rounded-full blur-3xl opacity-0 group-hover:opacity-100 transition-opacity"></div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                {activeSubTab === 'assessments' && (
                  <div className="space-y-10">
                    <div className="flex flex-col md:flex-row justify-between items-center gap-4">
                      <div className="flex flex-col">
                        <h3
                          className={`text-2xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          Assessment Components
                        </h3>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mt-1">
                          Build and manage components
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          setEditingAssessment(null);
                          setShowWizard(true);
                        }}
                        className="bg-primary text-slate-900 px-8 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:scale-[1.02] active:scale-95 transition-all w-full md:w-auto"
                      >
                        + New Component
                      </button>
                    </div>
                    {showWizard && (
                      <div className="fixed inset-0 z-[110] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
                        <div className="w-full max-w-[1700px] max-h-[90vh] overflow-y-auto custom-scrollbar rounded-[2.5rem]">
                          <AssessmentWizard
                            assessmentTemplates={availableTemplates}
                            courseId={activeCourseId!}
                            onCancel={handleCancelWizard}
                            onSave={handleSaveAssessment}
                            assessmentToEdit={editingAssessment}
                            questionsForAssessment={
                              editingAssessment ? questions[editingAssessment.id] : undefined
                            }
                            defaultSubjectMaxScore={activeCourse?.ciaMaxMarks || 40}
                            siblingAssessments={courseAssessments}
                          />
                        </div>
                      </div>
                    )}
                    {deletingAssessmentId && (
                      <div className="fixed inset-0 z-[120] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
                        <div
                          className={`w-full max-w-md p-8 rounded-[2.5rem] border shadow-2xl ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
                        >
                          <div className="flex flex-col items-center text-center">
                            <div className="size-20 rounded-full bg-red-500/10 flex items-center justify-center mb-6">
                              <span className="material-symbols-outlined text-4xl text-red-500 animate-pulse">
                                warning
                              </span>
                            </div>
                            <h3
                              className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                            >
                              Security Verification
                            </h3>
                            <p className="text-sm font-medium text-slate-500 mt-3 leading-relaxed">
                              You are about to delete this assessment. This will{' '}
                              <strong>permanently trash</strong> all associated student submissions,
                              marks, and linked Google Drive files (Question Papers & Notes).
                            </p>

                            <div className="w-full mt-8 space-y-4">
                              <div className="text-left">
                                <label className="text-[10px] font-black uppercase tracking-wider text-slate-400 ml-1">
                                  Type <span className="text-red-500">&apos;delete&apos;</span> to
                                  confirm
                                </label>
                                <input
                                  type="text"
                                  value={confirmText}
                                  onChange={(e) => setConfirmText(e.target.value)}
                                  placeholder="type delete here"
                                  className={`w-full mt-2 h-14 px-6 rounded-2xl border-2 font-black text-center transition-all outline-none ${confirmText.toLowerCase() === 'delete' ? 'border-emerald-500/50 bg-emerald-500/5 text-emerald-500' : isDarkMode ? 'bg-slate-950 border-slate-800 text-white focus:border-red-500/50' : 'bg-slate-50 border-slate-100 text-slate-900 focus:border-red-500/50'}`}
                                />
                              </div>

                              <div className="flex gap-3">
                                <button
                                  onClick={() => {
                                    setDeletingAssessmentId(null);
                                    setConfirmText('');
                                  }}
                                  className={`flex-1 h-14 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                                >
                                  Cancel
                                </button>
                                <button
                                  disabled={confirmText.toLowerCase() !== 'delete' || isDeleting}
                                  onClick={handleDeleteAssessment}
                                  className={`flex-1 h-14 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${confirmText.toLowerCase() === 'delete' && !isDeleting ? 'bg-red-500 text-white shadow-lg shadow-red-500/20 hover:scale-[1.02] active:scale-95' : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-50'}`}
                                >
                                  {isDeleting ? (
                                    <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                  ) : (
                                    <>
                                      <span className="material-symbols-outlined text-sm">
                                        delete_forever
                                      </span>
                                      Confirm
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div
                      className={`rounded-[2rem] overflow-hidden border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}
                    >
                      {courseAssessments.length === 0 ? (
                        <div className="py-32 flex flex-col items-center">
                          <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">
                            analytics
                          </span>
                          <p className="text-slate-400 font-black uppercase text-[10px] tracking-[0.3em]">
                            Ready for Assessment Setup
                          </p>
                        </div>
                      ) : isMobile ? (
                        <div className="p-4 space-y-4">
                          {courseAssessments.map((a, idx) => {
                            const qCount = (questions[a.id] || []).length;
                            const isPast = a.deadline && new Date(a.deadline) < new Date();
                            const isFullyGraded =
                              enrolledStudents.length > 0 &&
                              enrolledStudents.every((s) => marks[`${a.id}_${s.id}`]?.isFinalized);

                            return (
                              <div
                                key={a.id}
                                className={`p-4 rounded-2xl border ${isDarkMode ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-50 border-slate-200'}`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <p
                                        className={`font-black text-sm ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                      >
                                        {getAssessmentTypeDisplayName(a.type || a.title)}
                                      </p>
                                      {isFullyGraded && (
                                        <span className="material-symbols-outlined text-green-500 text-sm">
                                          verified
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-[10px] font-black bg-primary/10 text-primary">
                                    {a.maxScore}
                                  </span>
                                </div>

                                <div className="mt-4 grid grid-cols-2 gap-3">
                                  <div
                                    className={`rounded-xl p-2.5 border ${isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-white'}`}
                                  >
                                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                                      Questions
                                    </p>
                                    <p
                                      className={`mt-1 text-sm font-black ${qCount > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-600') : 'text-slate-400'}`}
                                    >
                                      {qCount > 0 ? qCount : '�'}
                                    </p>
                                  </div>
                                  <div
                                    className={`rounded-xl p-2.5 border ${isDarkMode ? 'border-slate-800 bg-slate-950/60' : 'border-slate-200 bg-white'}`}
                                  >
                                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                                      Deadline
                                    </p>
                                    <p
                                      className={`mt-1 text-[10px] font-bold ${a.deadline ? (isPast ? 'text-red-500' : 'text-amber-500') : 'text-slate-400'}`}
                                    >
                                      {a.deadline
                                        ? `${new Date(a.deadline).toLocaleDateString()} ${new Date(a.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                                        : 'Not set'}
                                    </p>
                                  </div>
                                </div>

                                <div className="mt-4 flex items-center gap-2">
                                  <button
                                    onClick={() => {
                                      const firstStudentId = enrolledStudents[0]?.id;
                                      if (firstStudentId) {
                                        navigate(
                                          `/faculty/course/${activeCourseId}/grading/${a.id}/${firstStudentId}`,
                                        );
                                      }
                                    }}
                                    className={`flex-1 h-10 rounded-xl flex items-center justify-center gap-1.5 font-semibold text-[9px] uppercase tracking-wide transition-colors shadow-sm ${isDarkMode ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
                                  >
                                    <span className="material-symbols-outlined text-sm">
                                      rate_review
                                    </span>
                                    Evaluate
                                  </button>
                                  <button
                                    onClick={() => handleTogglePublishAssessment(a)}
                                    className={`flex-1 h-10 rounded-xl border flex items-center justify-center gap-1.5 font-black text-[9px] uppercase tracking-wide transition-all duration-150 shadow-sm hover:shadow-md ${a.published ? (isDarkMode ? 'bg-rose-500 text-white border-rose-400 hover:bg-rose-400 hover:border-rose-300 shadow-rose-900/50' : 'bg-rose-100 text-slate-900 border-rose-300 hover:bg-rose-200 hover:border-rose-400 shadow-rose-100') : isDarkMode ? 'bg-indigo-500 text-white border-indigo-400 hover:bg-indigo-400 hover:border-indigo-300 shadow-indigo-900/50' : 'bg-indigo-100 text-slate-900 border-indigo-300 hover:bg-indigo-200 hover:border-indigo-400 shadow-indigo-100'}`}
                                    title={
                                      a.published ? 'Hide from students' : 'Publish for students'
                                    }
                                  >
                                    <span className="material-symbols-outlined text-sm">
                                      {a.published ? 'visibility_off' : 'publish'}
                                    </span>
                                    {a.published ? 'Unpublish' : 'Publish'}
                                  </button>
                                  <button
                                    onClick={() => handleEdit(a)}
                                    className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                                    title="Edit"
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      edit
                                    </span>
                                  </button>
                                  <button
                                    onClick={() => setDeletingAssessmentId(a.id)}
                                    className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' : 'bg-red-100 text-red-600 hover:bg-red-200'}`}
                                    title="Delete"
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      delete
                                    </span>
                                  </button>
                                </div>

                                <div
                                  className={`mt-3 text-[9px] font-black ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                                >
                                  #{idx + 1}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">
                            <thead>
                              <tr
                                className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-900/80 text-slate-500 border-slate-800' : 'bg-slate-50 text-slate-400 border-slate-100'}`}
                              >
                                <th className="px-6 py-5 w-8">#</th>
                                <th className="px-6 py-5">Component</th>
                                <th className="px-6 py-5 text-center">Max Marks</th>
                                <th className="px-6 py-5 text-center">Questions</th>
                                <th className="px-6 py-5">Deadline</th>
                                <th className="px-6 py-5 text-right">Actions</th>
                              </tr>
                            </thead>
                            <tbody
                              className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}
                            >
                              {courseAssessments.map((a, idx) => {
                                const qCount = (questions[a.id] || []).length;
                                const isPast = a.deadline && new Date(a.deadline) < new Date();
                                const isFullyGraded =
                                  enrolledStudents.length > 0 &&
                                  enrolledStudents.every(
                                    (s) => marks[`${a.id}_${s.id}`]?.isFinalized,
                                  );
                                return (
                                  <tr
                                    key={a.id}
                                    className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/60'}`}
                                  >
                                    <td
                                      className={`px-6 py-5 text-sm font-black ${isDarkMode ? 'text-slate-600' : 'text-slate-300'}`}
                                    >
                                      {idx + 1}
                                    </td>
                                    <td className="px-6 py-5">
                                      <div className="flex items-center gap-2">
                                        <p
                                          className={`font-black text-sm ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                        >
                                          {getAssessmentTypeDisplayName(a.type || a.title)}
                                        </p>
                                        {isFullyGraded && (
                                          <span className="material-symbols-outlined text-green-500 text-sm">
                                            verified
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                      <span className="inline-block px-3 py-1 rounded-lg text-xs font-black bg-primary/10 text-primary">
                                        {a.maxScore}
                                      </span>
                                      <p
                                        className={`mt-1 text-[9px] font-black uppercase tracking-wide ${a.published ? (isDarkMode ? 'text-sky-300' : 'text-sky-600') : 'text-slate-400'}`}
                                      >
                                        {a.published ? 'Published' : 'Unpublished'}
                                      </p>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                      <span
                                        className={`text-sm font-black ${qCount > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-600') : 'text-slate-400'}`}
                                      >
                                        {qCount > 0 ? qCount : '�'}
                                      </span>
                                    </td>
                                    <td className="px-6 py-5">
                                      {a.deadline ? (
                                        <span
                                          className={`flex items-center gap-1.5 text-[10px] font-bold ${isPast ? 'text-red-500' : 'text-amber-500'}`}
                                        >
                                          <span className="material-symbols-outlined text-sm">
                                            {isPast ? 'event_busy' : 'schedule'}
                                          </span>
                                          {new Date(a.deadline).toLocaleDateString()}{' '}
                                          {new Date(a.deadline).toLocaleTimeString([], {
                                            hour: '2-digit',
                                            minute: '2-digit',
                                          })}
                                        </span>
                                      ) : (
                                        <span className="text-[10px] font-bold text-slate-400">
                                          �
                                        </span>
                                      )}
                                    </td>
                                    <td className="px-6 py-5">
                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          onClick={() => {
                                            const firstStudentId = enrolledStudents[0]?.id;
                                            if (firstStudentId) {
                                              navigate(
                                                `/faculty/course/${activeCourseId}/grading/${a.id}/${firstStudentId}`,
                                              );
                                            }
                                          }}
                                          className={`px-12 h-9 rounded-xl flex items-center justify-center gap-1.5 font-semibold text-[9px] uppercase tracking-wide transition-colors shadow-sm ${isDarkMode ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
                                        >
                                          <span className="material-symbols-outlined text-sm">
                                            rate_review
                                          </span>
                                          Evaluate
                                        </button>
                                        <button
                                          onClick={() => handleTogglePublishAssessment(a)}
                                          className={`px-10 h-9 rounded-xl border flex items-center justify-center gap-1.5 font-black text-[9px] uppercase tracking-wide transition-all duration-150 shadow-sm hover:shadow-md ${a.published ? (isDarkMode ? 'bg-rose-500 text-white border-rose-400 hover:bg-rose-400 hover:border-rose-300 shadow-rose-900/50' : 'bg-rose-100 text-slate-900 border-rose-300 hover:bg-rose-200 hover:border-rose-400 shadow-rose-100') : isDarkMode ? 'bg-indigo-500 text-white border-indigo-400 hover:bg-indigo-400 hover:border-indigo-300 shadow-indigo-900/50' : 'bg-indigo-100 text-slate-900 border-indigo-300 hover:bg-indigo-200 hover:border-indigo-400 shadow-indigo-100'}`}
                                          title={
                                            a.published
                                              ? 'Hide from students'
                                              : 'Publish for students'
                                          }
                                        >
                                          <span className="material-symbols-outlined text-sm">
                                            {a.published ? 'visibility_off' : 'publish'}
                                          </span>
                                          {a.published ? 'Unpublish' : 'Publish'}
                                        </button>
                                        <button
                                          onClick={() => handleEdit(a)}
                                          className={`size-9 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-400 hover:bg-slate-200 hover:text-slate-700'}`}
                                          title="Edit"
                                        >
                                          <span className="material-symbols-outlined text-[18px]">
                                            edit
                                          </span>
                                        </button>
                                        <button
                                          onClick={() => setDeletingAssessmentId(a.id)}
                                          className={`size-9 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' : 'bg-red-50 text-red-400 hover:bg-red-100 hover:text-red-600'}`}
                                          title="Delete"
                                        >
                                          <span className="material-symbols-outlined text-[18px]">
                                            delete
                                          </span>
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {activeSubTab === 'students' && (
                  <div
                    className={`rounded-[2.5rem] overflow-hidden border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xl'}`}
                  >
                    <div
                      className={`p-10 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100 bg-white/40'}`}
                    >
                      <div className="flex flex-col">
                        <h3
                          className={`font-black text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          Enrolled Roster
                        </h3>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mt-1">
                          Total {enrolledStudents.length} Students
                        </p>
                      </div>
                    </div>
                    {isMobile ? (
                      <div
                        className={`flex flex-col p-4 space-y-4 ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}
                      >
                        {enrolledStudents.length === 0 ? (
                          <div className="text-center text-slate-500 italic p-6">
                            No students enrolled.
                          </div>
                        ) : (
                          enrolledStudents.map((s, idx) => (
                            <div
                              key={s.id}
                              className={`p-4 rounded-xl border ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} flex flex-col gap-3 shadow-sm`}
                            >
                              <div className="flex justify-between items-start">
                                <div className="flex flex-col">
                                  <span
                                    className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                  >
                                    {idx + 1}. {s.name}
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                                    {s.prfId} • Sem {s.semester}
                                  </span>
                                </div>
                                <span className="bg-emerald-500/10 text-emerald-500 px-2 py-1 rounded text-[9px] font-black uppercase tracking-wide border border-emerald-500/20">
                                  Active
                                </span>
                              </div>
                              <div className="flex justify-between items-center mt-1 pt-3 border-t border-slate-200 dark:border-slate-800">
                                <span
                                  className={`text-[10px] font-bold ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}
                                >
                                  {s.specialization}
                                </span>
                                {(() => {
                                  const lockedAttempts = courseAssessments
                                    .map((assessment) => {
                                      const sub = submissions[`${assessment.id}_${s.id}`];
                                      if (!sub) return null;
                                      const isLocked =
                                        (sub.attempts ?? 0) >= 1 ||
                                        sub.status === 'submitted' ||
                                        sub.status === 'graded';
                                      return isLocked ? true : null;
                                    })
                                    .filter(Boolean);
                                  if (lockedAttempts.length === 0) return null;
                                  return (
                                    <span
                                      className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-wide border ${isDarkMode ? 'bg-amber-500/10 border-amber-400/30 text-amber-300' : 'bg-amber-50 border-amber-300 text-amber-700'}`}
                                    >
                                      {lockedAttempts.length} Reopenable
                                    </span>
                                  );
                                })()}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr
                              className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50 text-slate-400 border-slate-100'}`}
                            >
                              <th className="px-6 py-8 w-16">Sr. No.</th>
                              <th className="px-10 py-8">Student Identity</th>
                              <th className="px-10 py-8">Academic Info</th>
                              <th className="px-10 py-8 text-right">Status & Exceptions</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}
                          >
                            {enrolledStudents.length === 0 ? (
                              <tr>
                                <td
                                  colSpan={4}
                                  className="px-10 py-8 text-center text-slate-500 italic"
                                >
                                  No students enrolled.
                                </td>
                              </tr>
                            ) : (
                              enrolledStudents.map((s, idx) => (
                                <tr
                                  key={s.id}
                                  className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}
                                >
                                  <td className="px-6 py-8 font-bold text-slate-500">{idx + 1}</td>
                                  <td className="px-10 py-8">
                                    <div className="flex items-center gap-4">
                                      <div
                                        className="size-12 rounded-2xl bg-slate-800 bg-cover"
                                        style={{
                                          backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${s.name}')`,
                                        }}
                                      ></div>
                                      <div>
                                        <p
                                          className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                        >
                                          {s.name}
                                        </p>
                                        <p className="text-[10px] font-bold text-slate-500 uppercase">
                                          {s.prfId}
                                        </p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-10 py-8">
                                    <p
                                      className={`text-xs font-bold ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}
                                    >
                                      {s.specialization}
                                    </p>
                                    <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                                      Sem {s.semester}
                                    </p>
                                  </td>
                                  <td className="px-10 py-8 text-right">
                                    <div className="space-y-2">
                                      <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-wide border border-emerald-500/20 inline-block">
                                        Active
                                      </span>
                                      {(() => {
                                        const lockedAttempts = courseAssessments
                                          .map((assessment) => {
                                            const sub = submissions[`${assessment.id}_${s.id}`];
                                            if (!sub) return null;
                                            const isLocked =
                                              (sub.attempts ?? 0) >= 1 ||
                                              sub.status === 'submitted' ||
                                              sub.status === 'graded';
                                            if (!isLocked) return null;
                                            return { assessment, sub };
                                          })
                                          .filter(Boolean) as {
                                          assessment: Assessment;
                                          sub: any;
                                        }[];

                                        if (lockedAttempts.length === 0) return null;
                                        return (
                                          <span
                                            className={`px-3 py-1 rounded-full text-[9px] font-semibold uppercase tracking-wide border inline-block ${isDarkMode ? 'bg-amber-500/10 border-amber-400/30 text-amber-300' : 'bg-amber-50 border-amber-300 text-amber-700'}`}
                                          >
                                            {lockedAttempts.length} Reopenable
                                          </span>
                                        );
                                      })()}
                                    </div>
                                  </td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {activeSubTab === 'reports' && (
                  <div
                    className={`rounded-[2.5rem] overflow-hidden border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xl'}`}
                  >
                    <div
                      className={`border-b p-4 lg:p-6 ${isDarkMode ? 'border-slate-800' : 'border-slate-100 bg-white/40'}`}
                    >
                      <div className="flex items-start justify-between gap-3 sm:items-center">
                        <div className="min-w-0 flex-1">
                          <h3
                            className={`font-black text-lg md:text-xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                          >
                            Scores
                          </h3>
                          <p
                            className={`mt-1 text-[9px] font-semibold uppercase tracking-wide text-slate-500 md:text-[10px] ${isPhone ? 'hidden' : 'block'}`}
                          >
                            CIE Performance Summary
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center justify-end gap-2 sm:gap-2.5">
                          <div
                            className={`inline-flex w-fit items-center rounded-2xl border p-1 ${isDarkMode ? 'border-slate-700 bg-slate-900/80' : 'border-slate-200 bg-slate-100/90'}`}
                            role="tablist"
                            aria-label="Report view switcher"
                          >
                            {[
                              {
                                id: 'student',
                                label: 'Student Wise',
                                icon: 'badge',
                              },
                              {
                                id: 'component',
                                label: 'Component Wise',
                                icon: 'dashboard_2',
                              },
                            ].map((option) => {
                              const isActive = reportView === option.id;

                              return (
                                <button
                                  key={option.id}
                                  type="button"
                                  role="tab"
                                  aria-selected={isActive}
                                  aria-label={option.label}
                                  title={option.label}
                                  onClick={() =>
                                    setReportView(option.id as 'student' | 'component')
                                  }
                                  className={`rounded-[1rem] font-black uppercase transition-all ${
                                    isPhone
                                      ? 'flex size-9 items-center justify-center'
                                      : 'px-3 py-1.5 text-[10px] tracking-[0.18em] md:px-4 md:py-2 md:text-[11px]'
                                  } ${
                                    isActive
                                      ? isDarkMode
                                        ? 'bg-white text-slate-900 shadow-lg'
                                        : 'bg-slate-900 text-white shadow-lg'
                                      : isDarkMode
                                        ? 'text-slate-300 hover:bg-slate-800/80'
                                        : 'text-slate-500 hover:bg-white'
                                  }`}
                                >
                                  {isPhone ? (
                                    <span className="material-symbols-outlined text-[18px] leading-none">
                                      {option.icon}
                                    </span>
                                  ) : (
                                    option.label
                                  )}
                                </button>
                              );
                            })}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              onClick={handleExportXLSX}
                              className={`flex items-center justify-center rounded-xl transition-colors ${
                                isMobile
                                  ? 'gap-1 px-2.5 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100'
                                  : 'gap-2 px-4 py-2 bg-blue-50 text-blue-600 hover:bg-blue-100'
                              }`}
                              title="Download XLSX spreadsheet"
                              aria-label="Download XLSX"
                            >
                              <span className="material-symbols-outlined text-lg leading-none">
                                table_chart
                              </span>
                              {isMobile ? (
                                <span className="text-[10px] font-black uppercase tracking-wide">
                                  {isPhone ? '.xlsx' : 'Download .xlsx'}
                                </span>
                              ) : (
                                <span className="text-sm font-bold">Export XLSX</span>
                              )}
                            </button>
                            <button
                              onClick={handleExportCSV}
                              className={`flex items-center justify-center rounded-xl transition-colors ${
                                isMobile
                                  ? 'gap-1 px-2.5 py-2 bg-orange-50 text-orange-600 hover:bg-orange-100'
                                  : 'gap-2 px-4 py-2 bg-orange-50 text-orange-600 hover:bg-orange-100'
                              }`}
                              title="Download CSV spreadsheet"
                              aria-label="Download CSV"
                            >
                              <span className="material-symbols-outlined text-lg leading-none">
                                description
                              </span>
                              {isMobile ? (
                                <span className="text-[10px] font-black uppercase tracking-wide">
                                  {isPhone ? '.csv' : 'Download .csv'}
                                </span>
                              ) : (
                                <span className="text-sm font-bold">Export CSV</span>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                    {isMobile ? (
                      <div
                        className={`flex flex-col p-4 space-y-4 ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}
                      >
                        {sortedStudents.length === 0 ? (
                          <div className="text-center text-slate-500 italic p-6">
                            No records found.
                          </div>
                        ) : reportView === 'student' ? (
                          studentReportCards.map(({ student, cieTotal, components }, idx) => {
                            const totalDisplay = `${cieTotal.toFixed(1)}/${totalSubjectMarks.toFixed(1)}`;

                            return (
                              <div
                                key={student.id}
                                className={`p-4 rounded-xl border ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} shadow-sm`}
                              >
                                <div className="flex justify-between items-start mb-3 border-b pb-3 border-slate-200 dark:border-slate-800">
                                  <div className="flex flex-col">
                                    <span
                                      className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                    >
                                      {idx + 1}. {student.name}
                                    </span>
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                                      {student.prfId}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 ml-2">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                      Internal Score
                                    </p>
                                    <p className="text-lg font-black text-primary leading-none mt-1">
                                      {totalDisplay}
                                    </p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {components.map(({ assessment, label, mark, isOverflow }) => (
                                    <div
                                      key={assessment.id}
                                      className={`p-2 rounded-lg border flex justify-between items-center ${
                                        isOverflow
                                          ? 'bg-red-50 border-red-300'
                                          : isDarkMode
                                            ? 'bg-slate-900 border-slate-800'
                                            : 'bg-slate-50 border-slate-100'
                                      }`}
                                      title={
                                        isOverflow
                                          ? `Warning: score ${mark.score} exceeds max ${assessment.maxScore}`
                                          : undefined
                                      }
                                    >
                                      <span
                                        className="text-[9px] font-bold text-slate-500 uppercase truncate pr-2 flex-1"
                                        title={label}
                                      >
                                        {label}
                                      </span>
                                      <span
                                        className={`text-xs font-black ${
                                          isOverflow
                                            ? 'text-red-600'
                                            : isDarkMode
                                              ? 'text-slate-200'
                                              : 'text-slate-700'
                                        }`}
                                      >
                                        {mark
                                          ? `${mark.score}/${assessment.maxScore}`
                                          : `-/${assessment.maxScore}`}
                                        {isOverflow && (
                                          <span className="ml-1 text-red-500 text-[8px]">!</span>
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          componentReportCards.map(({ assessment, label, studentMarks }) => (
                            <div
                              key={assessment.id}
                              className={`rounded-xl border p-3 ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} shadow-sm`}
                            >
                              <div className="mb-3 border-b border-slate-200 pb-2 dark:border-slate-800">
                                <h4
                                  className={`text-sm font-black leading-tight ${isDarkMode ? 'text-emerald-300' : 'text-emerald-700'}`}
                                  title={label}
                                >
                                  {label}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5">
                                {studentMarks.map(({ student, mark, isOverflow }, idx) => (
                                  <div
                                    key={student.id}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                                      isOverflow
                                        ? 'border-red-300 bg-red-50'
                                        : isDarkMode
                                          ? 'border-slate-800 bg-slate-900'
                                          : 'border-slate-200 bg-slate-50'
                                    }`}
                                    title={
                                      isOverflow
                                        ? `Warning: score ${mark.score} exceeds max ${assessment.maxScore}`
                                        : undefined
                                    }
                                  >
                                    <div className="min-w-0 flex-1">
                                      <p
                                        className={`truncate text-[11px] font-bold leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                        title={`${student.name} (${student.prfId})`}
                                      >
                                        {idx + 1}. {student.name}
                                      </p>
                                    </div>
                                    <span
                                      className={`shrink-0 text-[11px] font-black ${
                                        isOverflow
                                          ? 'text-red-600'
                                          : isDarkMode
                                            ? 'text-slate-100'
                                            : 'text-slate-800'
                                      }`}
                                    >
                                      {mark
                                        ? `${mark.score}/${assessment.maxScore}`
                                        : `-/${assessment.maxScore}`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div
                        className={`grid grid-cols-1 gap-4 p-6 ${reportView === 'component' ? 'md:grid-cols-2 xl:grid-cols-3' : 'md:grid-cols-2 lg:grid-cols-3'} ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}
                      >
                        {sortedStudents.length === 0 ? (
                          <div className="col-span-full text-center text-slate-500 italic p-6">
                            No records found.
                          </div>
                        ) : reportView === 'student' ? (
                          studentReportCards.map(({ student, cieTotal, components }, idx) => {
                            const totalDisplay = `${cieTotal.toFixed(1)}/${totalSubjectMarks.toFixed(1)}`;

                            return (
                              <div
                                key={student.id}
                                className={`p-4 rounded-xl border ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} shadow-sm`}
                              >
                                <div className="flex justify-between items-start mb-3 border-b pb-3 border-slate-200 dark:border-slate-800">
                                  <div className="flex flex-col">
                                    <span
                                      className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                    >
                                      {idx + 1}. {student.name}
                                    </span>
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                                      {student.prfId}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 ml-2">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                      Internal Score
                                    </p>
                                    <p className="text-lg font-black text-primary leading-none mt-1">
                                      {totalDisplay}
                                    </p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {components.map(({ assessment, label, mark, isOverflow }) => (
                                    <div
                                      key={assessment.id}
                                      className={`p-2 rounded-lg border flex justify-between items-center ${
                                        isOverflow
                                          ? 'bg-red-50 border-red-300'
                                          : isDarkMode
                                            ? 'bg-slate-900 border-slate-800'
                                            : 'bg-slate-50 border-slate-100'
                                      }`}
                                      title={
                                        isOverflow
                                          ? `Warning: score ${mark.score} exceeds max ${assessment.maxScore}`
                                          : undefined
                                      }
                                    >
                                      <span
                                        className="text-[9px] font-bold text-slate-500 uppercase truncate pr-2 flex-1"
                                        title={label}
                                      >
                                        {label}
                                      </span>
                                      <span
                                        className={`text-xs font-black ${
                                          isOverflow
                                            ? 'text-red-600'
                                            : isDarkMode
                                              ? 'text-slate-200'
                                              : 'text-slate-700'
                                        }`}
                                      >
                                        {mark
                                          ? `${mark.score}/${assessment.maxScore}`
                                          : `-/${assessment.maxScore}`}
                                        {isOverflow && (
                                          <span className="ml-1 text-red-500 text-[8px]">!</span>
                                        )}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          componentReportCards.map(({ assessment, label, studentMarks }) => (
                            <div
                              key={assessment.id}
                              className={`rounded-xl border p-3 ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} shadow-sm`}
                            >
                              <div className="mb-3 border-b border-slate-200 pb-2 dark:border-slate-800">
                                <h4
                                  className={`truncate text-sm font-black leading-tight ${isDarkMode ? 'text-emerald-300' : 'text-emerald-700'}`}
                                  title={label}
                                >
                                  {label}
                                </h4>
                              </div>
                              <div className="grid grid-cols-1 gap-1.5 xl:grid-cols-2">
                                {studentMarks.map(({ student, mark, isOverflow }, idx) => (
                                  <div
                                    key={student.id}
                                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                                      isOverflow
                                        ? 'bg-red-50 border-red-300'
                                        : isDarkMode
                                          ? 'bg-slate-900 border-slate-800'
                                          : 'bg-slate-50 border-slate-100'
                                    }`}
                                    title={
                                      isOverflow
                                        ? `Warning: score ${mark.score} exceeds max ${assessment.maxScore}`
                                        : undefined
                                    }
                                  >
                                    <div className="min-w-0 flex-1 pr-2">
                                      <p
                                        className={`truncate text-[11px] font-bold leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                        title={`${student.name} (${student.prfId})`}
                                      >
                                        {idx + 1}. {student.name}
                                      </p>
                                    </div>
                                    <span
                                      className={`shrink-0 text-[11px] font-black ${
                                        isOverflow
                                          ? 'text-red-600'
                                          : isDarkMode
                                            ? 'text-slate-100'
                                            : 'text-slate-800'
                                      }`}
                                    >
                                      {mark
                                        ? `${mark.score}/${assessment.maxScore}`
                                        : `-/${assessment.maxScore}`}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};

export default FacultyPortal;
