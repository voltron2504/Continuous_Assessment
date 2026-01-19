
import React, { useState } from 'react';
import { Course, Faculty, Assessment, Question, Submission, Mark, Student, UniversitySettings, AssessmentType, AssessmentTemplate } from '../types';
import AssessmentWizard from '../components/AssessmentWizard';
import DocumentGrader from '../components/DocumentGrader';

interface FacultyPortalProps {
  user: Faculty;
  courses: Course[];
  assessments: Assessment[];
  questions: Record<string, Question[]>;
  students: Student[];
  marks: Record<string, Mark>;
  submissions: Record<string, Submission>;
  assessmentTemplates: AssessmentTemplate[];
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onAddAssessment: (a: Assessment, q: Question[]) => void;
  onSaveMarks: (aId: string, sId: string, qMarks: Record<string, number>, total: number) => void;
  settings: UniversitySettings;
}

const FacultyPortal: React.FC<FacultyPortalProps> = ({ 
  user, courses, assessments, questions, students, marks, submissions, assessmentTemplates, isDarkMode, onToggleTheme, onLogout, onAddAssessment, onSaveMarks, settings 
}) => {
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeSubTab, setActiveSubTab] = useState<'assessments' | 'students' | 'reports'>('assessments');
  const [showWizard, setShowWizard] = useState(false);
  const [gradingState, setGradingState] = useState<{ aId: string, sId: string } | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const activeCourse = courses.find(c => c.id === activeCourseId);
  const courseAssessments = assessments.filter(a => a.courseId === activeCourseId);
  const enrolledStudents = students.filter(s => s.programId === activeCourse?.programId && s.semester === activeCourse?.semester);

  const availableTemplates: AssessmentTemplate[] = (activeCourse?.evaluationScheme && activeCourse.evaluationScheme.length > 0)
    ? activeCourse.evaluationScheme.map(comp => ({
        id: comp.id,
        name: comp.name,
        defaultMaxScore: comp.maxMarks,
        defaultWeightage: comp.weightage
      }))
    : assessmentTemplates;

  const handleExportCSV = () => {
    if (!activeCourse) return;

    const headers = [
      'Student Name', 
      'PRF ID', 
      ...courseAssessments.map(a => `${a.title} (Max: ${a.maxScore}, Wt: ${a.weightage}%)`), 
      'Total Internal Score'
    ];

    const rows = enrolledStudents.map(s => {
      let cieTotal = 0;
      const studentMarks = courseAssessments.map(a => {
        const mark = marks[`${a.id}_${s.id}`];
        const score = mark ? mark.score : 0;
        const weighted = mark ? (mark.score / a.maxScore) * a.weightage : 0;
        cieTotal += weighted;
        return score;
      });
      return [
        `"${s.name}"`, 
        `"${s.prfId}"`, 
        ...studentMarks, 
        cieTotal.toFixed(2)
      ].join(',');
    });

    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `${activeCourse.title}_Marks_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  if (gradingState) {
    const assessment = assessments.find(a => a.id === gradingState.aId)!;
    const student = enrolledStudents.find(s => s.id === gradingState.sId)!;
    return (
      <DocumentGrader 
        assessment={assessment}
        student={student}
        course={activeCourse!}
        submission={submissions[`${gradingState.aId}_${gradingState.sId}`]}
        questions={questions[gradingState.aId] || []}
        settings={settings}
        onSaveMarks={onSaveMarks}
        onExit={() => setGradingState(null)}
      />
    );
  }

  return (
    <div className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-900 text-slate-100' : 'bg-slate-50 text-slate-700'}`}>
      <div className="flex h-screen overflow-hidden">
        
        {/* Mobile Sidebar Overlay */}
        <div 
          className={`fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`} 
          onClick={() => setIsMobileMenuOpen(false)}
        />

        <aside className={`fixed lg:sticky top-0 left-0 z-[70] w-72 h-full flex flex-col justify-between p-8 border-r transition-all duration-300 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${isDarkMode ? 'bg-slate-950/95 border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="flex flex-col gap-10">
            <div className="flex items-center gap-4">
              <div className="bg-primary/20 p-2.5 rounded-2xl border border-primary/20 shadow-sm shadow-primary/20">
                <span className="material-symbols-outlined text-primary text-2xl font-bold">school</span>
              </div>
              <div className="flex flex-col">
                <h1 className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Continuous</h1>
                <p className="text-primary text-[10px] font-black uppercase tracking-[0.2em]">Assessment</p>
              </div>
            </div>
            <nav className="flex flex-col gap-2">
              <button onClick={() => { setActiveCourseId(null); setIsMobileMenuOpen(false); }} className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all ${!activeCourseId ? (isDarkMode ? 'bg-white/10 text-white' : 'bg-slate-900 text-white') : (isDarkMode ? 'text-slate-500 hover:bg-white/5' : 'text-slate-500 hover:bg-slate-100')}`}>
                <span className="material-symbols-outlined">grid_view</span>
                <span className="text-sm font-bold uppercase tracking-widest text-[11px]">Dashboard</span>
              </button>
              
              <button 
                onClick={onToggleTheme}
                className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl transition-all mt-2 ${isDarkMode ? 'text-slate-500 hover:bg-white/5' : 'text-slate-500 hover:bg-slate-100'}`}
              >
                <span className="material-symbols-outlined">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
                <span className="text-sm font-bold uppercase tracking-widest text-[11px]">{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              <button onClick={onLogout} className="flex items-center gap-3 px-4 py-3.5 rounded-2xl text-glass-rose hover:bg-glass-rose/5 transition-all mt-4 font-bold border border-transparent hover:border-glass-rose/10">
                <span className="material-symbols-outlined">logout</span>
                <span className="text-sm font-bold uppercase tracking-widest text-[11px]">Sign Out</span>
              </button>
            </nav>
          </div>
          <div className={`pt-6 border-t ${isDarkMode ? 'border-slate-800' : 'border-slate-200'}`}>
             <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-4">Instructor Profile</p>
            <div className="flex items-center gap-4">
              <div className="size-11 rounded-2xl border-2 border-primary/20 shadow-md bg-cover bg-center" style={{backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${user.name}')`}}></div>
              <div className="flex flex-col">
                <p className={`text-sm font-black truncate max-w-[120px] ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{user.name}</p>
                <p className="text-slate-500 text-[10px] uppercase font-bold tracking-widest">{user.dept}</p>
              </div>
            </div>
          </div>
        </aside>

        <main className={`flex-1 overflow-y-auto transition-colors duration-300 ${isDarkMode ? 'bg-slate-900' : 'bg-slate-50'}`}>
          <header className={`sticky top-0 z-10 px-6 lg:px-10 py-6 backdrop-blur-xl border-b flex flex-col md:flex-row items-center justify-between transition-colors duration-300 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}>
             <div className="flex items-center gap-4 w-full md:w-auto">
                <button 
                  onClick={() => setIsMobileMenuOpen(true)}
                  className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
                >
                  <span className="material-symbols-outlined">menu</span>
                </button>
                <div className="flex flex-col">
                   <h2 className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                   {activeCourse ? activeCourse.title : 'Subject Selection'}
                   </h2>
                   {activeCourse && <p className="text-[10px] font-black text-primary uppercase tracking-[0.3em] mt-1">{activeCourse.code} • CIE Management</p>}
                </div>
             </div>
            {activeCourse && (
              <div className={`flex mt-4 md:mt-0 p-1.5 rounded-2xl border transition-colors ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-200/50 border-slate-200'}`}>
                {['assessments', 'students', 'reports'].map(tab => (
                  <button 
                    key={tab} 
                    onClick={() => setActiveSubTab(tab as any)}
                    className={`px-5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${activeSubTab === tab ? (isDarkMode ? 'bg-white text-slate-900' : 'bg-white text-slate-900 shadow-md') : 'text-slate-500 hover:text-primary'}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>
            )}
          </header>

          <div className="max-w-7xl mx-auto px-6 lg:px-10 py-10">
            {!activeCourse ? (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {courses.length === 0 ? (
                  <div className={`col-span-2 py-32 flex flex-col items-center border-4 border-dashed rounded-[3rem] transition-colors ${isDarkMode ? 'bg-slate-950/20 border-slate-800' : 'bg-white border-slate-200'}`}>
                    <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">assignment_late</span>
                    <p className="text-slate-400 font-black uppercase text-xs tracking-[0.4em] text-center">Awaiting Assessment Assignments<br/><span className="text-[10px] lowercase tracking-normal text-slate-500">Coordinate with administration for subject mapping.</span></p>
                  </div>
                ) : (
                  courses.map(course => (
                    <div key={course.id} onClick={() => setActiveCourseId(course.id)} className={`cursor-pointer rounded-[2.5rem] p-10 flex flex-col justify-between hover:translate-y-[-4px] transition-all border group ${isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:border-primary/40' : 'bg-white border-slate-200 hover:border-primary/40 shadow-sm'}`}>
                      <div>
                        <div className="flex justify-between items-start mb-8">
                          <div className="flex flex-col gap-3">
                             <div className="flex items-center gap-2">
                                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-600 bg-emerald-100/10 border border-emerald-500/20 px-3 py-1.5 rounded-full">SEM {course.semester}</span>
                                <span className={`text-[9px] font-black uppercase tracking-[0.2em] px-3 py-1.5 rounded-full ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>{course.code}</span>
                             </div>
                             <h4 className={`text-2xl font-black leading-tight mt-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{course.title}</h4>
                          </div>
                          <div className={`p-5 rounded-3xl transition-colors ${isDarkMode ? 'bg-white/5 text-slate-400 group-hover:bg-primary group-hover:text-white' : 'bg-slate-100 text-slate-400 group-hover:bg-primary group-hover:text-white'}`}>
                             <span className="material-symbols-outlined text-4xl">menu_book</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-6 mt-4">
                          <div className="flex flex-col">
                             <span className={`text-xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{course.studentCount}</span>
                             <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Enrolled</span>
                          </div>
                          <div className={`w-px h-10 ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`}></div>
                          <div className="flex flex-col">
                             <span className={`text-xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{course.progress}%</span>
                             <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Grading Done</span>
                          </div>
                        </div>
                      </div>
                      <div className={`mt-12 pt-8 border-t flex justify-between items-center ${isDarkMode ? 'border-slate-800' : 'border-slate-100'}`}>
                         <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.1em]">Academic Engine v3.1</p>
                         <span className="text-primary font-black flex items-center gap-2 group-hover:translate-x-2 transition-transform text-xs uppercase tracking-widest">
                            Manage Workspace <span className="material-symbols-outlined text-sm">arrow_forward</span>
                         </span>
                      </div>
                    </div>
                  ))
                )}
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
                       <button onClick={() => setShowWizard(true)} className="bg-primary text-slate-900 px-8 py-3.5 rounded-2xl font-black text-[10px] uppercase tracking-[0.2em] shadow-xl hover:scale-[1.02] active:scale-95 transition-all w-full md:w-auto">+ New Component</button>
                    </div>
                    {showWizard && <AssessmentWizard assessmentTemplates={availableTemplates} courseId={activeCourseId!} onCancel={() => setShowWizard(false)} onSave={(a, q) => { onAddAssessment(a, q); setShowWizard(false); }} />}
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {courseAssessments.length === 0 ? (
                        <div className={`col-span-2 py-32 flex flex-col items-center border-4 border-dashed rounded-[3rem] ${isDarkMode ? 'bg-slate-950/20 border-slate-800' : 'bg-white border-slate-200'}`}>
                           <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">analytics</span>
                           <p className="text-slate-400 font-black uppercase text-[10px] tracking-[0.3em]">Ready for Assessment Setup</p>
                        </div>
                      ) : (
                        courseAssessments.map(a => (
                          <div key={a.id} className={`p-8 rounded-[2rem] border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}>
                            <div className="flex justify-between items-start mb-8">
                              <div>
                                 <span className="text-[9px] font-black uppercase tracking-[0.2em] text-primary bg-primary/10 px-3 py-1.5 rounded-full mb-3 inline-block border border-primary/20">{a.type}</span>
                                 <h4 className={`font-black text-2xl ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{a.title}</h4>
                                 <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mt-2">Max {a.maxScore} Marks • {a.weightage}% Normalized</p>
                              </div>
                              <div className={`size-14 rounded-2xl flex items-center justify-center ${isDarkMode ? 'bg-slate-800 text-slate-500' : 'bg-slate-100 text-slate-400'}`}>
                                 <span className="material-symbols-outlined text-3xl">assignment</span>
                              </div>
                            </div>
                            <div className="space-y-4">
                               <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-2">Completion Status</p>
                               <div className="flex -space-x-3">
                                  {enrolledStudents.slice(0, 5).map(s => <div key={s.id} className="size-10 rounded-full border-2 border-slate-900 bg-slate-800" style={{backgroundImage: `url('${s.avatar}')`, backgroundSize: 'cover'}}></div>)}
                                  <div className={`size-10 rounded-full border-2 flex items-center justify-center text-[10px] font-black ${isDarkMode ? 'bg-slate-800 border-slate-900 text-slate-400' : 'bg-slate-100 border-white text-slate-500'}`}>+{enrolledStudents.length - 5}</div>
                               </div>
                               <button 
                                 onClick={() => setGradingState({ aId: a.id, sId: enrolledStudents[0].id })}
                                 className={`w-full mt-4 font-black text-[10px] py-4 rounded-xl uppercase tracking-widest transition-all ${isDarkMode ? 'bg-white/5 text-white border border-white/10 hover:bg-white/10' : 'bg-slate-900 text-white hover:bg-slate-800'}`}
                               >
                                 Open Evaluator
                               </button>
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
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                           <tr className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50/50 text-slate-400 border-slate-100'}`}>
                              <th className="px-10 py-8">Student Identity</th>
                              <th className="px-10 py-8">Academic Info</th>
                              <th className="px-10 py-8 text-right">Status</th>
                           </tr>
                        </thead>
                        <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                          {enrolledStudents.length === 0 ? (
                            <tr><td colSpan={3} className="px-10 py-8 text-center text-slate-500 italic">No students enrolled.</td></tr>
                          ) : (
                            enrolledStudents.map(s => (
                              <tr key={s.id} className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                <td className="px-10 py-8">
                                   <div className="flex items-center gap-4">
                                      <div className="size-12 rounded-2xl bg-slate-800 bg-cover" style={{backgroundImage: `url('${s.avatar}')`}}></div>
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
                          onClick={handleExportCSV}
                          className="flex items-center gap-3 bg-primary text-slate-900 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:brightness-110 shadow-lg"
                        >
                          <span className="material-symbols-outlined text-sm">print</span> Export Marks
                       </button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead>
                           <tr className={`text-[10px] font-black uppercase tracking-[0.3em] border-b ${isDarkMode ? 'bg-slate-950/60 text-slate-500 border-slate-800' : 'bg-slate-50/50 text-slate-400 border-slate-100'}`}>
                              <th className="px-10 py-8">Candidate Profile</th>
                              {courseAssessments.map(a => <th key={a.id} className="px-6 py-8">{a.title} ({a.weightage}%)</th>)}
                              <th className="px-10 py-8 text-right">Internal Score</th>
                           </tr>
                        </thead>
                        <tbody className={`divide-y ${isDarkMode ? 'divide-slate-800' : 'divide-slate-100'}`}>
                          {enrolledStudents.map(s => {
                            let cieTotal = 0;
                            return (
                              <tr key={s.id} className={`transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                <td className="px-10 py-8">
                                   <div className="flex items-center gap-4">
                                      <div className="size-10 rounded-xl bg-slate-800" style={{backgroundImage: `url('${s.avatar}')`, backgroundSize: 'cover'}}></div>
                                      <div>
                                         <p className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{s.name}</p>
                                         <p className="text-[10px] font-bold text-slate-500 uppercase">{s.prfId}</p>
                                      </div>
                                   </div>
                                </td>
                                {courseAssessments.map(a => {
                                  const mark = marks[`${a.id}_${s.id}`];
                                  const weighted = mark ? (mark.score / a.maxScore) * a.weightage : 0;
                                  cieTotal += weighted;
                                  return (
                                    <td key={a.id} className="px-6 py-8">
                                      <div className="flex flex-col">
                                         <span className={`text-sm font-black ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`}>{mark ? mark.score : '-'}</span>
                                         <span className="text-[10px] font-black text-primary uppercase">{weighted.toFixed(1)} Wt.</span>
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
          </div>
        </main>
      </div>
    </div>
  );
};

export default FacultyPortal;
