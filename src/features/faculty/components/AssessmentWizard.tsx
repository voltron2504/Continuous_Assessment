import React, { useState, useEffect, useRef } from 'react';
import { Assessment, Question, AssessmentTemplate } from '../../../shared/types/types';
import { useAppContext } from '../../../shared/context/AppContext';
import { getAssessmentTypeDisplayName } from '../../../shared/utils/assessmentType';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';

interface AssessmentWizardProps {
  assessmentTemplates?: AssessmentTemplate[];
  courseId: string;
  onCancel: () => void;
  onSave?: (a: Assessment, q: Question[]) => void;
  assessmentToEdit?: Assessment | null;
  questionsForAssessment?: Question[];
  defaultSubjectMaxScore?: number;
  siblingAssessments?: Assessment[];
}

const AssessmentWizard: React.FC<AssessmentWizardProps> = ({
  assessmentTemplates: propAssessmentTemplates,
  courseId,
  onCancel,
  onSave,
  assessmentToEdit,
  questionsForAssessment,
  defaultSubjectMaxScore = 40,
  siblingAssessments = [],
}) => {
  const { assessmentTemplates, settings } = useAppContext();
  const templateOptions =
    propAssessmentTemplates && propAssessmentTemplates.length > 0
      ? propAssessmentTemplates
      : assessmentTemplates;
  const initialTemplate = templateOptions[0] || {
    id: 'custom',
    name: 'Custom',
    defaultMaxScore: 4,
  };
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [subjectMaxScore, setSubjectMaxScore] = useState(defaultSubjectMaxScore);

  const [isProcessing, setIsProcessing] = useState(false);
  const [showSmartFillInfo, setShowSmartFillInfo] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const isPublished = Boolean(assessmentToEdit?.published);

  // Helper to determine group
  const getGroup = (type: string) => {
    const t = type.toLowerCase();
    if (t.includes('viva') || t.includes('attendance')) return 'B';
    if (t.includes('quiz')) return 'C';
    if (t.includes('field') || t.includes('student') || t.includes('literature')) return 'D';
    return 'A'; // Default Group A
  };

  const [meta, setMeta] = useState({
    type: assessmentToEdit?.title || initialTemplate.name,
    maxScore:
      assessmentToEdit?.maxScore ||
      (initialTemplate.name.toLowerCase().includes('attendance')
        ? (defaultSubjectMaxScore / 10) * 2
        : defaultSubjectMaxScore / 10),
    date: assessmentToEdit?.date || new Date().toISOString().split('T')[0],
    timeLimit: assessmentToEdit?.timeLimit || 30,
    deadline: assessmentToEdit?.deadline || '',
    allowNotesUpload: assessmentToEdit ? (assessmentToEdit.allowNotesUpload ?? false) : true,
  });

  const group = getGroup(meta.type);
  const siblingTotal = siblingAssessments
    .filter((item) => item.id !== assessmentToEdit?.id)
    .reduce((sum, item) => sum + Number(item.maxScore || 0), 0);
  const projectedTotal = siblingTotal + Number(meta.maxScore || 0);
  const remainingScore = defaultSubjectMaxScore - projectedTotal;

  // Calculate scores whenever subjectMaxScore changes
  useEffect(() => {
    if (!assessmentToEdit) {
      const lowerType = meta.type.toLowerCase();
      let newMax = 4;
      if (lowerType.includes('attendance')) {
        newMax = (subjectMaxScore / 10) * 2;
      } else {
        newMax = subjectMaxScore / 10;
      }
      // Round to 1 decimal if needed, but usually these are integers (4, 8)
      setMeta((prev) => ({ ...prev, maxScore: newMax }));
    }
  }, [subjectMaxScore, meta.type, assessmentToEdit]);

  // Initialize questions - properly handle editing case
  const getInitialQuestions = (): Question[] => {
    if (questionsForAssessment && questionsForAssessment.length > 0) {
      return questionsForAssessment;
    }

    // Default Questions based on Group
    const g = getGroup(meta.type);
    if (g === 'B') return []; // No questions for Group B
    if (g === 'C')
      return [
        {
          id: `q_${Date.now()}`,
          text: 'Question 1',
          type: 'mcq',
          marks: meta.maxScore,
          options: ['', '', '', ''],
          correctAnswer: '',
        },
      ];
    return [{ id: `q_${Date.now()}`, text: 'Question 1', type: 'long', marks: meta.maxScore }];
  };

  const [questions, setQuestions] = useState<Question[]>(getInitialQuestions);

  // Sync questions when questionsForAssessment changes (for editing)
  useEffect(() => {
    if (assessmentToEdit?.id && questionsForAssessment && questionsForAssessment.length > 0) {
      setQuestions(questionsForAssessment);
    }
  }, [assessmentToEdit?.id, questionsForAssessment]);

  // Sync meta when assessmentToEdit changes
  useEffect(() => {
    if (assessmentToEdit) {
      setMeta({
        type: assessmentToEdit.title,
        maxScore: assessmentToEdit.maxScore,
        date: assessmentToEdit.date,
        timeLimit: assessmentToEdit.timeLimit || 30,
        deadline: assessmentToEdit.deadline || '',
        allowNotesUpload: assessmentToEdit.allowNotesUpload ?? false,
      });
    }
  }, [assessmentToEdit]);

  const addQuestion = () => {
    const g = getGroup(meta.type);
    // Initialize with 'long' as a safe default which we override immediately
    const newQ: Question = {
      id: `q_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      text: '',
      marks: 5,
      type: 'long',
    };

    if (g === 'C') {
      newQ.type = 'mcq';
      newQ.options = ['', '', '', ''];
      newQ.correctAnswer = '';
    } else if (g === 'D') {
      newQ.type = 'long'; // Default to long, user can toggle to file
    } else {
      newQ.type = 'long'; // Group A enforced
    }

    setQuestions([...questions, newQ]);
  };

  const removeQuestion = (idx: number) => {
    if (questions.length > 1) {
      setQuestions(questions.filter((_, i) => i !== idx));
    }
  };

  const updateQuestion = (idx: number, field: string, value: any) => {
    setQuestions((prevQuestions) =>
      prevQuestions.map((q, i) => (i === idx ? { ...q, [field]: value } : q)),
    );
  };

  const handleTypeChange = (typeName: string) => {
    const lowerType = typeName.toLowerCase();

    // Auto-Calculate Max Score based on Subject Total
    // Rule: Attendance = 2x unit, Others = 1x unit. Unit = Total / 10.
    const unitMark = subjectMaxScore / 10;
    const newMaxScore = lowerType.includes('attendance') ? unitMark * 2 : unitMark;
    const newGroup = getGroup(typeName);

    setMeta({
      ...meta,
      type: typeName,
      maxScore: newMaxScore,
    });

    // Reset questions based on new group
    if (newGroup === 'B') {
      setQuestions([]);
    } else if (newGroup === 'C') {
      setQuestions([
        {
          id: `q_${Date.now()}_quiz`,
          text: 'Question 1',
          type: 'mcq',
          marks: newMaxScore / 4,
          options: ['', '', '', ''],
          correctAnswer: '',
        },
      ]);
    } else {
      // Group A and D defaults
      setQuestions([
        {
          id: `q_${Date.now()}_default`,
          text: 'Question 1',
          type: 'long',
          marks: newMaxScore,
        },
      ]);
    }
  };

  // Smart Fill - Parse questions from document text
  const parseQuestionsFromText = (text: string): Question[] => {
    const extractedQuestions: Question[] = [];

    // Try pattern matching first
    const lines = text.split('\n');
    let currentQuestion = '';
    let currentOptions: string[] = [];
    let currentAnswer = '';
    let questionNumber = 0;
    let inQuestionBlock = false;

    const saveCurrentQuestion = () => {
      if (currentQuestion) {
        const marksMatch = currentQuestion.match(/\[(\d+)\s*(?:marks?|pts?|points?)?\]/i);
        const marks = marksMatch ? parseInt(marksMatch[1]) : 5;
        const cleanText = currentQuestion
          .replace(/\[(\d+)\s*(?:marks?|pts?|points?)?\]/gi, '')
          .trim();

        if (cleanText.length > 3) {
          const questionObj: Question = {
            id: Date.now() + questionNumber + Math.random(),
            text: cleanText,
            type: cleanText.length > 200 ? 'long' : 'short',
            marks: marks,
          };

          // If we have options, it's an MCQ
          if (currentOptions.length > 0) {
            questionObj.type = 'mcq';
            questionObj.options = [...currentOptions];
            questionObj.correctAnswer = currentAnswer;
          }

          extractedQuestions.push(questionObj);
        }
      }
      // Reset for next question
      currentQuestion = '';
      currentOptions = [];
      currentAnswer = '';
    };

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed) continue;

      // Check if line starts a new numbered question (1., Q1., Question 1:)
      const numberedQuestionMatch =
        trimmed.match(/^(?:Q\.?\s*)?(\d+)[.)]\s*(.+)/i) ||
        trimmed.match(/^Question\s*(\d+)[:.)]\s*(.+)/i);

      // Check if line is an MCQ option (A), B), C), D) etc.)
      const optionMatch = trimmed.match(/^([A-Z])\)\s*(.+)/i);

      // Check if line is an answer (ANSWER: A or ANSWER: D) etc.)
      const answerMatch = trimmed.match(/^ANSWER:\s*([A-Z])\)?/i);

      // Check if line looks like a standalone question (ends with ? or starts with question words)
      const isStandaloneQuestion =
        (trimmed.length > 10 && trimmed.endsWith('?')) ||
        /^(what|why|how|which|when|where|who|explain|describe|define|discuss|compare|list|state|write|identify|name)/i.test(
          trimmed,
        );

      if (numberedQuestionMatch) {
        // Save previous question if exists
        saveCurrentQuestion();

        // Start new question
        questionNumber++;
        currentQuestion = numberedQuestionMatch[2];
        inQuestionBlock = true;
      } else if (optionMatch) {
        // If we see an option but no question yet, try to find question from previous non-option line
        if (!inQuestionBlock && !currentQuestion) {
          // Look back for the question text
          for (let j = i - 1; j >= 0; j--) {
            const prevLine = lines[j].trim();
            if (prevLine && !prevLine.match(/^([A-Z])\)\s*/i) && !prevLine.match(/^ANSWER:/i)) {
              currentQuestion = prevLine;
              inQuestionBlock = true;
              questionNumber++;
              break;
            }
          }
        }

        // Add option to current question
        if (inQuestionBlock || currentQuestion) {
          inQuestionBlock = true;
          const optionText = optionMatch[2].trim();
          currentOptions.push(optionText);
        }
      } else if (answerMatch) {
        // Set correct answer
        const answerLetter = answerMatch[1].toUpperCase();
        const answerIndex = answerLetter.charCodeAt(0) - 'A'.charCodeAt(0);
        if (answerIndex >= 0 && answerIndex < currentOptions.length) {
          currentAnswer = currentOptions[answerIndex];
        }
        // After ANSWER line, save the question and reset
        saveCurrentQuestion();
        inQuestionBlock = false;
      } else if (isStandaloneQuestion && !inQuestionBlock) {
        // Save any previous question first
        if (currentQuestion) {
          saveCurrentQuestion();
        }
        // This could be a new standalone question - wait to see if options follow
        currentQuestion = trimmed;
        inQuestionBlock = true;
        questionNumber++;
      } else if (currentQuestion && inQuestionBlock && currentOptions.length === 0) {
        // Continuation of question text (only if we haven't started collecting options)
        currentQuestion += ' ' + trimmed;
      }
    }

    // Don't forget the last question
    saveCurrentQuestion();

    // If no patterns matched, try splitting by line and filtering valid questions
    if (extractedQuestions.length === 0) {
      const sentences = text.split(/[.\n]+/).filter((s) => s.trim().length > 10);
      sentences.slice(0, 10).forEach((sentence, idx) => {
        const trimmed = sentence.trim();
        if (
          trimmed.endsWith('?') ||
          /^(what|why|how|explain|describe|define|discuss|compare|list|state|write)/i.test(trimmed)
        ) {
          extractedQuestions.push({
            id: Date.now() + idx + Math.random(),
            text: trimmed,
            type: 'short',
            marks: 5,
          });
        }
      });
    }

    return extractedQuestions;
  };

  // Handle file upload for Smart Fill
  const handleSmartFill = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);

    try {
      const text = await file.text();
      const extracted = parseQuestionsFromText(text);

      if (extracted.length > 0) {
        const g = getGroup(meta.type);
        // Enforce types based on group
        const typedExtracted = extracted.map((q) => {
          const baseQ = { ...q };
          if (g === 'C') {
            baseQ.type = 'mcq';
            // Only set defaults if options weren't parsed from the text
            if (!baseQ.options || baseQ.options.length === 0) {
              baseQ.options = ['', '', '', ''];
              baseQ.correctAnswer = '';
            }
            // Ensure we have at least 4 options for MCQ
            if (baseQ.options && baseQ.options.length < 4) {
              while (baseQ.options.length < 4) {
                baseQ.options.push('');
              }
            }
          } else {
            // Group A or D
            baseQ.type = 'long';
          }
          return baseQ;
        });

        // Merge with existing questions or replace empty ones
        const hasOnlyEmptyQuestions = questions.every((q) => !q.text.trim());

        if (hasOnlyEmptyQuestions) {
          setQuestions(typedExtracted);
        } else {
          setQuestions([...questions, ...typedExtracted]);
        }

        toastSuccess(`Smart Fill extracted ${typedExtracted.length} questions from the document.`);
      } else {
        toastInfo(
          'Could not extract questions. Ensure your document has numbered questions like "1. Question" or "Q1. Question".',
        );
      }
    } catch (error) {
      console.error('Error reading file:', error);
      toastError('Error reading file. Please try a different format.');
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Validate questions before save
  const validateQuestions = (): boolean => {
    const errors: string[] = [];

    if (projectedTotal > defaultSubjectMaxScore) {
      errors.push(
        `Component total would become ${projectedTotal}, which exceeds the subject limit of ${defaultSubjectMaxScore}.`,
      );
    }

    // Group B: No validation needed for questions
    if (group === 'B') {
      setValidationErrors(errors);
      return errors.length === 0;
    }

    // Check if at least one question has text
    const questionsWithText = questions.filter((q) => q.text.trim().length > 0);
    if (questionsWithText.length === 0) {
      errors.push('At least one question is required with text content.');
    }

    // Check each question for empty text and marks validation
    questions.forEach((q, i) => {
      if (!q.text.trim()) {
        errors.push(`Question #${i + 1} is empty. Please fill in all question fields.`);
      }
      if (!q.marks || q.marks <= 0) {
        errors.push(`Question #${i + 1} must have marks greater than 0.`);
      }
      if (q.marks > meta.maxScore) {
        errors.push(
          `Question #${i + 1} marks (${q.marks}) exceed component max marks (${meta.maxScore}).`,
        );
      }
    });

    // Check total marks don't exceed max score
    const total = questions.reduce((sum, q) => sum + (q.marks || 0), 0);
    if (total > meta.maxScore) {
      errors.push(`Total question marks (${total}) exceed component max marks (${meta.maxScore}).`);
    }

    setValidationErrors(errors);
    return errors.length === 0;
  };

  const handleSave = () => {
    // Clear previous errors
    setValidationErrors([]);

    // Validate
    if (!validateQuestions()) {
      return; // Don't save if validation fails
    }

    // Filter out empty questions before saving, unless it's Group B (where questions are not expected)
    const validQuestions = questions.filter((q) => q.text.trim().length > 0 || group === 'B');

    const a: Assessment = {
      id: assessmentToEdit?.id || `ass_${Date.now()}`,
      courseId,
      title: meta.type,
      type: meta.type,
      date: meta.date,
      maxScore: meta.maxScore,
      status: 'completed',
      timeLimit: group === 'B' ? 0 : meta.timeLimit,
      deadline: group === 'B' ? null : meta.deadline || null,
      allowNotesUpload: meta.allowNotesUpload,
      published: assessmentToEdit?.published ?? false,
      session: assessmentToEdit?.session || settings?.academicSession || '',
    } as any;

    onSave?.(a, validQuestions);
  };

  // Calculate total marks
  const totalMarks = questions.reduce((sum, q) => sum + (q.marks || 0), 0);

  return (
    <div className="bg-white dark:bg-slate-800 backdrop-blur-md rounded-3xl p-8 border border-white/60 dark:border-slate-700 shadow-xl animate-in zoom-in duration-300 w-full">
      <div className="flex justify-between items-center mb-6 lg:mb-8 border-b border-slate-100 dark:border-slate-700 pb-4">
        <button
          onClick={onCancel}
          className="lg:hidden size-10 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center justify-center transition-colors mr-3 shrink-0"
        >
          <span className="material-symbols-outlined text-slate-600 dark:text-slate-300">
            arrow_back
          </span>
        </button>
        <h3 className="text-xl lg:text-2xl font-black text-slate-800 dark:text-white uppercase tracking-tight flex-1 truncate">
          {assessmentToEdit ? 'Edit Component' : 'New Component'}
        </h3>
        <button
          onClick={onCancel}
          className="hidden lg:flex size-10 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 items-center justify-center transition-colors"
        >
          <span className="material-symbols-outlined text-slate-400">close</span>
        </button>
      </div>

      {validationErrors.length > 0 && (
        <div className="mb-8 p-5 bg-red-50 dark:bg-red-900/20 border-l-4 border-red-500 rounded-xl shadow-sm">
          <div className="flex items-start gap-4">
            <span className="material-symbols-outlined text-red-500 mt-0.5">warning</span>
            <div className="flex-1">
              <h4 className="font-semibold text-red-800 dark:text-red-300 text-sm uppercase tracking-wider mb-2">
                Fix Before Saving
              </h4>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1">
                {validationErrors.map((error, idx) => (
                  <li
                    key={idx}
                    className="text-xs font-bold text-red-700 dark:text-red-400 flex items-center gap-2"
                  >
                    <span className="size-1 bg-red-400 rounded-full shrink-0"></span>
                    {error}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-8 items-start">
        {/* Left Side: Assessment Configuration */}
        <div className="w-full lg:w-2/5 space-y-6 lg:sticky lg:top-0">
          <div className="p-6 bg-slate-50 dark:bg-slate-900/50 rounded-[2rem] border border-slate-100 dark:border-slate-800 space-y-6 shadow-sm">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-[0.2em] text-primary mb-3">
                Subject Total Max Marks
              </label>
              <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-4">
                  <input
                    type="number"
                    className="w-24 bg-primary/5 border-2 border-primary/20 rounded-xl px-4 py-3 font-black text-2xl text-primary outline-none focus:border-primary transition-all text-center"
                    value={subjectMaxScore}
                    onChange={(e) => setSubjectMaxScore(parseInt(e.target.value) || 0)}
                  />
                  <p className="text-[10px] text-slate-500 font-bold leading-relaxed uppercase">
                    Auto-calculates Component Score: <br />
                    <span className="text-primary">
                      Attendance: {(subjectMaxScore / 10) * 2} • Others: {subjectMaxScore / 10}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="col-span-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                  Unit Type
                </label>
                <select
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 font-bold text-slate-800 dark:text-white outline-none focus:border-primary transition-all text-sm appearance-none"
                  value={meta.type}
                  onChange={(e) => handleTypeChange(e.target.value)}
                  autoComplete="off"
                >
                  {templateOptions.map((t) => (
                    <option key={t.id} value={t.name}>
                      {getAssessmentTypeDisplayName(t.name)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-1">
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                  Unit Max Score
                </label>
                <div className="relative space-y-2">
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    className={`w-full border rounded-xl px-4 py-3.5 font-bold outline-none text-sm transition-all ${isPublished ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 cursor-not-allowed pr-11' : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-white focus:border-primary'}`}
                    value={meta.maxScore}
                    readOnly={isPublished}
                    onChange={(e) =>
                      setMeta((prev) => ({
                        ...prev,
                        maxScore: Math.max(0, Number.parseFloat(e.target.value) || 0),
                      }))
                    }
                  />
                  {isPublished && (
                    <div className="absolute right-4 top-[18px]">
                      <span className="material-symbols-outlined text-slate-300 text-sm">lock</span>
                    </div>
                  )}
                  <p
                    className={`text-[10px] font-semibold ${projectedTotal > defaultSubjectMaxScore ? 'text-red-500' : remainingScore === 0 ? 'text-emerald-600' : 'text-slate-500'}`}
                  >
                    Total after save: {projectedTotal} / {defaultSubjectMaxScore}
                    {remainingScore > 0 ? ` • ${remainingScore} left` : ''}
                    {remainingScore < 0 ? ` • ${Math.abs(remainingScore)} over` : ''}
                  </p>
                  {isPublished && (
                    <p className="text-[10px] font-semibold text-amber-600">
                      Published components are locked.
                    </p>
                  )}
                </div>
              </div>

              {group !== 'B' && (
                <div className="col-span-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                    Duration (Mins)
                  </label>
                  <input
                    type="number"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 font-bold text-slate-800 dark:text-white outline-none focus:border-primary transition-all text-sm"
                    value={meta.timeLimit}
                    onChange={(e) => setMeta({ ...meta, timeLimit: parseInt(e.target.value) })}
                    autoComplete="off"
                  />
                </div>
              )}

              <div className="col-span-1 sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-2">
                  Unit Date
                </label>
                <input
                  type="date"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 font-bold text-slate-800 dark:text-white outline-none focus:border-primary transition-all text-sm [color-scheme:light] dark:[color-scheme:dark]"
                  value={meta.date}
                  onChange={(e) => setMeta({ ...meta, date: e.target.value })}
                />
              </div>

              {group !== 'B' && (
                <div className="col-span-1 sm:col-span-2 space-y-4 pt-2">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        Submission Deadline{' '}
                        <span className="text-slate-400 font-medium normal-case tracking-normal ml-1">
                          (optional)
                        </span>
                      </label>
                      {meta.deadline && (
                        <button
                          type="button"
                          onClick={() => setMeta({ ...meta, deadline: '' })}
                          className="text-red-500 hover:text-red-700 font-semibold text-[9px] uppercase tracking-wide transition-all"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3.5 font-bold text-slate-800 dark:text-white outline-none focus:border-primary transition-all text-sm [color-scheme:light] dark:[color-scheme:dark] cursor-pointer"
                      value={meta.deadline}
                      onChange={(e) => setMeta({ ...meta, deadline: e.target.value })}
                      autoComplete="off"
                    />
                  </div>

                  {(group === 'A' || group === 'D') && (
                    <label className="flex items-center gap-3 cursor-pointer p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-primary/50 transition-all group">
                      <div className="relative flex items-center justify-center">
                        <input
                          type="checkbox"
                          className="peer appearance-none size-6 rounded-lg border-2 border-slate-200 dark:border-slate-700 checked:bg-primary checked:border-primary transition-all cursor-pointer"
                          checked={meta.allowNotesUpload || false}
                          onChange={(e) => setMeta({ ...meta, allowNotesUpload: e.target.checked })}
                        />
                        <span className="material-symbols-outlined absolute text-white text-xs opacity-0 peer-checked:opacity-100 pointer-events-none">
                          check
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <p className="font-semibold text-xs text-slate-700 dark:text-slate-200 uppercase tracking-wide">
                          Allow Notes Upload
                        </p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase mt-0.5">
                          Handwritten PDF Support
                        </p>
                      </div>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div className="hidden lg:flex pt-6 border-t border-slate-100 dark:border-slate-800 gap-3">
              <button
                onClick={handleSave}
                className="flex-1 bg-slate-900 dark:bg-primary text-white dark:text-slate-900 font-semibold text-[11px] uppercase tracking-wide py-4 rounded-xl hover:shadow-xl hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined text-sm">save</span>
                Save Assessment
              </button>
              <button
                onClick={onCancel}
                className="px-6 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-semibold text-[11px] uppercase tracking-wide rounded-xl hover:bg-slate-50 transition-all"
              >
                Exit
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Questions & Smart Fill */}
        <div className="w-full lg:w-3/5 space-y-6">
          {group !== 'B' ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-50 dark:bg-slate-900/50 p-6 rounded-[2rem] border border-slate-100 dark:border-slate-800">
                <div className="flex flex-col gap-1">
                  <h4 className="font-black text-slate-800 dark:text-white uppercase tracking-tight">
                    Question Set ({group})
                  </h4>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-md uppercase tracking-wide ${totalMarks === meta.maxScore ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}
                    >
                      {totalMarks} / {meta.maxScore} marks
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="relative flex-1 sm:flex-none">
                    <input
                      type="file"
                      ref={fileInputRef}
                      accept=".txt,.doc,.docx,.md,.csv"
                      onChange={handleSmartFill}
                      className="hidden"
                    />
                    <div className="relative group/sf">
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isProcessing}
                        className="pr-10 flex items-center justify-center gap-2 w-full sm:w-auto px-4 py-2.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-semibold text-[10px] uppercase tracking-wide rounded-xl shadow-lg shadow-violet-500/20 hover:scale-105 transition-all disabled:opacity-50"
                      >
                        <span className="material-symbols-outlined text-sm">
                          {isProcessing ? 'sync' : 'auto_awesome'}
                        </span>
                        {isProcessing ? 'Processing' : 'Smart Fill'}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setShowSmartFillInfo((v) => !v);
                        }}
                        className={`absolute right-1.5 top-1/2 -translate-y-1/2 size-7 rounded-lg flex items-center justify-center transition-all ${
                          showSmartFillInfo
                            ? 'bg-white/20 text-white'
                            : 'bg-white/10 text-white/60 hover:bg-white/30 hover:text-white'
                        }`}
                        title="Smart Fill Guide"
                      >
                        <span className="material-symbols-outlined text-[16px]">info</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Smart Fill Info Panel */}
              {showSmartFillInfo && (
                <div className="p-6 bg-violet-50 dark:bg-violet-900/10 border border-violet-100 dark:border-violet-900/30 rounded-3xl animate-in fade-in slide-in-from-top-4 duration-300">
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex items-center gap-2 text-violet-700 dark:text-violet-400">
                      <span className="material-symbols-outlined">info</span>
                      <h5 className="font-semibold text-xs uppercase tracking-wide">
                        Smart Fill Guide
                      </h5>
                    </div>
                    <button
                      onClick={() => setShowSmartFillInfo(false)}
                      className="text-violet-300 hover:text-violet-500"
                    >
                      <span className="material-symbols-outlined text-sm">close</span>
                    </button>
                  </div>
                  <p className="text-xs font-bold text-violet-600 dark:text-violet-400/70 uppercase leading-relaxed mb-4 tracking-wide">
                    The Smart Fill engine uses AI pattern matching to extract questions from your
                    documents.
                    <br />
                    <span className="text-violet-400 opacity-60">
                      Ideal for: Word, Text, Markdown and Aiken formats. Supports MCQ options (A, B,
                      C, D) and ANSWER: auto-selection.
                    </span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-violet-100 dark:border-violet-900/30">
                      <p className="text-[10px] font-black text-violet-500 uppercase mb-2">
                        Pasted Questions
                      </p>
                      <textarea
                        className="w-full bg-slate-50 dark:bg-slate-900 border-none rounded-xl p-3 text-xs font-bold text-slate-700 dark:text-slate-300 h-24 outline-none focus:ring-1 ring-violet-400"
                        placeholder="Paste questions with options:&#10;1. Your question?&#10;A) Option A&#10;B) Option B&#10;ANSWER: B"
                        onBlur={(e) => {
                          if (e.target.value.trim()) {
                            const qs = parseQuestionsFromText(e.target.value);
                            if (qs.length > 0) {
                              const g = getGroup(meta.type);
                              const typed = qs.map((q) => {
                                const baseQ = { ...q };
                                if (g === 'C') {
                                  baseQ.type = 'mcq';
                                  // Only set defaults if options weren't parsed
                                  if (!baseQ.options || baseQ.options.length === 0) {
                                    baseQ.options = ['', '', '', ''];
                                    baseQ.correctAnswer = '';
                                  }
                                  // Ensure we have at least 4 options
                                  if (baseQ.options && baseQ.options.length < 4) {
                                    while (baseQ.options.length < 4) {
                                      baseQ.options.push('');
                                    }
                                  }
                                } else {
                                  baseQ.type = 'long';
                                }
                                return baseQ;
                              });
                              setQuestions([...questions, ...typed]);
                              e.target.value = '';
                              toastSuccess(
                                `Added ${typed.length} question${typed.length > 1 ? 's' : ''} with ${
                                  typed.filter((q) => q.options && q.options.length > 0).length
                                } MCQ options auto-filled.`,
                              );
                            }
                          }
                        }}
                      />
                      <div className="flex gap-2 mt-3 overflow-x-auto pb-1 custom-scrollbar">
                        {[
                          { label: 'PDF', icon: 'picture_as_pdf' },
                          { label: 'Word', icon: 'description' },
                          { label: 'Text', icon: 'article' },
                        ].map((fileType) => (
                          <button
                            key={fileType.label}
                            onClick={() => fileInputRef.current?.click()}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 dark:bg-slate-900 hover:bg-violet-50 dark:hover:bg-violet-900/20 border border-slate-100 dark:border-slate-800 rounded-lg transition-all shrink-0"
                          >
                            <span className="material-symbols-outlined text-[14px] text-violet-500">
                              {fileType.icon}
                            </span>
                            <span className="text-[9px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">
                              Upload {fileType.label}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-violet-100 dark:border-violet-900/30">
                      <p className="text-[10px] font-black text-violet-500 uppercase mb-2">
                        AI Prompt Copy
                      </p>
                      <button
                        onClick={() =>
                          navigator.clipboard.writeText(
                            `Act as an expert academic examiner. Based on the provided content, generate a structured assessment unit with clear questions. Each question must include mark weightage in brackets, e.g., [5]. Total marks must equal ${meta.maxScore}. Use Aiken format for MCQs.\n\nGenerate the questions in this format:\n5. Question:\nA) Option A\nB) Option B\nC) Option C\nD) Option D\nANSWER: C`,
                          )
                        }
                        className="w-full py-3 bg-violet-600/5 hover:bg-violet-600/10 text-violet-600 font-black text-[9px] uppercase tracking-[0.2em] rounded-xl flex items-center justify-center gap-2 border border-violet-200"
                      >
                        <span className="material-symbols-outlined text-xs">content_copy</span>
                        Copy Prompt
                      </button>
                      <p className="text-[8px] text-slate-400 mt-2 text-center uppercase font-bold tracking-tight">
                        Use with ChatGPT/Gemini
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-4 lg:max-h-[70vh] overflow-y-auto pr-0 lg:pr-2 custom-scrollbar pb-6 lg:pb-0">
                {questions.map((q, i) => (
                  <React.Fragment key={q.id}>
                    <div className="p-4 lg:p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4 hover:border-primary/40 transition-all shadow-sm">
                      <div className="flex flex-col lg:flex-row gap-4 items-start">
                        <div className="hidden lg:flex size-8 rounded-lg bg-slate-100 dark:bg-slate-800 items-center justify-center font-black text-[10px] text-slate-400 shrink-0">
                          {i + 1}
                        </div>

                        {/* Mobile Top Header */}
                        <div className="flex lg:hidden items-center justify-between w-full">
                          <span className="text-[10px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-3 py-1 rounded-md uppercase tracking-wide">
                            Question {i + 1}
                          </span>
                          <button
                            onClick={() => removeQuestion(i)}
                            className="size-8 rounded-lg text-red-400 bg-red-50 dark:bg-red-900/20 flex items-center justify-center"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>

                        <div className="flex-1 space-y-3 w-full">
                          <textarea
                            className="w-full bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded-xl p-3 lg:p-4 text-xs lg:text-sm font-bold text-slate-800 dark:text-slate-200 placeholder:text-slate-300 outline-none focus:border-primary transition-all resize-none"
                            placeholder="Type your question text... (Hyperlinks allowed)"
                            rows={3}
                            value={q.text}
                            onChange={(e) => updateQuestion(i, 'text', e.target.value)}
                          />

                          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 rounded-xl px-3 lg:px-4 py-2 w-full max-w-full overflow-hidden">
                            <span className="material-symbols-outlined text-[10px] lg:text-sm text-slate-400 shrink-0">
                              image
                            </span>
                            {q.imageUrl ? (
                              <div className="flex items-center gap-2 flex-1 min-w-0">
                                <img
                                  src={q.imageUrl}
                                  alt="preview"
                                  className="h-6 w-auto object-contain rounded shrink-0 bg-white"
                                />
                                <span className="text-[9px] text-slate-500 font-bold uppercase flex-1 truncate">
                                  Image Attached
                                </span>
                                <button
                                  onClick={() => updateQuestion(i, 'imageUrl', '')}
                                  className="text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 size-6 rounded-md flex justify-center items-center shrink-0 transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[14px]">
                                    close
                                  </span>
                                </button>
                              </div>
                            ) : (
                              <label className="flex items-center gap-2 flex-1 cursor-pointer min-w-0 group">
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      if (file.size > 2 * 1024 * 1024)
                                        return toastError('Image size should be less than 2MB.');
                                      const reader = new FileReader();
                                      reader.onloadend = () =>
                                        updateQuestion(i, 'imageUrl', reader.result as string);
                                      reader.readAsDataURL(file);
                                    }
                                  }}
                                />
                                <span className="flex-1 truncate text-[9px] lg:text-[10px] font-bold text-slate-400 group-hover:text-primary transition-colors">
                                  Upload Optional Image (Max 2MB)
                                </span>
                                <span className="material-symbols-outlined text-[12px] text-slate-400 group-hover:text-primary bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded-md shrink-0 transition-colors">
                                  upload
                                </span>
                              </label>
                            )}
                          </div>

                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 bg-slate-50/50 dark:bg-slate-800/20 p-2 lg:p-0 rounded-xl lg:rounded-none lg:bg-transparent">
                            {/* Left: Question number label (desktop) */}
                            <span className="hidden lg:block text-[9px] font-semibold text-slate-300 uppercase tracking-wide">
                              Q{i + 1}
                            </span>

                            {/* Right: Weightage, Format, Delete */}
                            <div className="flex items-center flex-wrap gap-3 lg:ml-auto w-full lg:w-auto">
                              <div className="flex items-center gap-2 bg-white dark:bg-slate-800 p-1.5 lg:p-0 rounded-lg lg:rounded-none shadow-sm lg:shadow-none border lg:border-none border-slate-200 dark:border-slate-700 w-full sm:w-auto">
                                <span className="text-[9px] font-semibold text-slate-500 lg:text-slate-400 uppercase tracking-wide px-1">
                                  Marks
                                </span>
                                <input
                                  type="number"
                                  className="flex-1 lg:w-16 bg-white dark:bg-slate-800 lg:border border-slate-200 dark:border-slate-700 lg:rounded-lg px-2 py-1 lg:py-1.5 text-xs font-black text-center text-primary outline-none focus:border-primary"
                                  value={q.marks}
                                  onChange={(e) =>
                                    updateQuestion(i, 'marks', parseFloat(e.target.value) || 0)
                                  }
                                  step={group === 'A' ? '0.5' : '1'}
                                />
                              </div>

                              <div className="hidden lg:block h-4 w-px bg-slate-100 dark:bg-slate-800"></div>

                              {group === 'C' ? (
                                <span className="bg-indigo-50 dark:bg-indigo-900/20 px-3 py-1.5 rounded-lg text-[9px] font-semibold text-indigo-500 uppercase tracking-wide w-full sm:w-auto text-center border border-indigo-100 dark:border-indigo-800">
                                  MCQ
                                </span>
                              ) : (
                                <div className="flex flex-1 sm:flex-none justify-between items-center gap-2 bg-white dark:bg-slate-800 p-2 lg:p-0 rounded-lg lg:rounded-none shadow-sm lg:shadow-none border lg:border-none border-slate-200 dark:border-slate-700">
                                  <span className="text-[9px] font-semibold text-slate-500 lg:text-slate-400 uppercase tracking-wide pl-1 lg:pl-0">
                                    Format
                                  </span>
                                  <select
                                    className="bg-transparent text-[10px] lg:text-[9px] font-black uppercase text-slate-700 lg:text-slate-500 outline-none text-right lg:text-left"
                                    value={q.type}
                                    onChange={(e) => updateQuestion(i, 'type', e.target.value)}
                                  >
                                    <option value="short">Short</option>
                                    <option value="long">Long</option>
                                    <option value="file_upload">File Upload</option>
                                  </select>
                                </div>
                              )}

                              <div className="hidden lg:block h-4 w-px bg-slate-100 dark:bg-slate-800"></div>

                              <button
                                onClick={() => removeQuestion(i)}
                                className="hidden lg:flex size-8 rounded-lg text-red-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/20 transition-all items-center justify-center shrink-0"
                                title="Remove question"
                              >
                                <span className="material-symbols-outlined text-sm">delete</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>

                      {group === 'C' && (
                        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 pl-12">
                          {['A', 'B', 'C', 'D'].map((lbl, idx) => (
                            <div key={idx} className="flex items-center gap-2 group/opt">
                              <button
                                onClick={() =>
                                  updateQuestion(i, 'correctAnswer', q.options?.[idx] || '')
                                }
                                className={`size-6 rounded-lg border-2 flex items-center justify-center transition-all ${q.correctAnswer === q.options?.[idx] && q.options?.[idx] !== '' ? 'bg-indigo-500 border-indigo-500 text-white' : 'border-slate-200 dark:border-slate-800 text-transparent'}`}
                              >
                                <span className="material-symbols-outlined text-[10px]">check</span>
                              </button>
                              <input
                                className="flex-1 bg-slate-50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800 rounded-lg px-3 py-2 text-xs font-bold outline-none focus:border-indigo-400"
                                placeholder={`Option ${lbl}`}
                                value={q.options?.[idx] || ''}
                                onChange={(e) => {
                                  const newOpts = [...(q.options || ['', '', '', ''])];
                                  newOpts[idx] = e.target.value;
                                  updateQuestion(i, 'options', newOpts);
                                  if (q.correctAnswer === q.options?.[idx])
                                    updateQuestion(i, 'correctAnswer', e.target.value);
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {i === questions.length - 1 && (
                      <button
                        onClick={addQuestion}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary/10 text-primary border border-primary/20 font-semibold text-[10px] uppercase tracking-wide rounded-xl hover:bg-primary hover:text-slate-900 transition-all"
                      >
                        <span className="material-symbols-outlined text-sm">add</span>
                        Add Question
                      </button>
                    )}
                  </React.Fragment>
                ))}

                {questions.length === 0 && (
                  <button
                    onClick={addQuestion}
                    className="w-full flex items-center justify-center gap-2 px-4 py-3 bg-primary/10 text-primary border border-primary/20 font-semibold text-[10px] uppercase tracking-wide rounded-xl hover:bg-primary hover:text-slate-900 transition-all"
                  >
                    <span className="material-symbols-outlined text-sm">add</span>
                    Add Question
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center py-20 px-10 text-center bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-200 dark:border-slate-800 rounded-[3rem]">
              <div className="size-20 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-6">
                <span className="material-symbols-outlined text-4xl">edit_document</span>
              </div>
              <h4 className="text-2xl font-black text-slate-800 dark:text-white uppercase tracking-tight">
                Observer Grade Mode
              </h4>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wide mt-4 leading-relaxed">
                Direct marks entry enabled for Attendance/Viva.
                <br />
                Question Entry is disabled for this unit type.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile-only bottom Save button */}
      <div className="flex lg:hidden flex-col gap-3 mt-8 border-t border-slate-100 dark:border-slate-800 pt-6 pb-6">
        <button
          onClick={handleSave}
          className="w-full bg-slate-900 dark:bg-primary text-white dark:text-slate-900 font-semibold text-[12px] uppercase tracking-wide py-4 rounded-xl hover:shadow-xl hover:translate-y-[-2px] transition-all flex items-center justify-center gap-2"
        >
          <span className="material-symbols-outlined text-base">save</span>
          Save Assessment
        </button>
      </div>
    </div>
  );
};

export default AssessmentWizard;
