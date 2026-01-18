
import React, { useState } from 'react';
import { Course, Student, Assessment, Mark, Submission, Question } from '../types';

interface StudentPortalProps {
  user: Student;
  courses: Course[];
  assessments: Assessment[];
  marks: Record<string, Mark>;
  submissions: Record<string, Submission>;
  questions: Record<string, Question[]>;
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onAttemptExam: (aId: string, sId: string, answers: Record<string, any>) => void;
  onChangePassword: (newPass: string) => void;
}

const StudentPortal: React.FC<StudentPortalProps> = ({ 
  user, courses, assessments, marks, submissions, questions, isDarkMode, onToggleTheme, onLogout, onAttemptExam, onChangePassword 
}) => {
  const [examState, setExamState] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = useState<'tracks' | 'settings'>('tracks');
  const [newPassword, setNewPassword] = useState('');

  const handleFinishExam = () => {
    if (examState) {
      onAttemptExam(examState, user.id, answers);
      setExamState(null);
      setAnswers({});
      alert("Submission Recorded Successfully.\nYou have 1 attempt remaining to edit your response before it locks permanently.");
    }
  };

  const handleChangePasswordClick = () => {
    if (newPassword.length < 4) {
      alert("Password must be at least 4 characters.");
      return;
    }
    onChangePassword(newPassword);
    setNewPassword('');
  };

  if (examState) {
    const activeAssessment = assessments.find(a => a.id === examState)!;
    const activeQuestions = questions[examState] || [];
    return (
      <div className={`min-h-screen p-8 font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950' : 'bg-slate-100'}`}>
        <div className={`max-w-4xl mx-auto p-14 rounded-[3.5rem] border-2 shadow-2xl transition-all ${isDarkMode ? 'bg-slate-900 border-primary/10' : 'bg-white border-primary/20'}`}>
          <div className={`flex justify-between items-center mb-12 border-b-2 pb-8 ${isDarkMode ? 'border-slate-800' : 'border-slate-50'}`}>
            <div>
              <h1 className={`text-4xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeAssessment.title}</h1>
              <div className="flex items-center gap-3 mt-3">
                 <span className="text-[10px] font-black uppercase text-primary bg-primary/10 px-3 py-1.5 rounded-full tracking-widest border border-primary/20">{activeAssessment.type}</span>
                 <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Max {activeAssessment.maxScore} Marks</p>
              </div>
            </div>
            <button onClick={() => setExamState(null)} className="text-slate-500 hover:text-primary font-black uppercase text-xs tracking-[0.2em] transition-colors">Abort Exam</button>
          </div>
          
          <div className="space-y-16">
            {activeQuestions.length === 0 ? (
               <div className={`p-10 rounded-3xl border-2 border-dashed text-center ${isDarkMode ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                  <p className="text-slate-500 font-black uppercase text-xs tracking-widest">Direct Marking Component</p>
               </div>
            ) : (
              activeQuestions.map((q, idx) => (
                <div key={q.id} className="space-y-6">
                  <div className="flex justify-between items-center">
                    <h3 className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-slate-200' : 'text-slate-800'}`}>Q{idx + 1}. {q.text}</h3>
                    <span className="text-xs font-black text-primary px-4 py-1.5 bg-primary/5 rounded-full border border-primary/10">{q.marks} Marks</span>
                  </div>
                  {q.type === 'mcq' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {q.options?.map((opt, i) => (
                        <button 
                          key={i} 
                          onClick={() => setAnswers({ ...answers, [q.id]: opt })}
                          className={`text-left p-6 rounded-[1.5rem] border-2 transition-all font-bold ${answers[q.id] === opt ? 'border-primary bg-primary/10 text-primary shadow-xl translate-y-[-2px]' : (isDarkMode ? 'border-slate-800 bg-slate-950 text-slate-500 hover:border-slate-700' : 'border-slate-100 bg-slate-50 text-slate-400 hover:border-slate-300')}`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <textarea 
                      className={`w-full p-8 rounded-[2rem] border-2 outline-none font-bold text-lg transition-all shadow-inner ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-primary' : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-primary'}`} 
                      rows={6}
                      placeholder="Draft your evaluation response here..."
                      value={answers[q.id] || ''}
                      onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                    />
                  )}
                </div>
              ))
            )}
          </div>

          <div className={`mt-20 pt-10 border-t-2 flex justify-center ${isDarkMode ? 'border-slate-800' : 'border-slate-50'}`}>
            <button onClick={handleFinishExam} className="bg-primary text-slate-950 font-black px-16 py-5 rounded-[2rem] shadow-2xl shadow-primary/20 hover:scale-[1.03] active:scale-95 transition-all text-sm uppercase tracking-[0.2em]">
              Confirm Submission
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}>
      <header className={`flex items-center justify-between border-b backdrop-blur-3xl px-12 py-5 sticky top-0 z-50 transition-colors ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}>
        <div className="flex items-center gap-4">
          <div className="size-11 bg-primary rounded-2xl flex items-center justify-center shadow-2xl shadow-primary/40 text-slate-950">
             <span className="material-symbols-outlined text-2xl font-bold">school</span>
          </div>
          <h2 className={`text-2xl font-black tracking-tighter ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>Continuous Assessment</h2>
        </div>
        <div className="flex items-center gap-6">
          <div className={`flex p-1 rounded-xl transition-colors ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200/50'}`}>
             <button onClick={() => setActiveTab('tracks')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'tracks' ? (isDarkMode ? 'bg-white text-slate-900 shadow-sm' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}>Tracks</button>
             <button onClick={() => setActiveTab('settings')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'settings' ? (isDarkMode ? 'bg-white text-slate-900 shadow-sm' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}>Security</button>
          </div>
          <button 
            onClick={onToggleTheme}
            className={`size-10 rounded-xl flex items-center justify-center transition-all ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-white text-slate-500 border border-slate-200'}`}
          >
            <span className="material-symbols-outlined">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
          </button>
          <button onClick={onLogout} className="text-slate-500 text-[10px] font-black uppercase tracking-[0.2em] hover:text-primary transition-colors">Sign Out</button>
          <div className="bg-center aspect-square bg-cover rounded-[1rem] size-12 ring-4 ring-primary/20 shadow-xl" style={{backgroundImage: `url('${user.avatar}')`}}></div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto w-full px-12 py-12 space-y-12">
        <div className={`p-12 rounded-[3.5rem] border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800 shadow-2xl' : 'bg-white border-white shadow-xl'}`}>
           <div className="flex flex-col md:flex-row justify-between items-center gap-10">
              <div className="flex items-center gap-10">
                <div className="size-32 rounded-[2rem] border-[6px] shadow-2xl transition-colors border-primary/20" style={{backgroundImage: `url('${user.avatar}')`, backgroundSize: 'cover'}}></div>
                <div className="flex flex-col gap-2">
                   <h1 className={`text-5xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Hello, {user.name.split(' ')[0]}</h1>
                   <div className="flex items-center gap-3">
                      <span className="text-[10px] font-black uppercase text-primary bg-primary/10 px-3 py-1.5 rounded-full tracking-widest border border-primary/20">{user.prfId}</span>
                      <span className={`text-[10px] font-black uppercase px-3 py-1.5 rounded-full tracking-widest border ${isDarkMode ? 'bg-slate-800 border-slate-700 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-400'}`}>Sem {user.semester} Active</span>
                   </div>
                </div>
              </div>
           </div>
        </div>

        {activeTab === 'tracks' ? (
          <section className="space-y-10">
            <div className="flex items-center gap-3 px-2">
                <span className="material-symbols-outlined text-primary text-3xl font-black">auto_stories</span>
                <h2 className={`text-3xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>Academic Tracks</h2>
            </div>
            
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                {courses.map(course => {
                  const courseAssessments = assessments.filter(a => a.courseId === course.id);
                  return (
                    <div key={course.id} className={`p-10 rounded-[3rem] border flex flex-col justify-between group transition-all duration-500 ${isDarkMode ? 'bg-slate-900 border-slate-800 hover:border-primary/20' : 'bg-white border-white shadow-xl hover:border-primary/20'}`}>
                      <div>
                          <div className="flex justify-between items-start mb-10">
                            <div className="flex flex-col gap-2">
                                <h3 className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{course.title}</h3>
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{course.code}</p>
                            </div>
                            <div className={`p-4 rounded-[1.5rem] transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-500 group-hover:bg-primary group-hover:text-slate-950' : 'bg-slate-100 text-slate-300 group-hover:bg-primary group-hover:text-slate-950'}`}>
                                <span className="material-symbols-outlined text-3xl font-black">auto_fix</span>
                            </div>
                          </div>
                          <div className="space-y-4">
                            {courseAssessments.length === 0 ? (
                                <div className="py-10 text-center">
                                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] italic">No active assessments scheduled</p>
                                </div>
                            ) : (
                              courseAssessments.map(ass => {
                                const sub = submissions[`${ass.id}_${user.id}`];
                                const mark = marks[`${ass.id}_${user.id}`];
                                const editCount = sub ? sub.editCount : 0;
                                const canAttempt = !sub || editCount < 1;
                                const isGraded = sub?.status === 'graded';

                                return (
                                  <div key={ass.id} className={`flex items-center justify-between p-5 rounded-[2rem] border transition-all ${isDarkMode ? 'bg-slate-950/40 border-slate-800 hover:border-slate-700' : 'bg-white border-slate-100 hover:shadow-lg'}`}>
                                      <div className="flex flex-col gap-1">
                                        <p className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>{ass.title}</p>
                                        <div className="flex items-center gap-2">
                                            <span className={`text-[8px] font-black uppercase tracking-widest ${isGraded ? 'text-primary' : 'text-slate-500'}`}>
                                              {isGraded ? 'Final Result Published' : sub ? `Editing Permitted (${1 - editCount} left)` : 'Awaiting Attempt'}
                                            </span>
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-6">
                                        {isGraded ? (
                                          <div className="flex flex-col items-end">
                                              <span className="text-2xl font-black text-primary leading-none">{mark.score}</span>
                                              <span className="text-[8px] font-black text-slate-500 uppercase">Max {ass.maxScore}</span>
                                          </div>
                                        ) : canAttempt ? (
                                          <button 
                                            onClick={() => { setExamState(ass.id); setAnswers(sub?.answers || {}); }}
                                            className="bg-primary text-slate-950 px-6 py-2.5 rounded-xl font-black text-[10px] uppercase tracking-widest hover:brightness-110 transition-all shadow-xl shadow-primary/10"
                                          >
                                            {sub ? 'Edit Final' : 'Launch'}
                                          </button>
                                        ) : (
                                          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border ${isDarkMode ? 'bg-slate-900 text-slate-600 border-slate-800' : 'bg-slate-50 text-slate-300 border-slate-100'}`}>
                                              <span className="material-symbols-outlined text-sm font-black">lock</span>
                                              <span className="text-[9px] font-black uppercase tracking-widest">Locked</span>
                                          </div>
                                        )}
                                      </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        ) : (
          <section className="max-w-xl mx-auto space-y-10 animate-in slide-in-from-bottom-4 duration-500">
             <div className={`p-12 rounded-[3rem] border-2 shadow-2xl space-y-8 transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-white'}`}>
                <div>
                   <h2 className={`text-3xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-800'}`}>Credential Management</h2>
                   <p className="text-slate-500 font-black text-[10px] uppercase tracking-widest mt-2">Manage your portal security access</p>
                </div>
                <div className="space-y-4">
                   <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">New Institutional Password</label>
                      <input 
                        type="password" 
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className={`w-full rounded-2xl px-6 py-4 outline-none border-2 font-black transition-all ${isDarkMode ? 'bg-slate-950 border-slate-800 text-white focus:border-primary' : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-primary'}`}
                        placeholder="Minimum 4 characters"
                      />
                   </div>
                   <button 
                     onClick={handleChangePasswordClick}
                     className="w-full bg-primary text-slate-950 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest hover:brightness-110 shadow-xl transition-all"
                   >
                     Apply Credentials
                   </button>
                </div>
             </div>
          </section>
        )}
      </main>
      
      <footer className={`mt-auto py-12 text-center text-slate-500 text-[10px] font-black uppercase tracking-[0.4em] border-t transition-colors ${isDarkMode ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'}`}>
        © 2024 Continuous Assessment • Infrastructure Service
      </footer>
    </div>
  );
};

export default StudentPortal;
