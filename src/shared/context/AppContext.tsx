import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  INITIAL_SETTINGS,
  INITIAL_PROGRAMS,
  INITIAL_FACULTY,
  INITIAL_COURSES,
  INITIAL_STUDENTS,
  INITIAL_ASSESSMENT_TEMPLATES,
} from '../constants/constants';
import { captureError } from '../utils/errorLogger';
import { cleanUndefined } from '../utils/cleanUndefined';
import { syncSubmission } from '../utils/syncUtils';
import {
  UniversitySettings,
  Faculty,
  Student,
  Course,
  Program,
  Assessment,
  Question,
  Submission,
  Mark,
  AssessmentTemplate,
  ActiveAttempt,
} from '../types/types';

interface AppContextType {
  view: 'gateway' | 'admin' | 'faculty' | 'student';
  setView: (view: 'gateway' | 'admin' | 'faculty' | 'student') => void;
  user: any;
  setUser: (user: any) => void;
  isDarkMode: boolean;
  setIsDarkMode: (isDark: boolean) => void;
  isLoading: boolean;
  isSettingsHydrated: boolean;

  settings: UniversitySettings;
  programs: Program[];
  faculty: Faculty[];
  courses: Course[];
  students: Student[];
  assessmentTemplates: AssessmentTemplate[];
  assessments: Assessment[];
  questions: any[];
  submissions: any[];
  activeAttempts: ActiveAttempt[];
  marks: any[];

  // Derived Maps
  submissionsMap: Record<string, Submission>;
  activeAttemptsMap: Record<string, ActiveAttempt>;
  questionsMap: Record<string, Question[]>;
  marksMap: Record<string, Mark>;

  // Action Helpers
  logout: () => void;
  updateAdminPassword: (pass: string) => Promise<void>;
  saveAssessment: (a: Assessment, qs: Question[]) => Promise<void>;
  editAssessment: (a: Assessment, qs: Question[]) => Promise<void>;
  saveMarks: (
    aId: string,
    sId: string,
    qMarks: any,
    total: number,
    isFinalized: boolean,
    gradingMeta?: { notesScore?: number; useNotesScore?: boolean },
  ) => Promise<void>;
  attemptExam: (
    aId: string,
    sId: string,
    answers: any,
    driveFileId?: string,
    remainingTime?: number,
    attemptCount?: number,
    notesDriveFileId?: string,
  ) => Promise<void>;
  startExamAttempt: (aId: string, sId: string, initialRemainingTime?: number) => Promise<void>;
  saveExamAttemptDraft: (
    aId: string,
    sId: string,
    draftAnswers: Record<string, any>,
    remainingTime?: number,
  ) => Promise<void>;
  clearExamAttempt: (aId: string, sId: string) => Promise<void>;
  unlockExamAttempt: (aId: string, sId: string, reason: string) => Promise<void>;
  changePassword: (newPass: string) => Promise<void>;

  updateSettings: (item: any, skip?: boolean) => Promise<void>;
  addProgram: (item: any, skip?: boolean) => Promise<void>;
  updateProgram: (item: any, skip?: boolean) => Promise<void>;
  deleteProgram: (id: string, skip?: boolean) => Promise<void>;
  addFaculty: (item: any, skip?: boolean) => Promise<void>;
  updateFaculty: (item: any, skip?: boolean) => Promise<void>;
  deleteFaculty: (id: string, skip?: boolean) => Promise<void>;
  addCourse: (item: any, skip?: boolean) => Promise<void>;
  updateCourse: (item: any, skip?: boolean) => Promise<void>;
  deleteCourse: (id: string, skip?: boolean) => Promise<void>;
  addStudents: (items: any[], skip?: boolean) => Promise<void>;
  updateStudent: (item: any, skip?: boolean) => Promise<void>;
  deleteStudent: (id: string, skip?: boolean) => Promise<void>;
  addTemplate: (item: any, skip?: boolean) => Promise<void>;
  deleteTemplate: (id: string, skip?: boolean) => Promise<void>;
  addAssessment: (item: any, skip?: boolean) => Promise<void>;
  updateAssessment: (item: any, skip?: boolean) => Promise<void>;
  deleteAssessment: (id: string, skip?: boolean) => Promise<void>;
  addQuestions: (item: any, skip?: boolean) => Promise<void>;
  updateQuestions: (item: any, skip?: boolean) => Promise<void>;
  deleteQuestions: (id: string, skip?: boolean) => Promise<void>;
  updateSubmissions: (item: any, skip?: boolean) => Promise<void>;
  deleteSubmission: (id: string, skip?: boolean) => Promise<void>;
  updateMarks: (item: any, skip?: boolean) => Promise<void>;
  deleteMark: (id: string, skip?: boolean) => Promise<void>;

  setStudents: (data: Student[]) => void;
  setAssessments: (data: Assessment[]) => void;
  setQuestions: (data: any[]) => void;
  setSubmissions: (data: any[]) => void;
  setMarks: (data: any[]) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [view, setView] = useState<'gateway' | 'admin' | 'faculty' | 'student'>('gateway');
  const [user, setUser] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isLoading, setIsLoading] = useState(true);
  const [isSettingsHydrated, setIsSettingsHydrated] = useState(false);

  // Firestore Collections
  const [settingsList, setSettingsList] = useState<UniversitySettings[]>([INITIAL_SETTINGS]);
  const [programs, setPrograms] = useState<Program[]>(INITIAL_PROGRAMS);
  const [faculty, setFaculty] = useState<Faculty[]>(INITIAL_FACULTY);
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [students, setStudents] = useState<Student[]>(INITIAL_STUDENTS);
  const [assessmentTemplates, setAssessmentTemplates] = useState<AssessmentTemplate[]>(
    INITIAL_ASSESSMENT_TEMPLATES,
  );
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [activeAttempts, setActiveAttempts] = useState<ActiveAttempt[]>([]);
  const [marks, setMarks] = useState<any[]>([]);

  const seededCollectionsRef = useRef<Set<string>>(new Set());

  const setupCollection = (name: string, setter: any, initial: any[]) => {
    const colRef = collection(db, name);
    return onSnapshot(
      colRef,
      (snapshot) => {
        if (snapshot.empty && initial.length > 0) {
          // Avoid writing defaults when we only have a cache snapshot.
          // A cold cache can look empty briefly even when server data exists.
          if (snapshot.metadata.fromCache) {
            setter(initial);
            if (name === 'settings') setIsSettingsHydrated(false);
            return;
          }

          if (!seededCollectionsRef.current.has(name)) {
            seededCollectionsRef.current.add(name);
            initial.forEach((item) => {
              if (item.id) {
                setDoc(doc(colRef, item.id), cleanUndefined(item), { merge: true });
              }
            });
          }

          setter(initial);
          if (name === 'settings') setIsSettingsHydrated(true);
        } else {
          setter(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
          if (name === 'settings') setIsSettingsHydrated(true);
        }
      },
      (error) => {
        captureError(error, { source: 'firestore.onSnapshot', collection: name });
      },
    );
  };

  // Always-on collections needed for gateway & login
  useEffect(() => {
    const unsubs = [
      setupCollection('settings', setSettingsList, [INITIAL_SETTINGS]),
      setupCollection('programs', setPrograms, INITIAL_PROGRAMS),
      setupCollection('faculty', setFaculty, INITIAL_FACULTY),
      setupCollection('courses', setCourses, INITIAL_COURSES),
      setupCollection('students', setStudents, INITIAL_STUDENTS),
    ];
    setIsLoading(false);
    return () => unsubs.forEach((u) => u());
  }, []);

  // Portal-scoped collections — only subscribe once a user leaves the gateway
  const isLoggedIn = view !== 'gateway';
  useEffect(() => {
    if (!isLoggedIn) return;
    const unsubs = [
      setupCollection('assessmentTemplates', setAssessmentTemplates, INITIAL_ASSESSMENT_TEMPLATES),
      setupCollection('assessments', setAssessments, []),
      setupCollection('questions', setQuestions, []),
      setupCollection('submissions', setSubmissions, []),
      setupCollection('activeAttempts', setActiveAttempts, []),
      setupCollection('marks', setMarks, []),
    ];
    return () => unsubs.forEach((u) => u());
  }, [isLoggedIn]);

  const wrapFirestore = (colName: string, setter: any) => {
    const colRef = collection(db, colName);
    return {
      // NOTE: No optimistic setter calls here — onSnapshot fires immediately for
      // local writes (before server round-trip), so it is the single source of truth.
      // Adding a second setter call here would cause duplicates.
      add: async (item: any, skip = false) => {
        try {
          if (!skip) await setDoc(doc(colRef, item.id), cleanUndefined(item));
          else setter((prev: any) => [...prev, item]); // skip=true means offline/dev — update locally only
        } catch (error) {
          captureError(error, { source: 'firestore.add', collection: colName, itemId: item?.id });
          throw error;
        }
      },
      update: async (item: any, skip = false) => {
        try {
          if (!skip) await setDoc(doc(colRef, item.id), cleanUndefined(item), { merge: true });
          else setter((prev: any) => prev.map((d: any) => (d.id === item.id ? item : d)));
        } catch (error) {
          captureError(error, {
            source: 'firestore.update',
            collection: colName,
            itemId: item?.id,
          });
          throw error;
        }
      },
      remove: async (id: string, skip = false) => {
        try {
          if (!skip) await deleteDoc(doc(colRef, id));
          else setter((prev: any) => prev.filter((d: any) => d.id !== id));
        } catch (error) {
          captureError(error, { source: 'firestore.remove', collection: colName, itemId: id });
          throw error;
        }
      },
      addMany: async (items: any[], skip = false) => {
        try {
          if (!skip) {
            // Use Firestore batched writes for efficiency (max 500 ops per batch)
            for (let i = 0; i < items.length; i += 500) {
              const batch = writeBatch(db);
              items.slice(i, i + 500).forEach((item) => {
                batch.set(doc(colRef, item.id), cleanUndefined(item));
              });
              await batch.commit();
            }
          } else {
            setter((prev: any) => [...prev, ...items]);
          }
        } catch (error) {
          captureError(error, {
            source: 'firestore.addMany',
            collection: colName,
            itemCount: items.length,
          });
          throw error;
        }
      },
    };
  };

  const settingsActions = wrapFirestore('settings', setSettingsList);
  const programActions = wrapFirestore('programs', setPrograms);
  const facultyActions = wrapFirestore('faculty', setFaculty);
  const courseActions = wrapFirestore('courses', setCourses);
  const studentActions = wrapFirestore('students', setStudents);
  const templateActions = wrapFirestore('assessmentTemplates', setAssessmentTemplates);
  const assessmentActions = wrapFirestore('assessments', setAssessments);
  const questionActions = wrapFirestore('questions', setQuestions);
  const submissionActions = wrapFirestore('submissions', setSubmissions);
  const activeAttemptActions = wrapFirestore('activeAttempts', setActiveAttempts);
  const markActions = wrapFirestore('marks', setMarks);

  const submissionsMap = useMemo(
    () => submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {}),
    [submissions],
  );
  const activeAttemptsMap = useMemo(
    () => activeAttempts.reduce((acc, a) => ({ ...acc, [a.id]: a }), {}),
    [activeAttempts],
  );
  const questionsMap = useMemo(
    () => questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {}),
    [questions],
  );
  const marksMap = useMemo(() => marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {}), [marks]);

  const activeSettings = useMemo(
    () =>
      settingsList.find((s) => s.id === INITIAL_SETTINGS.id) || settingsList[0] || INITIAL_SETTINGS,
    [settingsList],
  );

  const normalizeMarkPayload = (
    markId: string,
    aId: string,
    sId: string,
    qMarks: Record<string, number>,
    total: number,
    isFinalized: boolean,
    gradingMeta?: { notesScore?: number; useNotesScore?: boolean },
  ) => ({
    id: markId,
    assessmentId: aId,
    studentId: sId,
    questionMarks: qMarks,
    score: total,
    total,
    status: 'present' as const,
    remarks: '',
    isFinalized,
    notesScore: gradingMeta?.notesScore,
    useNotesScore: gradingMeta?.useNotesScore,
    updatedAt: new Date().toISOString(),
  });

  const value = {
    view,
    setView,
    user,
    setUser,
    isDarkMode,
    setIsDarkMode,
    isLoading,
    isSettingsHydrated,
    settings: activeSettings,
    programs,
    faculty,
    courses,
    students,
    assessmentTemplates,
    assessments,
    questions,
    submissions,
    activeAttempts,
    marks,
    submissionsMap,
    activeAttemptsMap,
    questionsMap,
    marksMap,

    logout: () => {
      setView('gateway');
      setUser(null);
      sessionStorage.removeItem('session');
    },
    updateAdminPassword: async (p: string) => {
      const normalizedSettings = {
        ...activeSettings,
        id: activeSettings.id || INITIAL_SETTINGS.id,
        adminPassword: p,
      };
      await settingsActions.update(normalizedSettings);
    },
    saveAssessment: async (a: Assessment, qs: Question[]) => {
      await assessmentActions.add(a);
      await questionActions.add({ id: a.id, questions: qs });
    },
    editAssessment: async (a: Assessment, qs: Question[]) => {
      await assessmentActions.update(a);
      await questionActions.update({ id: a.id, questions: qs });
    },
    saveMarks: async (
      aId: string,
      sId: string,
      qMarks: any,
      total: number,
      isFinalized: boolean,
      gradingMeta?: { notesScore?: number; useNotesScore?: boolean },
    ) => {
      const markId = `${aId}_${sId}`;
      const assessment = assessments.find((a: any) => a.id === aId);
      const maxScore = Number(assessment?.maxScore ?? total ?? 0);
      const assessmentQuestions = (questionsMap[aId] || []) as Question[];

      const sanitizedQuestionMarks: Record<string, number> = {};
      if (assessmentQuestions.length > 0 && qMarks && typeof qMarks === 'object') {
        const questionById = new Map(assessmentQuestions.map((q) => [String(q.id), q]));
        Object.entries(qMarks as Record<string, number>).forEach(([rawKey, rawValue]) => {
          const key = String(rawKey);
          const q = questionById.get(key);
          if (!q) return;
          const numericValue = Number(rawValue) || 0;
          sanitizedQuestionMarks[key] = Math.max(0, Math.min(Number(q.marks || 0), numericValue));
        });
      }

      const computedQuestionTotal = Object.values(sanitizedQuestionMarks).reduce(
        (sum, value) => sum + (Number(value) || 0),
        0,
      );
      const rawScore = assessmentQuestions.length > 0 ? computedQuestionTotal : Number(total || 0);
      const safeScore = Math.max(0, Math.min(maxScore, rawScore));

      const payload = normalizeMarkPayload(
        markId,
        aId,
        sId,
        sanitizedQuestionMarks,
        safeScore,
        isFinalized,
        gradingMeta,
      );
      await markActions.update(payload);
    },
    attemptExam: async (
      aId: string,
      sId: string,
      answers: any,
      driveFileId?: string,
      remainingTime?: number,
      attemptCount?: number,
      notesDriveFileId?: string,
    ) => {
      const id = `${aId}_${sId}`;
      const before = submissions.find((sub: any) => sub.id === id) || null;
      const currentAttempts = Number(before?.attempts ?? 0);
      const finalAttemptCount = Number.isFinite(Number(attemptCount))
        ? Number(attemptCount)
        : currentAttempts + 1;
      const payload = {
        id: `${aId}_${sId}`,
        assessmentId: aId,
        studentId: sId,
        status: 'submitted' as const,
        answers,
        driveFileId,
        remainingTime,
        attempts: finalAttemptCount,
        notesDriveFileId,
        submittedAt: new Date().toISOString(),
      };
      await submissionActions.update(payload);

      // Keep submit UX instant: sync typed-answer PDF in the background and patch driveFileId once ready.
      void (async () => {
        try {
          if (!activeSettings?.googleAppsScriptUrl) return;

          const assessmentForSync = assessments.find((a: any) => a.id === aId);
          if (!assessmentForSync) return;

          const courseForSync = courses.find((c: any) => c.id === assessmentForSync.courseId);
          if (!courseForSync) return;

          const studentForSync = students.find((s: any) => s.id === sId);
          if (!studentForSync) return;

          const facultyName =
            faculty.find((f: any) => f.id === courseForSync.facultyId)?.name || 'Unknown Faculty';

          const submissionForSync: Submission = {
            ...(payload as unknown as Submission),
            driveFileId: payload.driveFileId || before?.driveFileId,
            questionMarks: (payload as unknown as Submission).questionMarks || {},
            attempts: finalAttemptCount,
          };

          const typedSubmissionDriveId = await syncSubmission(
            courseForSync,
            assessmentForSync,
            studentForSync,
            submissionForSync,
            activeSettings,
            activeSettings.googleAppsScriptUrl,
            facultyName,
            (questionsMap[aId] || []) as Question[],
          );

          if (typedSubmissionDriveId) {
            await submissionActions.update({
              id,
              driveFileId: typedSubmissionDriveId,
            });
          }
        } catch (error) {
          captureError(error, {
            source: 'submission.typedPdfSync',
            assessmentId: aId,
            studentId: sId,
          });
        }
      })();

      // Auto-grade objective quiz/MCQ components when faculty-defined answers exist.
      const assessment = assessments.find((a: any) => a.id === aId);
      const assessmentQuestions = (questionsMap[aId] || []) as Question[];
      const isQuizLike =
        String(assessment?.type || '')
          .toLowerCase()
          .includes('quiz') ||
        String(assessment?.type || '')
          .toLowerCase()
          .includes('mcq');
      const hasCorrectKeys = assessmentQuestions.some(
        (q) => q.type === 'mcq' && typeof q.correctAnswer === 'string' && q.correctAnswer.trim(),
      );

      if (isQuizLike && assessmentQuestions.length > 0 && hasCorrectKeys) {
        const questionMarks: Record<string, number> = {};
        let total = 0;

        assessmentQuestions.forEach((q) => {
          const qId = String(q.id);
          if (q.type !== 'mcq') {
            questionMarks[qId] = 0;
            return;
          }

          const expected = String(q.correctAnswer || '').trim();
          const given = String(answers?.[q.id] ?? answers?.[qId] ?? '').trim();
          const awarded = expected && given && expected === given ? Number(q.marks || 0) : 0;
          questionMarks[qId] = awarded;
          total += awarded;
        });

        const markId = `${aId}_${sId}`;
        const markPayload = normalizeMarkPayload(markId, aId, sId, questionMarks, total, true);
        await markActions.update(markPayload);
      }
    },
    startExamAttempt: (aId: string, sId: string, initialRemainingTime?: number) => {
      const now = Date.now();
      const id = `${aId}_${sId}`;
      return activeAttemptActions.update({
        id,
        assessmentId: aId,
        studentId: sId,
        status: 'active',
        startedAt: now,
        lastSavedAt: now,
        remainingTime: initialRemainingTime,
        draftAnswers: {},
      });
    },
    saveExamAttemptDraft: (
      aId: string,
      sId: string,
      draftAnswers: Record<string, any>,
      remainingTime?: number,
    ) => {
      const id = `${aId}_${sId}`;
      return activeAttemptActions.update({
        id,
        assessmentId: aId,
        studentId: sId,
        status: 'active',
        lastSavedAt: Date.now(),
        remainingTime,
        draftAnswers,
      });
    },
    clearExamAttempt: (aId: string, sId: string) => {
      const id = `${aId}_${sId}`;
      return activeAttemptActions.remove(id);
    },
    unlockExamAttempt: async (aId: string, sId: string, _reason: string) => {
      const submissionId = `${aId}_${sId}`;
      const existing = submissions.find((s: any) => s.id === submissionId);
      if (!existing) throw new Error('Submission record not found.');
      const assessment = assessments.find((a: any) => a.id === aId);
      if (!assessment) throw new Error('Assessment record not found.');

      const attempts = Number(existing.attempts || 0);
      const isLocked =
        attempts >= 1 || existing.status === 'submitted' || existing.status === 'graded';
      if (!isLocked) throw new Error('This attempt is not locked.');

      const previousAnswers =
        existing.answers && typeof existing.answers === 'object' ? existing.answers : {};
      const previousRemainingTime =
        typeof existing.remainingTime === 'number' ? existing.remainingTime : undefined;
      const nowMs = Date.now();

      const batch = writeBatch(db);
      const submissionRef = doc(collection(db, 'submissions'), submissionId);
      const activeAttemptRef = doc(collection(db, 'activeAttempts'), submissionId);
      const markRef = doc(collection(db, 'marks'), submissionId);

      const unlockedSubmission: Record<string, any> = {
        attempts: 0,
        status: 'in_progress',
        answers: previousAnswers,
        questionMarks: {},
        submittedAt: null,
        driveFileId: null,
        notesDriveFileId: existing.notesDriveFileId || null,
        remainingTime: previousRemainingTime,
      };

      batch.set(submissionRef, cleanUndefined(unlockedSubmission), { merge: true });
      batch.set(
        activeAttemptRef,
        {
          id: submissionId,
          assessmentId: aId,
          studentId: sId,
          status: 'active',
          startedAt: Number(existing.startedAt || nowMs),
          lastSavedAt: nowMs,
          remainingTime: previousRemainingTime,
          draftAnswers: previousAnswers,
        },
        { merge: true },
      );
      batch.delete(markRef);

      await batch.commit();
    },
    changePassword: async (newPass: string) => {
      await studentActions.update({ ...user, password: newPass });
    },

    updateSettings: async (item: any, skip = false) => {
      if (!skip && !isSettingsHydrated) {
        throw new Error('Settings are not fully synchronized yet. Please retry in a moment.');
      }
      const normalizedSettings = {
        ...activeSettings,
        ...(item || {}),
        id: item?.id || activeSettings.id || INITIAL_SETTINGS.id,
      };
      await settingsActions.update(normalizedSettings, skip);
    },
    addProgram: (item: any, skip = false) => programActions.add(item, skip),
    updateProgram: (item: any, skip = false) => programActions.update(item, skip),
    deleteProgram: (id: string, skip = false) => programActions.remove(id, skip),
    addFaculty: (item: any, skip = false) => facultyActions.add(item, skip),
    updateFaculty: (item: any, skip = false) => facultyActions.update(item, skip),
    deleteFaculty: (id: string, skip = false) => facultyActions.remove(id, skip),
    addCourse: (item: any, skip = false) => courseActions.add(item, skip),
    updateCourse: (item: any, skip = false) => courseActions.update(item, skip),
    deleteCourse: (id: string, skip = false) => courseActions.remove(id, skip),
    addStudents: (items: any[], skip = false) => studentActions.addMany(items, skip),
    updateStudent: (item: any, skip = false) => studentActions.update(item, skip),
    deleteStudent: (id: string, skip = false) => studentActions.remove(id, skip),
    addTemplate: templateActions.add,
    deleteTemplate: templateActions.remove,
    addAssessment: (item: any, skip = false) => assessmentActions.add(item, skip),
    updateAssessment: (item: any, skip = false) => assessmentActions.update(item, skip),
    deleteAssessment: (id: string, skip = false) => assessmentActions.remove(id, skip),
    addQuestions: questionActions.add,
    updateQuestions: questionActions.update,
    deleteQuestions: questionActions.remove,
    updateSubmissions: (item: any, skip = false) => submissionActions.update(item, skip),
    deleteSubmission: (id: string, skip = false) => submissionActions.remove(id, skip),
    updateMarks: (item: any, skip = false) => markActions.update(item, skip),
    deleteMark: (id: string, skip = false) => markActions.remove(id, skip),
    setStudents,
    setAssessments,
    setQuestions,
    setSubmissions,
    setMarks,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
};
