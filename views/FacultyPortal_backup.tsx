import React, { useState } from 'react';
import { Course, Faculty, Assessment, Question, Submission, Mark, Student, UniversitySettings, AssessmentTemplate, Program } from '../types';
import AssessmentWizard from '../components/AssessmentWizard';
import DocumentGrader from '../components/DocumentGrader';
import { generateStudentEvaluationReport } from '../utils/excelGenerator';
import { useDeviceType } from '../hooks/useDeviceType';
import BottomNav from '../components/BottomNav';

interface FacultyPortalProps {
  user: Faculty;
  courses: Course[];
  assessments: Assessment[];
  questions: Record<string, Question[]>;
  students: Student[];
  marks: Record<string, Mark>;
  submissions: Record<string, Submission>;
  assessmentTemplates: AssessmentTemplate[];
  programs: Program[];
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onAddAssessment: (a: Assessment, q: Question[]) => void;
  onUpdateAssessment: (a: Assessment, q: Question[]) => void;
  onDeleteAssessment: (aId: string) => void;
  onDeleteSubmission: (submissionId: string) => void;
  onSaveMarks: (aId: string, sId: string, qMarks: Record<string, number>, total: number, isFinalized: boolean, answers?: Record<string, any>) => void;
  settings: UniversitySettings;
}

const FacultyPortal: React.FC<FacultyPortalProps> = ({
  user, courses, assessments, questions, students, marks, submissions, assessmentTemplates, programs, isDarkMode, onToggleTheme, onLogout, onAddAssessment, onUpdateAssessment, onDeleteAssessment, onDeleteSubmission, onSaveMarks, settings
}) => {

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'assessments' | 'students' | 'reports'>('assessments');
  const [showWizard, setShowWizard] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(null);
  const [gradingState, setGradingState] = useState<{ aId: string, sId: string } | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';
  const isDesktop = deviceType === 'desktop';

  const activeCourse = courses.find(c => c.id === activeCourseId);
  const courseAssessments = assessments.filter(a => a.courseId === activeCourseId);
  const enrolledStudents = students.filter(s => s.programId === activeCourse?.programId && s.semester === activeCourse?.semester);

  // Find Program Name
  const programName = activeCourse
    ? (programs.find(p => p.id === activeCourse.programId)?.name || activeCourse.programId)
    : '';

  // Sort students for the report
  const sortedStudents = [...enrolledStudents].sort((a, b) => a.prfId.localeCompare(b.prfId));

  // Calculate component columns for the report
  const componentCols = courseAssessments.map(a => ({
    id: a.id,
    header: `${a.type} (${a.maxScore})`,
    maxScore: a.maxScore
  }));
  const totalMaxMarks = componentCols.reduce((sum, c) => sum + c.maxScore, 0);

  const availableTemplates: AssessmentTemplate[] = (activeCourse?.evaluationScheme && activeCourse.evaluationScheme.length > 0)
    ? activeCourse.evaluationScheme.map(comp => ({
      id: comp.id,
      name: comp.name,
      defaultMaxScore: comp.maxMarks
    }))
    : assessmentTemplates;

  const handleEdit = (assessment: Assessment) => {
    setEditingAssessment(assessment);
    setShowWizard(true);
  };

  const handleSaveAssessment = (a: Assessment, q: Question[]) => {
    // Duplicate check: One component type can be generated only once per subject
    const isDuplicate = courseAssessments.some(existing =>
      existing.type === a.type && existing.id !== a.id
    );

    if (isDuplicate) {
      alert(`Error: A ${a.type} component already exists for this subject. Please edit the existing one or choose a different type.`);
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
    generateStudentEvaluationReport(activeCourse, user.name, enrolledStudents, courseAssessments, marks, programs, settings);
  };

  if (gradingState) {
    const assessment = assessments.find(a => a.id === gradingState.aId)!;
    const student = enrolledStudents.find(s => s.id === gradingState.sId)!;
    return (
      <DocumentGrader
        assessment={assessment}
        students={enrolledStudents}
        initialStudentIndex={enrolledStudents.findIndex(s => s.id === gradingState.sId)}
        course={activeCourse!}
        submissions={submissions}
        marks={marks}
        questions={questions[gradingState.aId] || []}
        settings={settings}
        onSaveMarks={onSaveMarks}
        onDeleteSubmission={onDeleteSubmission}
        onExit={() => setGradingState(null)}
      />
    );
  }

  return (
    <div className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-700'}`}>

      {/* Hidden Export Table */}


      <div className="flex h-screen overflow-hidden pb-16 md:pb-0">

        {/* Mobile Sidebar Overlay (Only on Desktop/Tablet if needed, or rely on BottomNav) */}
        {!isMobile && !isTablet && (
          <div
            className={`fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
            onClick={() => setIsMobileMenuOpen(false)}
          />
        )}

        {!isMobile && !isTablet && (
          <aside className={`fixed lg:sticky top-0 left-0 z-[70] w-24 h-full flex flex-col justify-between py-8 border-r transition-all duration-300 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${isDarkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white border-slate-200'}`}>
            <div className="flex flex-col gap-10 items-center">
              <div className="bg-primary/20 p-3 rounded-2xl border border-primary/20 shadow-sm shadow-primary/20">
                <span className="material-symbols-outlined text-primary text-2xl font-bold">school</span>
              </div>

              <nav className="flex flex-col gap-4 w-full px-4">
                <button
                  onClick={() => { setActiveCourseId(null); setIsMobileMenuOpen(false); }}
                  className={`size-14 mx-auto rounded-2xl flex items-center justify-center transition-all group relative ${!activeCourseId ? (isDarkMode ? 'bg-white/10 text-white' : 'bg-slate-900 text-white shadow-lg') : (isDarkMode ? 'text-slate-500 hover:bg-white/5 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700')}`}
                  title="Dashboard"
                >
                  <span className="material-symbols-outlined text-2xl">grid_view</span>

                </button>

                <button
                  onClick={onToggleTheme}
                  className={`size-14 mx-auto rounded-2xl flex items-center justify-center transition-all group relative ${isDarkMode ? 'text-slate-500 hover:bg-white/5 hover:text-white' : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'}`}
                  title={isDarkMode ? 'Light Mode' : 'Dark Mode'}
                >
                  <span className="material-symbols-outlined text-2xl">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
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
            <div className={`pt-6 border-t mx-4 flex justify-center ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="size-10 rounded-xl border-2 border-primary/20 shadow-md bg-cover bg-center cursor-help" title={user.name} style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')` }}></div>
            </div>
          </aside>
        )}

        <main className={`flex-1 overflow-y-auto transition-colors duration-300 ${isDarkMode ? 'bg-slate-900' : 'bg-slate-50'}`}>
          <header className={`sticky top-0 z-10 px-4 md:px-6 lg:px-10 py-4 md:py-6 backdrop-blur-xl border-b flex flex-col md:flex-row items-center justify-between transition-colors duration-300 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}>
            <div className="flex items-center gap-3 md:gap-4 w-full md:w-auto">
              {(!isMobile && !isTablet) && (
                <button
                  onClick={() => setIsMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <span className="material-symbols-outlined">menu</span>
                </button>
              )}
              {activeCourse && (
                <button
                  onClick={() => setActiveCourseId(null)}
                  className={`flex items-center gap-2 mr-2 md:mr-4 ${isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'} transition-colors`}>
                  <span className="material-symbols-outlined text-2xl md:text-3xl">arrow_back</span>
                </button>
              )}
              <div className="flex items-center justify-between w-full md:w-auto">
                <div className="flex flex-col">
                  <h2 className={`text-xl md:text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                    {activeCourse ? activeCourse.title : 'Subject Selection'}
                  </h2>
                  {activeCourse && <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1 truncate max-w-[200px] md:max-w-max">{activeCourse.code} • CIE Management</p>}
                </div>
                {(isMobile || isTablet) && isDarkMode && (
                  <div className="size-8 rounded-full border border-primary/20 shadow-sm bg-cover bg-center ml-2" style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')` }}></div>
                )}
                {(isMobile || isTablet) && !isDarkMode && (
                  <div className="size-8 rounded-full border border-primary/30 shadow-sm bg-cover bg-center ml-2" style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')` }}></div>
                )}
              </div>
            </div>
            {/* Navigation pill moved to bottom center */}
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
                      <h3 className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>My Academic Load</h3>
                      <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-0.5">Assigned subjects for current semester</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 3xl:grid-cols-6 gap-4 md:gap-6">
                  {courses.length === 0 ? (
                    <div className={`col-span-full py-32 flex flex-col items-center border-4 border-dashed rounded-[3rem] transition-colors ${isDarkMode ? 'bg-slate-950/20 border-slate-800' : 'bg-white border-slate-200'}`}>
                      <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">assignment_late</span>
                      <p className="text-slate-400 font-black uppercase text-xs tracking-[0.4em] text-center">Awaiting Assessment Assignments<br /><span className="text-[10px] lowercase tracking-normal text-slate-500">Coordinate with administration for subject mapping.</span></p>
                    </div>
                  ) : (
                    courses.map(course => {
                      const courseEnrolledStudents = students.filter(s => s.programId === course.programId && s.semester === course.semester);
                      const course_assessments = assessments.filter(a => a.courseId === course.id);
                      const totalExpectedMarks = course_assessments.length * courseEnrolledStudents.length;
                      let gradedCount = 0;
                      course_assessments.forEach(a => {
                        courseEnrolledStudents.forEach(s => {
                          if (marks[`${a.id}_${s.id}`]?.isFinalized) gradedCount++;
                        });
                      });
                      const dynamicProgress = totalExpectedMarks > 0 ? Math.round((gradedCount / totalExpectedMarks) * 100) : 0;

                      return (
                        <div
                          key={course.id}
                          onClick={() => setActiveCourseId(course.id)}
                          className={`cursor-pointer rounded-3xl p-6 flex flex-col justify-between hover:translate-y-[-2px] hover:shadow-xl transition-all border group relative overflow-hidden ${isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:border-primary/40' : 'bg-white border-slate-200 hover:border-primary/40 shadow-sm'}`}
                        >
                          <div className="relative z-10">
                            <div className="flex justify-between items-start mb-6">
                              <div className="flex flex-col gap-1.5 flex-1 pr-4">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[8px] font-black uppercase tracking-wider text-primary px-2 py-0.5 rounded-md bg-primary/5 border border-primary/10">Sem {course.semester}</span>
                                  <span className={`text-[8px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>{course.code}</span>
                                </div>
                                <h4 className={`text-base font-black leading-tight mt-1 line-clamp-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{course.title}</h4>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3 mt-4 border-t border-slate-100 dark:border-slate-800/50 pt-4">
                              <div className="flex flex-col">
                                <span className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{courseEnrolledStudents.length}</span>
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-tight">Strength</span>
                              </div>
                              <div className="flex flex-col items-end">
                                <span className={`text-sm font-black ${dynamicProgress === 100 ? 'text-emerald-500' : (isDarkMode ? 'text-white' : 'text-slate-900')}`}>{dynamicProgress}%</span>
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-tight">Grading</span>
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
                        <h3 className={`text-2xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Assessment Components</h3>
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Configure tests and evaluation units</p>
                      </div>
                      <button onClick={() => { setEditingAssessment(null); setShowWizard(true); }} className="bg-primary text-slate-900 px-8 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:scale-[1.02] active:scale-95 transition-all w-full md:w-auto">+ New Component</button>
                    </div>
                    {showWizard && (
                      <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
                        <div className="w-full max-w-[1700px] max-h-[90vh] overflow-y-auto custom-scrollbar rounded-[2.5rem]">
                          <AssessmentWizard assessmentTemplates={availableTemplates} courseId={activeCourseId!} onCancel={handleCancelWizard} onSave={handleSaveAssessment} assessmentToEdit={editingAssessment} questionsForAssessment={editingAssessment ? questions[editingAssessment.id] : undefined} defaultSubjectMaxScore={activeCourse?.ciaMaxMarks || 40} />
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
                      {courseAssessments.length === 0 ? (
                        <div className={`col-span-2 py-32 flex flex-col items-center border-4 border-dashed rounded-[3rem] ${isDarkMode ? 'bg-slate-950/20 border-slate-800' : 'bg-white border-slate-200'}`}>
                          <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">analytics</span>
                          <p className="text-slate-400 font-black uppercase text-[10px] tracking-[0.3em]">Ready for Assessment Setup</p>
                        </div>
                      ) : (
                        courseAssessments.map(a => (
                          <div key={a.id} className={`p-5 md:p-8 rounded-[1.5rem] md:rounded-[2rem] border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                            <div className="flex flex-col md:flex-row justify-between items-start mb-6 md:mb-8 gap-4 md:gap-0">
                              <div>
                                <h4 className={`font-black text-xl md:text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{a.title}</h4>
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-2">Max {a.maxScore} Marks • {a.type}</p>
                                {a.deadline && (
                                  <p className={`text-[10px] font-bold mt-2 flex items-center gap-1 ${new Date(a.deadline) < new Date() ? 'text-red-500' : 'text-amber-500'
                                    }`}>
                                    <span className="material-symbols-outlined text-sm">{new Date(a.deadline) < new Date() ? 'event_busy' : 'schedule'}</span>
                                    {new Date(a.deadline) < new Date() ? 'Deadline Passed: ' : 'Deadline: '}
                                    {new Date(a.deadline).toLocaleDateString()} {new Date(a.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center w-full md:w-auto gap-2">
                                <button
                                  onClick={() => setGradingState({ aId: a.id, sId: enrolledStudents[0]?.id })}
                                  className={`flex-1 md:flex-none px-4 h-12 md:h-14 rounded-xl md:rounded-2xl flex items-center justify-center font-black text-[10px] uppercase tracking-widest transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'}`}
                                >
                                  Evaluator
                                </button>
                                <button onClick={() => handleEdit(a)} className={`size-12 md:size-14 shrink-0 rounded-xl md:rounded-2xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-500 hover:bg-slate-700' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}`}>
                                  <span className="material-symbols-outlined text-xl md:text-2xl">edit</span>
                                </button>
                                <button
                                  onClick={() => {
                                    if (window.confirm("Are you sure you want to delete this assessment? This action cannot be undone and will delete all associated submissions and marks.")) {
                                      onDeleteAssessment(a.id);
                                    }
                                  }}
                                  className={`size-14 rounded-2xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' : 'bg-red-100 text-red-500 hover:bg-red-200'}`}
                                >
                                  <span className="material-symbols-outlined text-2xl">delete</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}

                {activeSubTab === 'students' && (
                  <div className={`rounded-[2.5rem] overflow-hidden border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xl'}`}>
                    <div className={`p-10 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100 bg-white/40'}`}>
                      <div className="flex flex-col">
                        <h3 className={`font-black text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Enrolled Roster</h3>
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Total {enrolledStudents.length} Students</p>
                      </div>
                    </div>
                    {isMobile || isTablet ? (
                      <div className="flex flex-col p-4 md:p-6 gap-3">
                        {enrolledStudents.length === 0 ? (
                          <div className="p-8 text-center text-slate-500 italic rounded-2xl border border-slate-100 dark:border-slate-800">No students enrolled.</div>
                        ) : (
                          enrolledStudents.map((s, idx) => (
                            <div key={s.id} className={`p-4 rounded-[1.5rem] flex items-center justify-between border ${isDarkMode ? 'border-slate-800 bg-slate-900/40 hover:bg-slate-800' : 'border-slate-100 bg-slate-50 hover:bg-slate-100'}`}>
                              <div className="flex items-center gap-3">
                                <div className="font-bold text-slate-400 text-xs w-4">{idx + 1}.</div>
                                <div className="size-10 rounded-xl bg-slate-800 bg-cover" style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${s.name}')` }}></div>
                                <div>
                                  <p className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{s.name}</p>
                                  <p className="text-[10px] font-bold text-slate-500 uppercase">{s.prfId} • Sem {s.semester}</p>
                                </div>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left">
                          <thead>
                            <tr className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50/50 text-slate-400 border-slate-100'}`}>
                              <th className="px-6 py-8 w-16">Sr. No.</th>
                              <th className="px-10 py-8">Student Identity</th>
                              <th className="px-10 py-8">Academic Info</th>
                              <th className="px-10 py-8 text-right">Status</th>
                            </tr>
                          </thead>
                          <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                            {enrolledStudents.length === 0 ? (
                              <tr><td colSpan={4} className="px-10 py-8 text-center text-slate-500 italic">No students enrolled.</td></tr>
                            ) : (
                              enrolledStudents.map((s, idx) => (
                                <tr key={s.id} className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                  <td className="px-6 py-8 font-bold text-slate-500">{idx + 1}</td>
                                  <td className="px-10 py-8">
                                    <div className="flex items-center gap-4">
                                      <div className="size-12 rounded-2xl bg-slate-800 bg-cover" style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${s.name}')` }}></div>
                                      <div>
                                        <p className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{s.name}</p>
                                        <p className="text-[10px] font-bold text-slate-500 uppercase">{s.prfId}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="px-10 py-8">
                                    <p className={`text-xs font-bold ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>{s.specialization}</p>
                                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Sem {s.semester}</p>
                                  </td>
                                  <td className="px-10 py-8 text-right">
                                    <span className="bg-emerald-500/10 text-emerald-500 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-emerald-500/20">Active</span>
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
                  <div className={`rounded-[2.5rem] overflow-hidden border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-xl'}`}>
                    <div className={`p-10 border-b flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100 bg-white/40'}`}>
                      <div className="flex flex-col">
                        <h3 className={`font-black text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Score Consolidation</h3>
                        <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-1">Cross-unit CIE Performance Summary</p>
                      </div>
                      <button
                        onClick={handleExportXLS}
                        className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors"
                      >
                        <span className="material-symbols-outlined text-lg">grid_on</span>
                        <span className="text-sm font-bold">Export XLS</span>
                      </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                          <tr className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50/50 text-slate-400 border-slate-100'}`}>
                            <th className="px-6 py-8 w-16">Sr. No.</th>
                            <th className="px-10 py-8">Candidate Profile</th>
                            {courseAssessments.map(a => <th key={a.id} className="px-6 py-8">{a.title} ({a.weightage}%)</th>)}
                            <th className="px-10 py-8 text-right">Internal Score</th>
                          </tr>
                        </thead>
                        <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                          {enrolledStudents.map((s, idx) => {
                            let cieTotal = 0;
                            return (
                              <tr key={s.id} className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                <td className="px-6 py-8 font-bold text-slate-500">{idx + 1}</td>
                                <td className="px-10 py-8">
                                  <div className="flex items-center gap-4">
                                    <div className="size-10 rounded-xl bg-slate-800" style={{ backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${s.name}')`, backgroundSize: 'cover' }}></div>
                                    <div>
                                      <p className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{s.name}</p>
                                      <p className="text-[10px] font-bold text-slate-500 uppercase">{s.prfId}</p>
                                    </div>
                                  </div>
                                </td>
                                {courseAssessments.map(a => {
                                  const mark = marks[`${a.id}_${s.id}`];
                                  const score = mark ? mark.score : 0;
                                  cieTotal += score;
                                  return (
                                    <td key={a.id} className="px-6 py-8">
                                      <div className="flex flex-col">
                                        <span className={`text-sm font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>{mark ? mark.score : '-'}</span>
                                      </div>
                                    </td>
                                  );
                                })}
                                <td className="px-10 py-8 text-right font-black text-primary text-2xl">{cieTotal.toFixed(1)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Desktop Floating Navigation Capsule */}
            {activeCourse && !isMobile && !isTablet && (
              <div className={`fixed bottom-8 left-[calc(50%+3rem)] -translate-x-1/2 z-[100] p-1.5 rounded-[2.5rem] border shadow-[0_10px_40px_-10px_rgba(0,0,0,0.2)] dark:shadow-[0_10px_40px_-5px_rgba(0,0,0,0.5)] ring-4 ring-slate-900/5 dark:ring-white/5 backdrop-blur-2xl flex items-center gap-1 transition-all duration-500 animate-in fade-in slide-in-from-bottom-12 ${isDarkMode ? 'bg-slate-900/95 border-slate-700/60' : 'bg-white/95 border-slate-200/80'}`}>
                {['assessments', 'students', 'reports'].map(tab => (
                  <button
                    key={tab}
                    onClick={() => setActiveSubTab(tab as any)}
                    className={`px-8 py-3.5 rounded-full text-[10px] font-black uppercase tracking-[0.2em] transition-all flex items-center justify-center min-w-[140px] relative overflow-hidden group
                      ${activeSubTab === tab
                        ? 'bg-primary text-slate-950 shadow-lg shadow-primary/30 scale-100'
                        : (isDarkMode ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100')}`}
                  >
                    <span className="relative z-10 block w-full text-center">
                      {tab === 'assessments' ? 'Assessments' : tab === 'students' ? 'Students' : 'Reports'}
                    </span>
                    {activeSubTab !== tab && <div className="absolute inset-0 bg-primary/10 translate-y-[100%] group-hover:translate-y-0 transition-transform duration-300"></div>}
                  </button>
                ))}
              </div>
            )}

          </div>
        </main>
      </div >

      {(isMobile || isTablet) && (
        <BottomNav
          items={
            activeCourse ? [
              { id: 'back', label: 'Back', icon: 'arrow_back' },
              { id: 'assessments', label: 'CIE', icon: 'quiz' },
              { id: 'students', label: 'Roster', icon: 'group' },
              { id: 'reports', label: 'Reports', icon: 'grid_on' }
            ] : [
              { id: 'dashboard', label: 'Home', icon: 'grid_view' },
              { id: 'theme', label: 'Theme', icon: isDarkMode ? 'light_mode' : 'dark_mode' },
              { id: 'logout', label: 'Logout', icon: 'logout', color: 'text-red-500' }
            ]
          }
          activeItemId={activeCourse ? (activeSubTab) : 'dashboard'}
          onItemSelect={(id) => {
            if (id === 'back') { setActiveCourseId(null); }
            else if (id === 'dashboard') { setActiveCourseId(null); }
            else if (id === 'theme') { onToggleTheme(); }
            else if (id === 'logout') { onLogout(); }
            else { setActiveSubTab(id as any); }
          }}
          isDarkMode={isDarkMode}
        />
      )}
    </div >
  );
};

export default FacultyPortal;
