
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
  onChangeAvatar: (url: string) => void;
}

const StudentPortal: React.FC<StudentPortalProps> = ({ 
  user, courses, assessments, marks, submissions, questions, isDarkMode, onToggleTheme, onLogout, onAttemptExam, onChangePassword, onChangeAvatar 
}) => {
  const [examState, setExamState] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = useState<'tracks' | 'settings'>('tracks');
  const [newPassword, setNewPassword] = useState('');
  const [newAvatarUrl, setNewAvatarUrl] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const handleFinishExam = () => {
    if (examState) {
      onAttemptExam(examState, user.id, answers);
      setExamState(null);
      setAnswers({});
      alert("Submission Recorded Successfully.");
    }
  };

  const handleApplySettings = () => {
    if (newPassword) {
      if (newPassword.length < 4) return alert("Password must be 4+ characters.");
      onChangePassword(newPassword);
      setNewPassword('');
    }
    if (newAvatarUrl) {
      onChangeAvatar(newAvatarUrl);
      setNewAvatarUrl('');
    }
  };

  if (examState) {
    const activeAssessment = assessments.find(a => a.id === examState)!;
    const activeQuestions = questions[examState] || [];
    return (
      <div className={`min-h-screen p-4 md:p-8 font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950' : 'bg-slate-100'}`}>
        <div className={`max-w-4xl mx-auto p-6 md:p-14 rounded-[2.5rem] md:rounded-[3.5rem] border shadow-2xl ${isDarkMode ? 'bg-slate-900 border-primary/10' : 'bg-white border-primary/20'}`}>
          <div className={`flex flex-col md:flex-row justify-between items-start md:items-center mb-10 border-b pb-8 ${isDarkMode ? 'border-slate-800' : 'border-slate-100'}`}>
            <div className="w-full md:w-auto">
              <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-tight">{activeAssessment.title}</h1>
              <div className="flex items-center gap-3 mt-3">
                 <span className="text-[10px] font-black uppercase text-primary bg-primary/10 px-3 py-1.5 rounded-full tracking-widest inline-block border border-primary/10">Attempting CIE Unit</span>
                 <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{activeQuestions.length} Questions</span>
              </div>
            </div>
            <button onClick={() => setExamState(null)} className="text-slate-400 font-black uppercase text-[10px] tracking-[0.2em] mt-6 md:mt-0 hover:text-red-500 transition-colors">Abort Exam</button>
          </div>
          
          <div className="space-y-12 md:space-y-16">
            {activeQuestions.map((q, idx) => (
              <div key={q.id} className="space-y-6">
                <div className="flex items-start gap-4">
                   <div className="size-8 rounded-lg bg-primary/20 text-primary flex items-center justify-center font-black text-xs shrink-0">{idx + 1}</div>
                   <h3 className="text-lg md:text-2xl font-black leading-snug">{q.text}</h3>
                </div>
                <textarea 
                  className={`w-full p-6 md:p-10 rounded-[1.5rem] md:rounded-[2rem] border-2 outline-none font-bold text-sm md:text-lg transition-all ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-200 focus:border-primary' : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-primary'}`} 
                  rows={6}
                  placeholder="Draft your academic response here..."
                  value={answers[q.id] || ''}
                  onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                />
              </div>
            ))}
          </div>

          <div className="mt-16 md:mt-20 pt-10 border-t flex justify-center border-slate-800">
            <button onClick={handleFinishExam} className="bg-primary text-slate-950 font-black px-12 py-5 md:px-16 md:py-6 rounded-[1.5rem] md:rounded-[2rem] shadow-2xl shadow-primary/20 hover:scale-[1.03] transition-all text-xs md:text-sm uppercase tracking-widest w-full md:w-auto">
              Finalize & Submit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen font-display transition-colors duration-300 ${isDarkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'}`}>
      <header className={`flex items-center justify-between border-b backdrop-blur-3xl px-5 md:px-12 py-5 sticky top-0 z-50 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}>
        <div className="flex items-center gap-3">
          <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg text-slate-950 font-bold text-sm">CA</div>
          <h2 className="text-lg md:text-xl font-black tracking-tighter">Student Portal</h2>
        </div>
        
        {/* Desktop Nav */}
        <div className="hidden lg:flex items-center gap-6">
          <div className={`flex p-1 rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200/50'}`}>
             <button onClick={() => setActiveTab('tracks')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'tracks' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Academic Tracks</button>
             <button onClick={() => setActiveTab('settings')} className={`px-4 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'settings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}>Profile & Security</button>
          </div>
          <button onClick={onToggleTheme} className={`size-10 rounded-xl flex items-center justify-center ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-white text-slate-500 border border-slate-200'}`}>
            <span className="material-symbols-outlined">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
          </button>
          <button onClick={onLogout} className="text-slate-500 text-[10px] font-black uppercase tracking-widest">Sign Out</button>
          <div className="aspect-square bg-cover rounded-[1rem] size-12 ring-4 ring-primary/20" style={{backgroundImage: `url('${user.avatar}')`}}></div>
        </div>

        {/* Mobile Menu Toggle */}
        <button onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} className="lg:hidden p-2 rounded-xl hover:bg-slate-200 transition-all flex items-center justify-center">
            <span className="material-symbols-outlined text-3xl">{isMobileMenuOpen ? 'close' : 'menu'}</span>
        </button>
      </header>
      
      {/* Improved Mobile Overlay Menu */}
      {isMobileMenuOpen && (
          <div className={`lg:hidden fixed inset-0 z-[100] p-6 pt-24 ${isDarkMode ? 'bg-slate-950' : 'bg-white'} animate-in fade-in zoom-in duration-300`}>
             <div className="flex flex-col gap-3">
                 <button onClick={() => { setActiveTab('tracks'); setIsMobileMenuOpen(false); }} className={`p-5 rounded-2xl text-left font-black uppercase tracking-widest text-[11px] flex items-center gap-4 transition-all ${activeTab === 'tracks' ? 'bg-primary text-slate-900 shadow-xl' : 'bg-slate-900/40 text-slate-400'}`}>
                    <span className="material-symbols-outlined">analytics</span> Academic Tracks
                 </button>
                 <button onClick={() => { setActiveTab('settings'); setIsMobileMenuOpen(false); }} className={`p-5 rounded-2xl text-left font-black uppercase tracking-widest text-[11px] flex items-center gap-4 transition-all ${activeTab === 'settings' ? 'bg-primary text-slate-900 shadow-xl' : 'bg-slate-900/40 text-slate-400'}`}>
                    <span className="material-symbols-outlined">manage_accounts</span> Profile & Security
                 </button>
                 <div className="h-px bg-slate-800/50 my-4 w-full"></div>
                 <button onClick={() => { onToggleTheme(); setIsMobileMenuOpen(false); }} className="p-5 rounded-2xl bg-slate-900/40 text-slate-400 text-left font-black uppercase tracking-widest text-[11px] flex items-center gap-4">
                    <span className="material-symbols-outlined">{isDarkMode ? 'light_mode' : 'dark_mode'}</span> Theme Toggle
                 </button>
                 <button onClick={onLogout} className="p-5 rounded-2xl bg-red-500/10 text-red-500 text-left font-black uppercase tracking-widest text-[11px] flex items-center gap-4 border border-red-500/10">
                    <span className="material-symbols-outlined">logout</span> Sign Out
                 </button>
             </div>
          </div>
      )}

      <main className="max-w-7xl mx-auto w-full px-5 md:px-12 py-8 md:py-12 space-y-10 md:space-y-12">
        <div className={`p-8 md:p-12 rounded-[2rem] md:rounded-[3.5rem] border ${isDarkMode ? 'bg-slate-900 border-slate-800 shadow-2xl' : 'bg-white border-white shadow-xl'}`}>
           <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
              <div className="size-24 md:size-32 rounded-[2rem] border-[6px] border-primary/20 bg-cover bg-center shadow-xl" style={{backgroundImage: `url('${user.avatar}')`}}></div>
              <div className="text-center md:text-left">
                 <h1 className="text-3xl md:text-5xl font-black tracking-tight leading-none">Hello, {user.name.split(' ')[0]}</h1>
                 <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em] mt-3">{user.prfId} • SEM {user.semester} • {user.specialization}</p>
              </div>
           </div>
        </div>

        {activeTab === 'tracks' ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-10">
              {courses.map(course => (
                <div key={course.id} className={`p-8 md:p-10 rounded-[2.5rem] md:rounded-[3rem] border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-white shadow-xl hover:shadow-2xl'}`}>
                  <h3 className="text-xl md:text-2xl font-black mb-8 leading-tight">{course.title}</h3>
                  <div className="space-y-4">
                    {assessments.filter(a => a.courseId === course.id).map(ass => {
                      const sub = submissions[`${ass.id}_${user.id}`];
                      const mark = marks[`${ass.id}_${user.id}`];
                      return (
                        <div key={ass.id} className={`flex items-center justify-between p-5 md:p-6 rounded-[1.5rem] md:rounded-[2rem] border ${isDarkMode ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-100'}`}>
                            <div className="max-w-[150px] md:max-w-none">
                              <p className="text-xs md:text-sm font-black truncate">{ass.title}</p>
                              <span className={`text-[9px] font-black uppercase tracking-widest ${sub?.status === 'graded' ? 'text-primary' : 'text-slate-500'}`}>
                                {sub ? (sub.status === 'graded' ? 'Evaluated' : 'In Review') : 'Pending Launch'}
                              </span>
                            </div>
                            <div className="flex items-center gap-4">
                              {mark ? (
                                <span className="text-xl md:text-2xl font-black text-primary">{mark.score} <span className="text-slate-500 text-[10px] font-bold">/ {ass.maxScore}</span></span>
                              ) : (
                                <button onClick={() => setExamState(ass.id)} className="bg-primary text-slate-950 px-5 py-2.5 rounded-xl font-black text-[9px] uppercase tracking-widest shadow-xl shadow-primary/10 active:scale-95 transition-all">Launch</button>
                              )}
                            </div>
                        </div>
                      );
                    })}
                    {assessments.filter(a => a.courseId === course.id).length === 0 && (
                      <p className="text-center text-slate-500 text-[10px] font-black uppercase tracking-widest py-10 opacity-50">No Assessments Assigned</p>
                    )}
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className="max-w-2xl mx-auto space-y-10 animate-in slide-in-from-bottom-6 duration-500">
             <div className={`p-8 md:p-12 rounded-[2.5rem] md:rounded-[3.5rem] border shadow-2xl space-y-10 md:space-y-12 ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-white'}`}>
                <div className="space-y-8">
                   <h2 className="text-2xl md:text-3xl font-black tracking-tight text-center md:text-left">Identity Management</h2>
                   
                   <div className="space-y-6">
                      <div className="space-y-3">
                         <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Avatar URL (Display Picture)</label>
                         <div className="flex flex-col md:flex-row gap-4">
                            <input 
                              type="text" 
                              value={newAvatarUrl}
                              onChange={(e) => setNewAvatarUrl(e.target.value)}
                              className={`flex-1 rounded-2xl px-6 py-4 outline-none border-2 font-bold text-sm transition-all ${isDarkMode ? 'bg-slate-950 border-slate-800 text-white focus:border-primary' : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-primary'}`}
                              placeholder="Direct image URL (e.g. dicebear.com)"
                            />
                            {newAvatarUrl && (
                               <div className="size-16 rounded-2xl bg-cover bg-center border-2 border-primary mx-auto md:mx-0 shadow-lg" style={{backgroundImage: `url('${newAvatarUrl}')`}}></div>
                            )}
                         </div>
                      </div>
                      
                      <div className="space-y-3">
                         <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Update Security Password</label>
                         <input 
                           type="password" 
                           value={newPassword}
                           onChange={(e) => setNewPassword(e.target.value)}
                           className={`w-full rounded-2xl px-6 py-4 outline-none border-2 font-bold text-sm transition-all ${isDarkMode ? 'bg-slate-950 border-slate-800 text-white focus:border-primary' : 'bg-slate-50 border-slate-100 text-slate-800 focus:border-primary'}`}
                           placeholder="Enter minimum 4 digits"
                         />
                      </div>
                      
                      <button 
                        onClick={handleApplySettings}
                        className="w-full bg-primary text-slate-950 py-5 rounded-[1.5rem] md:rounded-[2rem] font-black text-[11px] uppercase tracking-widest shadow-2xl shadow-primary/20 hover:brightness-110 active:scale-[0.98] transition-all mt-6"
                      >
                        Apply Profile Updates
                      </button>
                   </div>
                </div>
             </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default StudentPortal;
