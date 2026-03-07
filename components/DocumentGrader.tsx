import React, { useState, useRef, useEffect } from 'react';
import { Assessment, Student, Course, Submission, Question, UniversitySettings, Mark } from '../types';
import html2pdf from 'html2pdf.js';
import { getFileContent, syncFileWithRetry } from '../googleDriveService';
import { useDeviceType } from '../hooks/useDeviceType';
import { toastError, toastSuccess, toastInfo } from '../utils/toast';

interface DocumentGraderProps {
  assessment: Assessment;
  students: Student[];
  initialStudentIndex: number;
  course: Course;
  submissions: Record<string, Submission>;
  marks: Record<string, Mark>;
  questions: Question[];
  settings: UniversitySettings;
  onSaveMarks: (aId: string, sId: string, qMarks: Record<string, number>, total: number, isFinalized: boolean, answers?: Record<string, any>) => void;
  onDeleteSubmission: (sId: string) => void;
  onExit: () => void;
}

const DocumentGrader: React.FC<DocumentGraderProps> = ({
  assessment, students, initialStudentIndex, course, submissions, marks, questions, settings, onSaveMarks, onDeleteSubmission, onExit
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialStudentIndex);
  const student = students[currentIndex];
  const submissionKey = `${assessment.id}_${student.id}`;
  const submission = submissions[submissionKey];
  const mark = marks[submissionKey];

  const [localMarks, setLocalMarks] = useState<Record<string, number>>({});
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [localQuestions, setLocalQuestions] = useState<Question[]>(questions || []);
  const [loadingContent, setLoadingContent] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [reportText, setReportText] = useState("");

  // Notes Score Feature
  const [notesScore, setNotesScore] = useState<number>(mark?.notesScore || 0);
  const [useNotesScore, setUseNotesScore] = useState<boolean>(mark?.useNotesScore || false);

  const [isRosterOpen, setIsRosterOpen] = useState(false);
  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';

  const contentRef = useRef<HTMLDivElement>(null);

  // Initialize state when student changes
  useEffect(() => {
    setLocalMarks(submission?.questionMarks || (mark ? { total: mark.score } : {}));
    setAnswers(submission?.answers || {});
    setLocalQuestions(questions || []);
    setIsDirty(false);
    setReportText("");
    setNotesScore(mark?.notesScore || 0);
    setUseNotesScore(mark?.useNotesScore || false);

    // Fetch content if needed
    const fetchData = async () => {
      if (!settings?.googleAppsScriptUrl) return;

      let shouldFetchAnswers = submission && (!submission.answers || Object.keys(submission.answers).length === 0) && submission.driveFileId;
      let shouldFetchQuestions = (questions.length === 0) && assessment.driveFileId;

      if (shouldFetchAnswers || shouldFetchQuestions) {
        setLoadingContent(true);
        try {
          if (shouldFetchAnswers) {
            const fetchedAnswers = await getFileContent(submission!.driveFileId!, settings.googleAppsScriptUrl!);
            if (fetchedAnswers) setAnswers(fetchedAnswers);
          }
          if (shouldFetchQuestions) {
            const fetchedQs = await getFileContent(assessment.driveFileId!, settings.googleAppsScriptUrl!);
            if (fetchedQs) setLocalQuestions(fetchedQs);
          }
        } catch (err) {
          setFetchError("Error fetching content from Drive.");
        } finally {
          setLoadingContent(false);
        }
      }
    };

    fetchData();
  }, [currentIndex, assessment, questions, settings, submission, mark]);

  // Auto-grade Quiz
  useEffect(() => {
    if (assessment.type === 'Quiz' && localQuestions.length > 0 && Object.keys(answers).length > 0) {
      const newMarks: Record<string, number> = {};
      localQuestions.forEach(q => {
        if (q.correctAnswer && answers[q.id] === q.correctAnswer) {
          newMarks[q.id] = q.marks;
        } else {
          newMarks[q.id] = 0;
        }
      });
      setLocalMarks(newMarks);
    }
  }, [assessment.type, localQuestions, answers]);

  const totalScore = (Object.values(localMarks) as number[]).reduce((a: number, b: number) => a + (b || 0), 0);
  const isFinalized = mark?.isFinalized || false;

  const effectiveScore = useNotesScore ? notesScore : totalScore;

  const handleSave = (finalize: boolean = false) => {
    if (finalize && !window.confirm("Are you sure you want to FINALIZE this evaluation? Marks will be locked.")) return;
    // Save notesScore/useNotesScore flags alongside marks
    const extraAnswers = { ...answers, _useNotesScore: useNotesScore, _notesScore: notesScore };
    onSaveMarks(assessment.id, student.id, localMarks, effectiveScore, finalize, extraAnswers);
    setIsDirty(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !settings.googleAppsScriptUrl) return;

    const ext = file.name.split('.').pop();
    // Rename: StudentName_Component_Subject.ext
    const fileName = `${student.name.replace(/\s+/g, '_')}_${assessment.type.replace(/\s+/g, '_')}_${course.code}.${ext}`;
    const path = [settings.name, settings.school, course.title, assessment.type, student.name];

    setLoadingContent(true);
    try {
      const fileId = await syncFileWithRetry(file, fileName, path, settings.googleAppsScriptUrl, submission?.driveFileId, {
        maxAttempts: 3,
        baseDelayMs: 1000,
        onRetry: (attempt, maxAttempts) => {
          toastInfo(`Upload interrupted. Retrying (${attempt}/${maxAttempts})...`);
        }
      });
      // Update submission with new file ID 

      // Store locally to be saved on 'Save Draft'
      // Note: We need to ensure we save this fileId to the submission record!
      setAnswers({ ...answers, uploadedFileId: fileId, uploadedFileName: fileName });
      toastSuccess("File uploaded successfully! Click 'Save Draft' to persist.");
      setIsDirty(true);
    } catch (err) {
      toastError('File upload failed. Please try again.');
    } finally {
      setLoadingContent(false);
    }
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

  return (
    <div className="fixed inset-0 bg-slate-100 z-50 overflow-y-auto selection:bg-primary/20">
      <div className="bg-white border-b-2 border-slate-100 sticky top-0 px-4 md:px-6 py-4 flex flex-wrap justify-between items-center gap-4 shadow-md z-[60]">
        <div className="flex items-center gap-2 md:gap-4">
          <button onClick={onExit} className="size-10 shrink-0 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors">
            <span className="material-symbols-outlined text-slate-400">arrow_back</span>
          </button>
          {(isMobile || isTablet) && (
            <button onClick={() => setIsRosterOpen(!isRosterOpen)} className="size-10 shrink-0 rounded-full flex items-center justify-center hover:bg-slate-100 transition-colors">
              <span className="material-symbols-outlined text-slate-400">group</span>
            </button>
          )}
          <div className="flex flex-col">
            <h2 className="font-black text-sm md:text-lg text-slate-800 tracking-tight truncate max-w-[150px] md:max-w-max">{assessment.title}</h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{course.code}</p>
          </div>
        </div>

        {/* Notes Score Panel — only shown when allowNotesUpload is true */}
        {assessment.allowNotesUpload && (
          <div className="flex items-center gap-3 px-4 py-2 rounded-2xl bg-blue-50 border border-blue-200">
            <span className="material-symbols-outlined text-blue-500 text-lg">description</span>
            <div className="flex flex-col">
              <p className="text-[9px] font-black uppercase tracking-widest text-blue-600">Scoring Mode</p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  onClick={() => { setUseNotesScore(false); setIsDirty(true); }}
                  className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg transition-all ${!useNotesScore ? 'bg-slate-900 text-white' : 'text-slate-500 hover:bg-slate-100'
                    }`}
                >
                  Q&A Marks
                </button>
                <span className="text-slate-300 text-xs">|</span>
                <button
                  onClick={() => { setUseNotesScore(true); setIsDirty(true); }}
                  className={`text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg transition-all ${useNotesScore ? 'bg-blue-600 text-white' : 'text-slate-500 hover:bg-blue-50'
                    }`}
                >
                  Notes Score
                </button>
              </div>
            </div>
            {useNotesScore && (
              <div className="flex items-center gap-2 ml-2 pl-3 border-l border-blue-200">
                <input
                  type="number"
                  step="0.5"
                  min={0}
                  max={assessment.maxScore}
                  disabled={isFinalized}
                  className="w-16 border-2 border-blue-300 bg-white rounded-xl p-2 text-center font-black text-lg text-blue-700 outline-none focus:border-blue-500 transition-all"
                  value={notesScore}
                  onChange={(e) => { setNotesScore(Math.max(0, Math.min(parseFloat(e.target.value) || 0, assessment.maxScore))); setIsDirty(true); }}
                />
                <span className="text-[10px] font-black text-blue-400">/ {assessment.maxScore}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex gap-4 items-center">
          <div className="bg-slate-100 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest border border-slate-200">
            Score: <span className="text-primary text-lg ml-2">{effectiveScore}</span> <span className="text-slate-300">/ {assessment.maxScore}</span>
            {useNotesScore && <span className="ml-2 text-[8px] text-blue-500 uppercase font-bold">(Notes)</span>}
          </div>
          {!isFinalized ? (
            <>
              <button onClick={() => handleSave(false)} className="px-6 py-2 rounded-xl font-bold text-xs uppercase tracking-widest text-slate-500 hover:bg-slate-100 transition-all">
                Save Draft
              </button>
              <button onClick={() => handleSave(true)} className="bg-slate-900 text-white px-6 py-2 rounded-xl font-black text-xs uppercase tracking-widest shadow-lg hover:scale-105 transition-all">
                Finalize
              </button>
            </>
          ) : (
            <span className="bg-green-100 text-green-600 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-widest border border-green-200 flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">lock</span> Finalized
            </span>
          )}
        </div>
      </div>

      {/* Body Layout */}
      <div className="flex min-h-[calc(100vh-80px)]">
        {/* Left Sidebar Roster */}
        {(isMobile || isTablet) ? (
          <>
            <div className={`fixed inset-0 z-[40] bg-black/50 backdrop-blur-sm transition-opacity duration-300 ${isRosterOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`} onClick={() => setIsRosterOpen(false)} />
            <div className={`fixed top-[73px] left-0 bottom-0 z-[50] w-80 bg-white shadow-2xl transition-transform duration-300 ${isRosterOpen ? 'translate-x-0' : '-translate-x-full'} flex flex-col`}>
              <div className="p-6 border-b border-slate-50">
                <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">Submission Roster</h3>
                <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold">{students.length} Students Enrolled</p>
              </div>
              <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1">
                {students.map((s, i) => {
                  const hasSub = !!submissions[`${assessment.id}_${s.id}`];
                  const isGraded = marks[`${assessment.id}_${s.id}`]?.status === 'graded';
                  const isActive = currentIndex === i;

                  return (
                    <button
                      key={s.id}
                      onClick={() => {
                        if (isDirty && !window.confirm("You have unsaved changes. Discard them?")) return;
                        setCurrentIndex(i);
                        setIsRosterOpen(false);
                      }}
                      className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all group ${isActive ? 'bg-primary/10 text-primary border border-primary/20 shadow-sm' : 'hover:bg-slate-50 border border-transparent text-slate-600'}`}
                    >
                      <div className="relative">
                        <div className={`size-10 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-offset-2 transition-all ${isActive ? 'ring-primary' : 'ring-transparent'}`}>
                          <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${s.name}`} alt={s.name} className="rounded-full" />
                        </div>
                        {hasSub && <span className="absolute -bottom-1 -right-1 block h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-white"></span>}
                      </div>
                      <div className="flex flex-col items-start min-w-0">
                        <span className="text-xs font-black truncate w-full flex-1 text-left overflow-hidden">{s.name}</span>
                        <span className={`text-[9px] font-bold uppercase tracking-wider ${isActive ? 'text-primary/60' : 'text-slate-400'}`}>{s.prfId}</span>
                      </div>
                      {isGraded && <span className="material-symbols-outlined text-green-500 text-sm ml-auto">verified</span>}
                    </button>
                  );
                })}
              </div>
              <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2 text-[8px] font-black uppercase tracking-widest text-slate-400">
                  <span className="size-2 rounded-full bg-green-500"></span> Submitted
                </div>
                <div className="flex items-center gap-2 text-[8px] font-black uppercase tracking-widest text-slate-400">
                  <span className="size-2 rounded-full bg-slate-200"></span> Pending
                </div>
              </div>
            </div>
          </>
        ) : (
          <div className="w-80 shrink-0 bg-white border-r-2 border-slate-100 flex flex-col sticky top-[81px] h-[calc(100vh-81px)] overflow-hidden">
            <div className="p-6 border-b border-slate-50">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-slate-400">Submission Roster</h3>
              <p className="text-[10px] text-slate-400 mt-1 uppercase font-bold">{students.length} Students Enrolled</p>
            </div>
            <div className="flex-1 overflow-y-auto custom-scrollbar p-3 space-y-1">
              {students.map((s, i) => {
                const hasSub = !!submissions[`${assessment.id}_${s.id}`];
                const isGraded = marks[`${assessment.id}_${s.id}`]?.status === 'graded';
                const isActive = currentIndex === i;

                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      if (isDirty && !window.confirm("You have unsaved changes. Discard them?")) return;
                      setCurrentIndex(i);
                    }}
                    className={`w-full flex items-center gap-4 p-4 rounded-2xl transition-all group ${isActive ? 'bg-primary/10 text-primary border border-primary/20 shadow-sm' : 'hover:bg-slate-50 border border-transparent text-slate-600'}`}
                  >
                    <div className="relative">
                      <div className={`size-10 rounded-full flex items-center justify-center font-bold text-xs ring-2 ring-offset-2 transition-all ${isActive ? 'ring-primary' : 'ring-transparent'}`}>
                        <img src={`https://api.dicebear.com/7.x/initials/svg?seed=${s.name}`} alt={s.name} className="rounded-full" />
                      </div>
                      {hasSub && <span className="absolute -bottom-1 -right-1 block h-3.5 w-3.5 rounded-full bg-green-500 border-2 border-white"></span>}
                    </div>
                    <div className="flex flex-col items-start min-w-0 max-w-[150px]">
                      <span className="text-xs font-black truncate w-full flex-1 text-left">{s.name}</span>
                      <span className={`text-[9px] font-bold uppercase tracking-wider ${isActive ? 'text-primary/60' : 'text-slate-400'}`}>{s.prfId}</span>
                    </div>
                    {isGraded && <span className="material-symbols-outlined text-green-500 text-sm ml-auto">verified</span>}
                  </button>
                );
              })}
            </div>
            <div className="p-4 bg-slate-50 border-t border-slate-100 grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 text-[8px] font-black uppercase tracking-widest text-slate-400">
                <span className="size-2 rounded-full bg-green-500"></span> Submitted
              </div>
              <div className="flex items-center gap-2 text-[8px] font-black uppercase tracking-widest text-slate-400">
                <span className="size-2 rounded-full bg-slate-200"></span> Pending
              </div>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <div className="flex-1 bg-slate-50/50">
          <div ref={contentRef} className="w-[95%] max-w-[1500px] mx-auto my-10 bg-white p-[40px] md:p-[60px] shadow-xl shadow-slate-200/50 min-h-[1100px] text-black font-serif border border-slate-100 rounded-3xl">
            <header className="text-center mb-8">
              {settings.headerImageUrl && <img src={settings.headerImageUrl} alt="Header" className="max-h-[85px] mx-auto mb-4" />}
              <div className="border-b-2 border-black pb-5 mb-5">
                <h1 className="text-[22pt] font-bold uppercase m-0">{settings.name || 'University Name'}</h1>
                <h2 className="text-[16pt] font-bold m-0 mt-2 text-slate-800">{settings.school || 'School'}</h2>
                <h3 className="text-[14pt] font-bold uppercase m-0 mt-4">{assessment.type}</h3>
              </div>
            </header>

            <section className="mb-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-[11pt]">
              <div className="grid grid-cols-2 gap-x-8 gap-y-1">
                <div><strong>Student:</strong> {student.name}</div>
                <div><strong>Enrollment:</strong> {student.prfId}</div>
                <div><strong>Subject:</strong> {course.title}</div>
                <div><strong>Date:</strong> {new Date().toLocaleDateString()}</div>
              </div>

              {submission?.notesDriveFileId && (
                <a
                  href={`https://drive.google.com/file/d/${submission.notesDriveFileId}/view`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 px-5 py-2.5 bg-blue-50 border-2 border-blue-200 text-blue-700 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-100 transition-all shadow-sm"
                >
                  <span className="material-symbols-outlined text-sm">description</span>
                  View Handwritten Notes
                </a>
              )}
            </section>

            <section className="space-y-6">
              {/* Task Instructions */}
              {(assessment.type.toLowerCase().includes('field visit') || assessment.type.toLowerCase().includes('student driven') || assessment.type.toLowerCase().includes('literature review') || assessment.type.toLowerCase().includes('book review')) && (
                <div className="mb-8 p-6 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 break-inside-avoid">
                  {/* Task Instructions */}
                  <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                    <h4 className="font-bold mb-2 text-blue-800 flex items-center gap-2">
                      <span className="material-symbols-outlined text-sm">info</span>
                      Task Instructions
                    </h4>
                    <p className="text-sm text-blue-700">
                      {assessment.type.toLowerCase().includes('field visit') && 'Submit a detailed report of your field visit including observations, learnings, and key takeaways. Attach any supporting documents or photos.'}
                      {assessment.type.toLowerCase().includes('student driven') && 'Document your student-driven activity with objectives, methodology, outcomes, and self-reflection. Include evidence of your work.'}
                      {assessment.type.toLowerCase().includes('literature') && 'Provide a comprehensive review of the literature/book including summary, critical analysis, key arguments, and your perspective.'}
                      {assessment.type.toLowerCase().includes('book review') && 'Submit your book review with summary, critical analysis, and personal insights. Reference key chapters and themes.'}
                    </p>
                  </div>
                  <h4 className="font-bold mb-4 uppercase text-xs tracking-widest text-slate-500">Report Submission</h4>
                  {!isFinalized ? (
                    <div className="space-y-4">
                      <textarea
                        className="w-full p-4 border rounded-xl text-sm font-sans"
                        rows={6}
                        placeholder="Paste report content here..."
                        value={reportText || answers['reportText'] || ''}
                        onChange={(e) => { setReportText(e.target.value); setAnswers({ ...answers, reportText: e.target.value }); setIsDirty(true); }}
                      />
                      <div className="flex items-center gap-4">
                        <span className="text-xs font-bold text-slate-400">OR</span>
                        <input type="file" accept=".pdf,.docx" onChange={handleFileUpload} className="text-sm" />
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 bg-white border rounded-xl">
                      {answers['reportText'] ? <p className="whitespace-pre-wrap">{answers['reportText']}</p> : <p className="italic text-slate-400">No text content.</p>}
                      {answers['uploadedFileName'] && <p className="mt-2 font-bold text-primary flex items-center gap-2"><span className="material-symbols-outlined">attachment</span> {answers['uploadedFileName']}</p>}
                    </div>
                  )}
                </div>
              )}

              {loadingContent ? (
                <div className="py-20 flex flex-col items-center gap-4 text-slate-400">
                  <span className="animate-spin material-symbols-outlined text-4xl">sync</span>
                  <p className="font-bold text-xs uppercase tracking-widest">Fetching Content from Drive...</p>
                </div>
              ) : fetchError ? (
                <div className="py-20 flex flex-col items-center gap-4 text-red-400">
                  <span className="material-symbols-outlined text-4xl">error</span>
                  <p className="font-bold text-xs uppercase tracking-widest">{fetchError}</p>
                </div>
              ) : (
                localQuestions.length === 0 ? (
                  <div className="text-center py-10 italic border rounded-xl bg-slate-50">
                    <p className="mb-4 font-bold text-slate-500">Direct Grading Component</p>
                    <div className="flex items-center justify-center gap-4">
                      <strong>Score:</strong>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max={assessment.maxScore}
                        disabled={isFinalized}
                        className="w-24 border-2 border-slate-300 p-2 text-center font-bold text-xl rounded-lg"
                        value={localMarks['total'] || ''}
                        onChange={(e) => { setLocalMarks({ ...localMarks, 'total': Math.max(0, parseFloat(e.target.value) || 0) }); setIsDirty(true); }}
                      />
                      <span className="text-slate-400">/ {assessment.maxScore}</span>
                    </div>
                  </div>
                ) : (
                  localQuestions.map((q, i) => (
                    <div key={q.id} className="p-8 border-2 border-slate-100 rounded-2xl bg-white space-y-6 break-inside-avoid">
                      <div className="flex justify-between items-start gap-4">
                        <div className="flex-1">
                          <span className="text-[9pt] font-black uppercase tracking-[0.2em] text-primary/40 mb-2 block">Question {i + 1}</span>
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
                                  (e.target as HTMLImageElement).parentElement!.style.display = 'none';
                                }}
                              />
                            </div>
                          )}
                        </div>
                        <div className="text-[10pt] font-black text-slate-300 whitespace-nowrap">{q.marks} PTS</div>
                      </div>

                      {q.options ? (
                        <div className="grid grid-cols-2 gap-3 pl-4">
                          {q.options.map((opt, idx) => (
                            <div key={idx} className={`p-4 rounded-xl border text-[11pt] flex items-center gap-3 ${answers[q.id] === opt ? 'bg-primary/5 border-primary/20 text-primary font-bold shadow-sm' : 'bg-slate-50 border-slate-100 text-slate-600'}`}>
                              <span className="size-6 rounded-full bg-white border border-inherit flex items-center justify-center text-[10px] font-black">{String.fromCharCode(65 + idx)}</span>
                              {opt}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="mb-4 italic text-[11pt] pl-4 text-slate-800 whitespace-pre-wrap border-l-2 border-slate-200 ml-2">
                          {answers[q.id] || "No response recorded."}
                        </div>
                      )}

                      <div className="flex justify-end items-center gap-3">
                        <span className="text-[9pt] font-black uppercase tracking-widest text-slate-400">Marks:</span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max={q.marks}
                          disabled={isFinalized || assessment.type.toLowerCase().includes('quiz')}
                          className={`w-16 border rounded-lg p-1 text-center font-bold ${assessment.type.toLowerCase().includes('quiz') ? 'bg-slate-100 text-slate-500 cursor-not-allowed border-slate-200' : 'border-slate-300 text-slate-800'}`}
                          value={localMarks[q.id] || 0}
                          onChange={(e) => { setLocalMarks({ ...localMarks, [q.id]: Math.max(0, parseFloat(e.target.value) || 0) }); setIsDirty(true); }}
                        />
                        <span className="text-slate-400 text-sm">/ {q.marks}</span>
                      </div>
                    </div>
                  ))
                )
              )}
            </section>

            <footer className="mt-16 pt-8 border-t-2 border-black flex justify-between items-end">
              <div className="text-right ml-auto">
                <div className="w-48 border-b border-black mb-1"></div>
                <p className="text-[10pt] font-bold uppercase">Examiner Signature</p>
                {isFinalized && <p className="text-[8pt] text-slate-500 mt-1">Digitally Signed by {mark?.evaluatedBy} on {new Date(mark?.evaluatedAt!).toLocaleDateString()}</p>}
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DocumentGrader;
