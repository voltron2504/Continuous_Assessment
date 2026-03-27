import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Assessment, Question, AssessmentTemplate } from '../../../shared/types/types';
import AssessmentWizard from '../components/AssessmentWizard';
import DocumentGrader from '../components/DocumentGrader';
import { generateStudentEvaluationReport } from '../../../shared/utils/excelGenerator';
import { calculateStudentCieTotal } from '../../../shared/utils/markCalculations';
import { useAppContext } from '../../../shared/context/AppContext';
import { useDeviceType } from '../../../shared/hooks/useDeviceType';
import { toastError, toastSuccess } from '../../../shared/utils/toast';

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
  } = useAppContext();

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'assessments' | 'students' | 'reports'>(
    'assessments',
  );
  const [showWizard, setShowWizard] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [gradingState, setGradingState] = useState<{ aId: string; sId: string } | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Session & Semester Switch (mirrors Admin portal logic)
  const [viewFilter, setViewFilter] = useState({
    type: 'Even' as 'All' | 'Odd' | 'Even',
    session: settings?.academicSession || '2025-26',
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

  // Only show courses assigned to this faculty member, filtered by session & semester
  const myCourses = courses.filter((c) => {
    if (c.facultyId !== user.id) return false;
    if (viewFilter.session !== 'All' && c.year && c.year !== viewFilter.session) return false;
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(c.semester);
    if (isNaN(sem)) return true;
    return viewFilter.type === 'Odd' ? sem % 2 !== 0 : sem % 2 === 0;
  });

  // Use full courses list to resolve the active course � prevents losing the course view
  // if there's any facultyId data inconsistency after the user has already navigated in
  const activeCourse = courses.find((c) => c.id === activeCourseId);
  const courseAssessments = assessments.filter((a) => {
    if (a.courseId !== activeCourseId) return false;
    // Session filter: legacy assessments without session pass through
    if (viewFilter.session !== 'All' && a.session && a.session !== viewFilter.session) return false;
    return true;
  });
  // Students belong to a course by program + semester only.
  // Their user.year is their enrollment batch, not the running global session.
  const enrolledStudents = students.filter(
    (s) => s.programId === activeCourse?.programId && s.semester === activeCourse?.semester,
  );

  // Find Program Name
  // Sort students for the report
  const _sortedStudents = [...enrolledStudents].sort((a, b) => a.prfId.localeCompare(b.prfId));

  // Calculate component columns for the report
  const componentCols = courseAssessments.map((a) => ({
    id: a.id,
    header: `${a.type} (${a.maxScore})`,
    maxScore: a.maxScore,
  }));
  const _totalMaxMarks = componentCols.reduce((sum, c) => sum + c.maxScore, 0);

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
          ? `${assessment.title} is now published for students.`
          : `${assessment.title} has been unpublished.`,
      );
    } catch {
      toastError('Failed to update publish status. Please try again.');
    }
  };

  const handleSaveAssessment = (a: Assessment, q: Question[]) => {
    // Duplicate check: One component type can be generated only once per subject per session
    const isDuplicate = courseAssessments.some(
      (existing) =>
        existing.type === a.type && existing.id !== a.id && existing.session === a.session,
    );

    if (isDuplicate) {
      toastError(
        `A ${a.type} component already exists for this subject. Please edit the existing one or choose a different type.`,
      );
      return;
    }

    if (editingAssessment) {
      onUpdateAssessment(a, q);
    } else {
      onAddAssessment(a, q);
    }
    setShowWizard(false);
    setEditingAssessment(null);
  };

  const handleCancelWizard = () => {
    setShowWizard(false);
    setEditingAssessment(null);
  };

  // --- Excel Export Logic ---
  const handleExportXLS = () => {
    if (!activeCourse) return;
    generateStudentEvaluationReport(
      activeCourse,
      user.name,
      enrolledStudents,
      courseAssessments,
      marks,
      programs,
      settings,
    );
  };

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
        onExit={() => navigate(`/faculty/course/${activeCourseId}/assessments`)}
      />
    );
  }

  return (
    <div
      className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-700'}`}
    >
      {/* Hidden Export Table */}

      <div className="flex h-screen overflow-hidden">
        {/* Mobile Sidebar Overlay */}
        <div
          className={`fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
          onClick={() => setIsMobileMenuOpen(false)}
        />

        <aside
          className={`fixed lg:sticky top-0 left-0 z-[70] w-24 h-full flex flex-col justify-between py-8 border-r transition-all duration-300 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${isDarkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white border-slate-200'}`}
        >
          <div className="flex flex-col gap-10 items-center">
            <div className="bg-primary/20 p-3 rounded-2xl border border-primary/20 shadow-sm shadow-primary/20">
              <span className="material-symbols-outlined text-primary text-2xl font-bold">
                school
              </span>
            </div>

            <nav className="flex flex-col gap-4 w-full px-4">
              <button
                onClick={() => {
                  navigate('/faculty');
                  setIsMobileMenuOpen(false);
                }}
                className={`size-14 mx-auto rounded-2xl flex items-center justify-center transition-all group relative ${!activeCourseId ? (isDarkMode ? 'bg-white/10 text-white' : 'bg-slate-900 text-white shadow-lg') : isDarkMode ? 'text-slate-500 hover:bg-white/5 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                title="Dashboard"
              >
                <span className="material-symbols-outlined text-2xl">grid_view</span>
              </button>

              <button
                onClick={onToggleTheme}
                className={`size-14 mx-auto rounded-2xl flex items-center justify-center transition-all group relative ${isDarkMode ? 'text-slate-500 hover:bg-white/5 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
              >
                <span className="material-symbols-outlined text-2xl">
                  {isDarkMode ? 'light_mode' : 'dark_mode'}
                </span>
              </button>

              <button
                onClick={onLogout}
                className="size-14 mx-auto rounded-2xl flex items-center justify-center text-glass-rose hover:bg-glass-rose/10 transition-all font-bold border border-transparent hover:border-glass-rose/20 group relative"
                title="Sign Out"
              >
                <span className="material-symbols-outlined text-2xl">logout</span>
              </button>
            </nav>
          </div>
          <div
            className={`pt-6 border-t mx-4 flex justify-center ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}
          >
            <div
              className="size-10 rounded-xl border-2 border-primary/20 shadow-md bg-cover bg-center cursor-help"
              title={user.name}
              style={{
                backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')`,
              }}
            ></div>
          </div>
        </aside>

        <main
          className={`flex-1 overflow-y-auto transition-colors duration-300 ${isDarkMode ? 'bg-slate-900' : 'bg-slate-50'}`}
        >
          <header
            className={`sticky top-0 z-10 px-6 lg:px-10 py-6 backdrop-blur-xl border-b flex flex-col md:flex-row items-center justify-between transition-colors duration-300 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}
          >
            <div className="flex items-center gap-4 w-full md:w-auto">
              <button
                onClick={() => setIsMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
              >
                <span className="material-symbols-outlined">menu</span>
              </button>
              {activeCourse && (
                <button
                  onClick={() => navigate('/faculty')}
                  className={`hidden lg:flex items-center gap-2 mr-4 ${isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'} transition-colors`}
                >
                  <span className="material-symbols-outlined">arrow_back</span>
                </button>
              )}
              <div className="flex flex-col">
                <h2
                  className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                >
                  {activeCourse ? activeCourse.title : 'Subject Selection'}
                </h2>
                {activeCourse && (
                  <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1">
                    {activeCourse.code} ? CIE Management
                  </p>
                )}
              </div>
            </div>
            {activeCourse && (
              <div
                className={`flex mt-4 md:mt-0 p-1.5 rounded-2xl border transition-colors ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-200/50 border-slate-200'}`}
              >
                {['assessments', 'students', 'reports'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => navigate(`/faculty/course/${activeCourseId}/${tab}`)}
                    className={`px-5 py-2 rounded-xl text-[10px] font-semibold uppercase tracking-wide transition-all ${activeSubTab === tab ? (isDarkMode ? 'bg-white text-slate-900' : 'bg-white text-slate-900 shadow-md') : 'text-slate-500 hover:text-primary'}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </header>

          <div className="w-full px-6 lg:px-10 py-10">
            {!activeCourse ? (
              <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex flex-col md:flex-row justify-between items-center bg-white dark:bg-slate-950/60 p-6 md:px-10 rounded-[2.5rem] border border-slate-100 dark:border-slate-800 shadow-sm">
                  <div className="flex items-center gap-4">
                    <div className="size-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                      <span className="material-symbols-outlined text-2xl">book_4</span>
                    </div>
                    <div>
                      <h3
                        className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                      >
                        My Academic Load
                      </h3>
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mt-0.5">
                        Assigned subjects for current semester
                      </p>
                    </div>
                  </div>
                  <select
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
                    value={`${viewFilter.type}|${viewFilter.session}`}
                    onChange={(e) => {
                      const [type, session] = e.target.value.split('|');
                      setViewFilter({ type, session });
                    }}
                  >
                    {(() => {
                      const currentYear = new Date().getFullYear();
                      const currentMonth = new Date().getMonth();
                      const startYear = 2025;
                      const endYear = currentMonth >= 6 ? currentYear + 1 : currentYear;
                      const sessions: string[] = [];
                      for (let y = startYear; y <= endYear; y++) {
                        sessions.push(`${y}-${(y + 1).toString().slice(-2)}`);
                      }
                      const allSessions = [
                        ...new Set([
                          ...sessions,
                          ...students.map((s) => {
                            if (s.year && /^\d{4}$/.test(s.year))
                              return `${s.year}-${(parseInt(s.year) + 1).toString().slice(-2)}`;
                            return s.year;
                          }),
                        ]),
                      ].filter((s) => s && /^\d{4}-\d{2}$/.test(s) && s >= '2025-26');
                      allSessions.sort();
                      return allSessions.map((sess) => (
                        <React.Fragment key={sess}>
                          <option value={`Odd|${sess}`}>Odd Sem ({sess})</option>
                          <option value={`Even|${sess}`}>Even Sem ({sess})</option>
                        </React.Fragment>
                      ));
                    })()}
                    <option value="All|All">Full History</option>
                  </select>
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
                      const courseEnrolledStudents = students.filter(
                        (s) => s.programId === course.programId && s.semester === course.semester,
                      );
                      const course_assessments = assessments.filter(
                        (a) => a.courseId === course.id,
                      );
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
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[8px] font-semibold uppercase tracking-wider text-primary px-2 py-0.5 rounded-md bg-primary/5 border border-primary/10">
                                    Sem {course.semester}
                                  </span>
                                  <span
                                    className={`text-[8px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
                                  >
                                    {course.code}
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
                          Configure tests and evaluation units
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
                          />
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
                            const isFullyGraded = enrolledStudents.length > 0 && enrolledStudents.every((s) => marks[`${a.id}_${s.id}`]?.isFinalized);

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
                                        {a.title}
                                      </p>
                                      {isFullyGraded && (
                                        <span className="material-symbols-outlined text-green-500 text-sm">
                                          verified
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wide mt-1">
                                      {a.type}
                                    </p>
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
                                      a.published
                                        ? 'Unpublish for students'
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
                                    className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                                    title="Edit"
                                  >
                                    <span className="material-symbols-outlined text-[18px]">
                                      edit
                                    </span>
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (
                                        window.confirm(
                                          'Delete this assessment? All associated submissions and marks will also be removed.',
                                        )
                                      ) {
                                        onDeleteAssessment(a.id);
                                      }
                                    }}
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
                                const isFullyGraded = enrolledStudents.length > 0 && enrolledStudents.every((s) => marks[`${a.id}_${s.id}`]?.isFinalized);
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
                                          {a.title}
                                        </p>
                                        {isFullyGraded && (
                                          <span className="material-symbols-outlined text-green-500 text-sm">
                                            verified
                                          </span>
                                        )}
                                      </div>
                                      <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wide mt-0.5">
                                        {a.type}
                                      </p>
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
                                              ? 'Unpublish for students'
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
                                          onClick={() => {
                                            if (
                                              window.confirm(
                                                'Delete this assessment? All associated submissions and marks will also be removed.',
                                              )
                                            ) {
                                              onDeleteAssessment(a.id);
                                            }
                                          }}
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
                      className={`p-10 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100 bg-white/40'}`}
                    >
                      <div className="flex flex-col">
                        <h3
                          className={`font-black text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          Score Consolidation
                        </h3>
                        <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide mt-1">
                          Cross-unit CIE Performance Summary
                        </p>
                      </div>
                      <button
                        onClick={handleExportXLS}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors"
                      >
                        <span className="material-symbols-outlined text-lg">grid_on</span>
                        <span className="text-sm font-bold">Export XLS</span>
                      </button>
                    </div>
                    {isMobile ? (
                      <div
                        className={`flex flex-col p-4 space-y-4 ${isDarkMode ? 'bg-slate-900/50' : 'bg-slate-50'}`}
                      >
                        {enrolledStudents.length === 0 ? (
                          <div className="text-center text-slate-500 italic p-6">
                            No records found.
                          </div>
                        ) : (
                          enrolledStudents.map((s, idx) => {
                            const cieTotal = calculateStudentCieTotal(
                              courseAssessments,
                              s.id,
                              marks,
                              false,
                            );
                            return (
                              <div
                                key={s.id}
                                className={`p-4 rounded-xl border ${isDarkMode ? 'border-slate-800 bg-slate-950/50' : 'border-slate-200 bg-white'} shadow-sm`}
                              >
                                <div className="flex justify-between items-start mb-3 border-b pb-3 border-slate-200 dark:border-slate-800">
                                  <div className="flex flex-col">
                                    <span
                                      className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                    >
                                      {idx + 1}. {s.name}
                                    </span>
                                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mt-1">
                                      {s.prfId}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 ml-2">
                                    <p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                      Score
                                    </p>
                                    <p className="text-lg font-black text-primary leading-none mt-1">
                                      {cieTotal.toFixed(1)}
                                    </p>
                                  </div>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  {courseAssessments.map((a) => {
                                    const mark = marks[`${a.id}_${s.id}`];
                                    const isOverflow = mark != null && mark.score > a.maxScore;
                                    return (
                                      <div
                                        key={a.id}
                                        className={`p-2 rounded-lg border flex justify-between items-center ${
                                          isOverflow
                                            ? 'bg-red-50 border-red-300'
                                            : isDarkMode
                                              ? 'bg-slate-900 border-slate-800'
                                              : 'bg-slate-50 border-slate-100'
                                        }`}
                                        title={
                                          isOverflow
                                            ? `Warning: score ${mark.score} exceeds max ${a.maxScore}`
                                            : undefined
                                        }
                                      >
                                        <span
                                          className="text-[9px] font-bold text-slate-500 uppercase truncate pr-2 flex-1"
                                          title={a.title}
                                        >
                                          {a.type}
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
                                          {mark ? mark.score : '-'}
                                          {isOverflow && (
                                            <span className="ml-1 text-red-500 text-[8px]">⚠</span>
                                          )}
                                        </span>
                                      </div>
                                    );
                                  })}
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
                              className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50 text-slate-400 border-slate-100'}`}
                            >
                              <th className="px-6 py-8 w-16">Sr. No.</th>
                              <th className="px-10 py-8">Candidate Profile</th>
                              {courseAssessments.map((a) => (
                                <th key={a.id} className="px-6 py-8">
                                  {a.title} ({a.weightage}%)
                                </th>
                              ))}
                              <th className="px-10 py-8 text-right">Internal Score</th>
                            </tr>
                          </thead>
                          <tbody
                            className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}
                          >
                            {enrolledStudents.map((s, idx) => {
                              const cieTotal = calculateStudentCieTotal(
                                courseAssessments,
                                s.id,
                                marks,
                                false,
                              );
                              return (
                                <tr
                                  key={s.id}
                                  className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}
                                >
                                  <td className="px-6 py-8 font-bold text-slate-500">{idx + 1}</td>
                                  <td className="px-10 py-8">
                                    <div className="flex items-center gap-4">
                                      <div
                                        className="size-10 rounded-xl bg-slate-800 shrink-0"
                                        style={{
                                          backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${s.name}')`,
                                          backgroundSize: 'cover',
                                        }}
                                      ></div>
                                      <div>
                                        <p
                                          className={`text-sm font-black whitespace-nowrap ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                        >
                                          {s.name}
                                        </p>
                                        <p className="text-[10px] font-bold text-slate-500 uppercase whitespace-nowrap mt-0.5">
                                          {s.prfId}
                                        </p>
                                      </div>
                                    </div>
                                  </td>
                                  {courseAssessments.map((a) => {
                                    const mark = marks[`${a.id}_${s.id}`];
                                    const isOverflow = mark != null && mark.score > a.maxScore;
                                    return (
                                      <td
                                        key={a.id}
                                        className={`px-6 py-8 ${isOverflow ? 'bg-red-50/60' : ''}`}
                                        title={
                                          isOverflow
                                            ? `Warning: score ${mark.score} exceeds max ${a.maxScore}`
                                            : undefined
                                        }
                                      >
                                        <div className="flex flex-col">
                                          <span
                                            className={`text-sm font-black ${
                                              isOverflow
                                                ? 'text-red-600'
                                                : isDarkMode
                                                  ? 'text-slate-200'
                                                  : 'text-slate-700'
                                            }`}
                                          >
                                            {mark ? mark.score : '-'}
                                            {isOverflow && (
                                              <span
                                                className="ml-1 text-[10px] text-red-500"
                                                title={`Exceeds max (${a.maxScore})`}
                                              >
                                                ⚠
                                              </span>
                                            )}
                                          </span>
                                          {isOverflow && (
                                            <span className="text-[8px] font-bold text-red-500 uppercase tracking-wide mt-0.5">
                                              Max: {a.maxScore}
                                            </span>
                                          )}
                                        </div>
                                      </td>
                                    );
                                  })}
                                  <td className="px-10 py-8 text-2xl text-right font-black text-primary">
                                    {cieTotal.toFixed(1)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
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
