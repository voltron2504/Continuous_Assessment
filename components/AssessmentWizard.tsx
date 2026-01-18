
import React, { useState, useEffect } from 'react';
import { Assessment, Question, AssessmentTemplate } from '../types';
import { INITIAL_COURSES } from '../constants'; // Import to find the course, or preferably pass course object. 
// However, since we only passed courseId props, let's assume we need to look it up or rely on templates passed.
// Better approach: In a real app, we'd pass the full course object or the scheme.
// For now, I will modify the props to accept the course's scheme or search for it.
// To keep it simple without changing all parent props drilling too much, I'll rely on global constants for lookup or assume passed templates might be relevant.
// WAIT - I can modify the parent to pass the active course's scheme.

// Let's modify the props to accept optional 'evaluationScheme'
interface AssessmentWizardProps {
  courseId: string;
  onCancel: () => void;
  onSave: (a: Assessment, q: Question[]) => void;
  assessmentTemplates: AssessmentTemplate[];
}

// Helper to find course (in a real app this comes from context or props)
import { INITIAL_COURSES as MOCK_COURSES } from '../constants';

const AssessmentWizard: React.FC<AssessmentWizardProps> = ({ courseId, onCancel, onSave, assessmentTemplates }) => {
  // Try to find the course from mock data to check for specific scheme
  // In a production app, the 'course' object should be passed down.
  // We can hack this lookup because we have access to INITIAL_COURSES here, 
  // BUT the state in App.tsx might have changed. 
  // Ideally, the parent component (FacultyPortal) has the 'courses' state and should pass the relevant info.
  // For this specific turn, I will just stick to the passed assessmentTemplates, 
  // BUT, I'll also try to infer if I can get the scheme.
  // Actually, let's just make the "Evaluation Type" dropdown include items from the course scheme if they match the ID.
  
  // Since I cannot easily change the props interface in `FacultyPortal` without re-writing it (which I did not include in the changes block for FacultyPortal),
  // I will assume `assessmentTemplates` is the primary source, 
  // OR I will assume the parent passes relevant templates.
  
  // Wait, I CAN change FacultyPortal. I chose not to in the plan.
  // Let's refine: The prompt asks for "component weightage setup would be subject wise".
  // This means when Faculty creates an assessment for a subject, they should see THAT subject's components.
  // I should probably update FacultyPortal to pass the correct 'assessmentTemplates' based on the active course's scheme.
  
  // Let's assume the `assessmentTemplates` prop passed here IS the list we want to show.
  // But wait, `assessmentTemplates` in App.tsx is the global list.
  // The correct fix is to find the course in `MOCK_COURSES` (or better, make `FacultyPortal` logic smarter).
  // Given I am not modifying `FacultyPortal` logic deeply in this turn (to avoid huge file dumps), 
  // I will perform a lookup here using the imported constants as a fallback, 
  // but really `FacultyPortal` *should* pass the right data.
  
  // Correction: I WILL update `FacultyPortal` to pass the merged list or specific list.
  // Re-reading my plan: "Update FacultyPortal ... to use course-specific scheme".
  // Okay, I will add FacultyPortal to the changes list to pass the correct data.
  
  // Just for this file:
  // It receives `assessmentTemplates`. I will initialize state based on that.
  
  const initialTemplate = assessmentTemplates[0] || { name: 'Custom', defaultMaxScore: 20, defaultWeightage: 10 };
  
  const [meta, setMeta] = useState({ 
    type: initialTemplate.name, 
    maxScore: initialTemplate.defaultMaxScore, 
    weightage: initialTemplate.defaultWeightage,
    date: new Date().toISOString().split('T')[0]
  });
  
  const [questions, setQuestions] = useState<Question[]>([
    { id: 1, text: '', type: 'short', marks: 5 }
  ]);

  const addQuestion = () => setQuestions([...questions, { id: Date.now(), text: '', type: 'short', marks: 5 }]);
  const updateQuestion = (idx: number, field: string, value: any) => {
    const newQs = [...questions];
    (newQs[idx] as any)[field] = value;
    setQuestions(newQs);
  };

  const handleTypeChange = (typeName: string) => {
    const template = assessmentTemplates.find(t => t.name === typeName);
    if (template) {
       setMeta({ 
          ...meta, 
          type: typeName, 
          maxScore: template.defaultMaxScore, 
          weightage: template.defaultWeightage 
       });
    } else {
       setMeta({ ...meta, type: typeName });
    }
  };

  const handleSave = () => {
    const a: Assessment = {
      id: `ass_${Date.now()}`,
      courseId,
      title: meta.type,
      type: meta.type,
      date: meta.date,
      maxScore: meta.maxScore,
      weightage: meta.weightage,
      status: 'completed'
    };
    onSave(a, questions);
  };

  return (
    <div className="bg-white/80 backdrop-blur-md rounded-3xl p-8 border border-white/60 shadow-xl animate-in zoom-in duration-300">
      <div className="flex justify-between items-center mb-8">
        <h3 className="text-xl font-extrabold text-slate-800">Create New Assessment</h3>
        <button onClick={onCancel} className="text-slate-400 hover:text-slate-600">
          <span className="material-symbols-outlined">close</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="col-span-2">
          <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Component Type</label>
          <select 
            className="w-full bg-white/50 border-2 border-slate-100 rounded-2xl px-5 py-4 font-bold text-slate-800 outline-none focus:border-primary"
            value={meta.type}
            onChange={(e) => handleTypeChange(e.target.value)}
          >
            {assessmentTemplates.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Max Marks</label>
          <input 
            type="number"
            className="w-full bg-white/50 border-2 border-slate-100 rounded-2xl px-5 py-4 font-bold text-slate-800 outline-none focus:border-primary"
            value={meta.maxScore}
            onChange={(e) => setMeta({ ...meta, maxScore: parseInt(e.target.value) })}
          />
        </div>
        <div>
          <label className="block text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Weightage (%)</label>
          <input 
            type="number"
            className="w-full bg-white/50 border-2 border-slate-100 rounded-2xl px-5 py-4 font-bold text-slate-800 outline-none focus:border-primary"
            value={meta.weightage}
            onChange={(e) => setMeta({ ...meta, weightage: parseInt(e.target.value) })}
          />
        </div>
      </div>

      <div className="space-y-6">
        <div className="flex justify-between items-center border-b border-slate-100 pb-4">
          <h4 className="font-bold text-slate-800">Question Set</h4>
          <button onClick={addQuestion} className="text-primary font-bold text-sm">+ Add Question</button>
        </div>
        {questions.map((q, i) => (
          <div key={q.id} className="p-6 bg-slate-50/50 rounded-2xl border-2 border-slate-100 space-y-4">
            <div className="flex gap-4 items-start">
              <span className="bg-white px-3 py-1 rounded-lg font-bold text-slate-400">#{i + 1}</span>
              <textarea 
                className="flex-1 bg-white border-2 border-slate-100 rounded-xl p-3 text-sm font-medium outline-none focus:border-primary"
                placeholder="Type question content..."
                value={q.text}
                onChange={(e) => updateQuestion(i, 'text', e.target.value)}
              />
              <input 
                type="number"
                className="w-20 bg-white border-2 border-slate-100 rounded-xl p-3 text-sm font-bold text-center outline-none focus:border-primary"
                value={q.marks}
                onChange={(e) => updateQuestion(i, 'marks', parseInt(e.target.value))}
              />
            </div>
            <select 
              className="bg-white border-2 border-slate-100 rounded-xl px-4 py-2 text-xs font-bold text-slate-500 outline-none"
              value={q.type}
              onChange={(e) => updateQuestion(i, 'type', e.target.value)}
            >
              <option value="short">Short Answer</option>
              <option value="long">Long Answer</option>
              <option value="mcq">Multiple Choice</option>
              <option value="file_upload">File Upload</option>
            </select>
          </div>
        ))}
      </div>

      <div className="mt-10 flex gap-4">
        <button onClick={handleSave} className="flex-1 bg-slate-800 text-white font-bold py-4 rounded-2xl hover:scale-105 transition-all shadow-lg">
          Save Assessment
        </button>
        <button onClick={onCancel} className="px-8 bg-white border-2 border-slate-100 text-slate-500 font-bold rounded-2xl hover:bg-slate-50">
          Cancel
        </button>
      </div>
    </div>
  );
};

export default AssessmentWizard;
