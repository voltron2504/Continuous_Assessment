
import React, { useState } from 'react';
import { Assessment, Student, Course, Submission, Question, UniversitySettings, Mark } from '../types';

interface DocumentGraderProps {
  assessment: Assessment;
  student: Student;
  course: Course;
  submission?: Submission;
  questions: Question[];
  settings: UniversitySettings;
  onSaveMarks: (aId: string, sId: string, qMarks: Record<string, number>, total: number) => void;
  onExit: () => void;
}

const DocumentGrader: React.FC<DocumentGraderProps> = ({ 
  assessment, student, course, submission, questions, settings, onSaveMarks, onExit 
}) => {
  const [localMarks, setLocalMarks] = useState<Record<string, number>>(submission?.questionMarks || {});

  const totalScore = (Object.values(localMarks) as number[]).reduce((a: number, b: number) => a + (b || 0), 0);

  const handleSave = () => {
    onSaveMarks(assessment.id, student.id, localMarks, totalScore);
    onExit();
  };

  return (
    <div className="fixed inset-0 bg-slate-100 z-50 overflow-y-auto selection:bg-primary/20">
      <div className="bg-white border-b-2 border-slate-100 sticky top-0 px-10 py-5 flex justify-between items-center shadow-2xl z-20">
        <div className="flex items-center gap-6">
          <button onClick={onExit} className="size-10 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors">
            <span className="material-symbols-outlined text-slate-400">arrow_back</span>
          </button>
          <div className="flex flex-col">
             <h2 className="font-black text-xl text-slate-800 tracking-tight">Evaluate: {student.name}</h2>
             <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{student.prfId}</p>
          </div>
        </div>
        <div className="flex gap-6 items-center">
          <div className="bg-slate-100 px-6 py-3 rounded-2xl text-[10px] font-black uppercase tracking-widest border border-slate-200">
            Current Mark: <span className="text-primary text-lg ml-2">{totalScore}</span> <span className="text-slate-300">/ {assessment.maxScore}</span>
          </div>
          <button onClick={handleSave} className="bg-slate-900 text-white px-10 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest shadow-2xl shadow-slate-400/30 hover:scale-[1.02] transition-all">
            Finalize Evaluation
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto my-16 p-16 bg-white shadow-[0_40px_100px_-20px_rgba(0,0,0,0.1)] rounded-[4rem] min-h-[1200px] border border-slate-100 font-serif relative overflow-hidden">
        <div className="absolute top-0 left-0 w-full h-3 bg-slate-900"></div>
        
        <header className="flex flex-col items-center text-center gap-6 border-b-4 border-slate-900 pb-12 mb-16">
          <img src={settings.logoUrl} className="size-24 p-2 bg-white" alt="University Logo" />
          <div className="space-y-1">
            <h1 className="text-4xl font-black uppercase tracking-tight text-slate-900 leading-none">{settings.name}</h1>
            <h2 className="text-xl font-bold text-slate-500 italic mt-2">{settings.school}</h2>
            <div className="w-16 h-1 bg-primary mx-auto mt-6"></div>
          </div>
        </header>

        <section className="grid grid-cols-2 gap-10 mb-20 text-sm">
          <div className="bg-slate-50/50 p-8 rounded-[2rem] border-2 border-slate-50">
            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-3">Examinee Record</p>
            <p className="font-black text-2xl text-slate-900 leading-tight">{student.name}</p>
            <p className="font-mono font-bold text-primary mt-2">{student.prfId}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase mt-4">{student.specialization} • Sem {student.semester}</p>
          </div>
          <div className="bg-slate-50/50 p-8 rounded-[2rem] border-2 border-slate-50">
            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-3">Evaluation Meta</p>
            <p className="font-black text-2xl text-slate-900 leading-tight">{assessment.title}</p>
            <p className="text-slate-600 font-bold mt-2">{course.title}</p>
            <p className="text-[10px] font-bold text-slate-400 uppercase mt-4">{assessment.type} • CIE Unit</p>
          </div>
        </section>

        <section className="space-y-16">
          {questions.length === 0 ? (
             <div className="py-32 flex flex-col items-center text-center">
                <span className="material-symbols-outlined text-6xl text-slate-100 mb-6">rate_review</span>
                <p className="text-slate-400 font-black uppercase text-xs tracking-[0.4em]">Direct Marking Component</p>
                <div className="mt-10 flex flex-col items-center gap-6 bg-slate-50 p-10 rounded-[2.5rem] border-2 border-slate-100">
                   <p className="text-slate-800 font-bold italic">This evaluation does not contain specific questions (e.g., Attendance/Viva).</p>
                   <div className="flex items-center gap-6">
                      <span className="text-xs font-black uppercase text-slate-400 tracking-widest">Aggregate Marks</span>
                      <input 
                        type="number" 
                        max={assessment.maxScore}
                        className="w-32 bg-white border-2 border-slate-200 rounded-2xl px-6 py-4 text-center font-black text-2xl text-slate-900 outline-none focus:border-primary shadow-xl"
                        value={localMarks['total'] || ''}
                        onChange={(e) => setLocalMarks({ ...localMarks, 'total': parseInt(e.target.value) || 0 })}
                      />
                   </div>
                </div>
             </div>
          ) : (
            questions.map((q, i) => (
              <div key={q.id} className="relative p-10 rounded-[3rem] bg-slate-50/20 border-2 border-slate-50">
                <div className="flex justify-between items-start mb-8">
                  <h4 className="font-black text-2xl text-slate-900 pr-20 leading-tight">Q{i + 1}. {q.text}</h4>
                  <div className="absolute top-10 right-10 text-[10px] font-black bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm uppercase tracking-widest">
                    {q.marks} MARKS MAX
                  </div>
                </div>
                
                <div className="bg-white p-10 rounded-[2rem] border-2 border-slate-100 min-h-[160px] italic text-slate-700 text-lg leading-relaxed shadow-sm">
                  {submission?.answers[q.id] || "The examinee did not provide a recorded response."}
                </div>

                <div className="mt-8 pt-8 border-t-2 border-slate-100/50 flex justify-end items-center gap-6">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Awarded Marks</span>
                  <input 
                    type="number" 
                    max={q.marks}
                    className="w-24 bg-white border-2 border-slate-200 rounded-2xl px-5 py-3 text-center font-black text-xl text-slate-900 outline-none focus:border-primary"
                    value={localMarks[q.id] || ''}
                    onChange={(e) => setLocalMarks({ ...localMarks, [q.id]: parseInt(e.target.value) || 0 })}
                  />
                </div>
              </div>
            ))
          )}
        </section>

        <footer className="mt-32 pt-12 border-t-4 border-slate-900 flex justify-between items-center text-slate-400">
           <div className="flex flex-col gap-1">
              <p className="text-[10px] font-black uppercase tracking-[0.4em]">Evaluation Proof</p>
              <p className="text-[8px] font-bold">Authenticated by FacultyMate Academic Infrastructure</p>
           </div>
           <div className="text-right">
              <div className="w-40 h-10 border-b border-slate-300 mb-2 italic text-slate-200">Signature</div>
              <p className="text-[10px] font-black uppercase tracking-widest">Authorized Examiner</p>
           </div>
        </footer>
      </div>
    </div>
  );
};

export default DocumentGrader;
