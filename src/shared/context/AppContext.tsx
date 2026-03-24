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
  AuditLog,
  AuditAction,
  AuditActorRole,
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
  auditLogs: AuditLog[];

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
  addAuditLog: (item: AuditLog, skip?: boolean) => Promise<void>;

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
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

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
      setupCollection('auditLogs', setAuditLogs, []),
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
  const auditActions = wrapFirestore('auditLogs', setAuditLogs);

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

  const getActorRole = (): AuditActorRole => {
    if (user?.role === 'admin' || user?.role === 'faculty' || user?.role === 'student')
      return user.role;
    if (view === 'admin' || view === 'faculty' || view === 'student') return view;
    return 'system';
  };

  const redactAuditPayload = (value: Record<string, any> | null | undefined) => {
    if (!value) return null;
    const clone = { ...value };
    delete clone.password;
    delete clone.adminPassword;
    return clone;
  };

  const logAudit = async (
    action: AuditAction,
    entity: string,
    entityId: string,
    summary: string,
    before?: Record<string, any> | null,
    after?: Record<string, any> | null,
    metadata?: Record<string, any>,
  ) => {
    try {
      const now = new Date().toISOString();
      const id = `audit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const actorId = user?.id || 'system';
      const payload: AuditLog = {
        id,
        actorId,
        actorRole: getActorRole(),
        action,
        entity,
        entityId,
        summary,
        metadata,
        before: redactAuditPayload(before),
        after: redactAuditPayload(after),
        createdAt: now,
      };
      await auditActions.add(payload);
    } catch (error) {
      captureError(error, { source: 'audit.log', action, entity, entityId });
    }
  };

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
    auditLogs,
    submissionsMap,
    activeAttemptsMap,
    questionsMap,
    marksMap,

    logout: () => {
      setView('gateway');
      setUser(null);
      sessionStorage.removeItem('session');
    },
    addAuditLog: auditActions.add,
    updateAdminPassword: async (p: string) => {
      const before = { adminPassword: activeSettings.adminPassword ? '***' : '' };
      const normalizedSettings = {
        ...activeSettings,
        id: activeSettings.id || INITIAL_SETTINGS.id,
        adminPassword: p,
      };
      await settingsActions.update(normalizedSettings);
      await logAudit(
        'password_change',
        'settings',
        normalizedSettings.id,
        'Admin PIN updated',
        before,
        { adminPassword: '***' },
      );
    },
    saveAssessment: async (a: Assessment, qs: Question[]) => {
      await assessmentActions.add(a);
      await questionActions.add({ id: a.id, questions: qs });
      await logAudit('create', 'assessment', a.id, `Assessment created: ${a.title}`, null, a, {
        questionCount: qs.length,
      });
    },
    editAssessment: async (a: Assessment, qs: Question[]) => {
      const before = assessments.find((item: Assessment) => item.id === a.id) || null;
      await assessmentActions.update(a);
      await questionActions.update({ id: a.id, questions: qs });
      await logAudit('update', 'assessment', a.id, `Assessment updated: ${a.title}`, before, a, {
        questionCount: qs.length,
      });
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
      const before = marks.find((m: any) => m.id === markId) || null;
      const payload = normalizeMarkPayload(
        markId,
        aId,
        sId,
        qMarks,
        total,
        isFinalized,
        gradingMeta,
      );
      await markActions.update(payload);
      await logAudit(
        isFinalized ? 'grade_finalize' : 'grade_save',
        'mark',
        markId,
        `Marks ${isFinalized ? 'finalized' : 'saved'} for student ${sId}`,
        before,
        payload,
        {
          assessmentId: aId,
          studentId: sId,
        },
      );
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
      await logAudit(
        'submit',
        'submission',
        id,
        `Assessment submitted by student ${sId}`,
        before,
        payload,
        { assessmentId: aId },
      );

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
            ...(payload as Submission),
            driveFileId: payload.driveFileId || before?.driveFileId,
            questionMarks: {},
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
        const beforeMark = marks.find((m: any) => m.id === markId) || null;
        const markPayload = normalizeMarkPayload(markId, aId, sId, questionMarks, total, true);
        await markActions.update(markPayload);
        await logAudit(
          'grade_finalize',
          'mark',
          markId,
          `Auto-evaluated quiz for student ${sId}`,
          beforeMark,
          markPayload,
          { assessmentId: aId, studentId: sId, gradingMode: 'auto-quiz' },
        );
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
    unlockExamAttempt: async (aId: string, sId: string, reason: string) => {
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
      const finalReason = reason || 'Offline reopen request approved by faculty/admin.';
      const nowMs = Date.now();
      const now = new Date(nowMs).toISOString();
      const auditId = `audit_${nowMs}_${Math.random().toString(36).slice(2, 8)}`;

      const batch = writeBatch(db);
      const submissionRef = doc(collection(db, 'submissions'), submissionId);
      const activeAttemptRef = doc(collection(db, 'activeAttempts'), submissionId);
      const markRef = doc(collection(db, 'marks'), submissionId);
      const auditRef = doc(collection(db, 'auditLogs'), auditId);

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

      batch.set(submissionRef, unlockedSubmission, { merge: true });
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
      batch.set(auditRef, {
        id: auditId,
        actorId: user?.id || 'system',
        actorRole: getActorRole(),
        action: 'unlock_attempt',
        entity: 'submission',
        entityId: submissionId,
        summary: `Submission unlocked for student ${sId}`,
        metadata: {
          assessmentId: aId,
          studentId: sId,
          reason: finalReason,
          actorName: user?.name || '',
        },
        before: existing,
        after: { ...existing, ...unlockedSubmission },
        createdAt: now,
      });

      await batch.commit();
    },
    changePassword: async (newPass: string) => {
      const before = user ? { id: user.id, password: '***' } : null;
      await studentActions.update({ ...user, password: newPass });
      await logAudit(
        'password_change',
        'student',
        user?.id || 'unknown',
        'Student password changed',
        before,
        { id: user?.id, password: '***' },
      );
    },

    updateSettings: async (item: any, skip = false) => {
      if (!skip && !isSettingsHydrated) {
        throw new Error('Settings are not fully synchronized yet. Please retry in a moment.');
      }

      const before = activeSettings;
      const normalizedSettings = {
        ...activeSettings,
        ...(item || {}),
        id: item?.id || activeSettings.id || INITIAL_SETTINGS.id,
      };
      await settingsActions.update(normalizedSettings, skip);
      await logAudit(
        'update',
        'settings',
        normalizedSettings.id,
        'System settings updated',
        before,
        normalizedSettings,
      );
    },
    addProgram: async (item: any, skip = false) => {
      await programActions.add(item, skip);
      await logAudit('create', 'program', item.id, `Program created: ${item.name}`, null, item);
    },
    updateProgram: async (item: any, skip = false) => {
      const before = programs.find((p: any) => p.id === item.id) || null;
      await programActions.update(item, skip);
      await logAudit('update', 'program', item.id, `Program updated: ${item.name}`, before, item);
    },
    deleteProgram: async (id: string, skip = false) => {
      const before = programs.find((p: any) => p.id === id) || null;
      await programActions.remove(id, skip);
      await logAudit('delete', 'program', id, 'Program deleted', before, null);
    },
    addFaculty: async (item: any, skip = false) => {
      await facultyActions.add(item, skip);
      await logAudit('create', 'faculty', item.id, `Faculty created: ${item.name}`, null, item);
    },
    updateFaculty: async (item: any, skip = false) => {
      const before = faculty.find((f: any) => f.id === item.id) || null;
      await facultyActions.update(item, skip);
      await logAudit('update', 'faculty', item.id, `Faculty updated: ${item.name}`, before, item);
    },
    deleteFaculty: async (id: string, skip = false) => {
      const before = faculty.find((f: any) => f.id === id) || null;
      await facultyActions.remove(id, skip);
      await logAudit('delete', 'faculty', id, 'Faculty deleted', before, null);
    },
    addCourse: async (item: any, skip = false) => {
      await courseActions.add(item, skip);
      await logAudit('create', 'course', item.id, `Course created: ${item.code}`, null, item);
    },
    updateCourse: async (item: any, skip = false) => {
      const before = courses.find((c: any) => c.id === item.id) || null;
      await courseActions.update(item, skip);
      await logAudit('update', 'course', item.id, `Course updated: ${item.code}`, before, item);
    },
    deleteCourse: async (id: string, skip = false) => {
      const before = courses.find((c: any) => c.id === id) || null;
      await courseActions.remove(id, skip);
      await logAudit('delete', 'course', id, 'Course deleted', before, null);
    },
    addStudents: async (items: any[], skip = false) => {
      await studentActions.addMany(items, skip);
      for (const item of items) {
        await logAudit('create', 'student', item.id, `Student created: ${item.name}`, null, item);
      }
    },
    updateStudent: async (item: any, skip = false) => {
      const before = students.find((s: any) => s.id === item.id) || null;
      await studentActions.update(item, skip);
      await logAudit('update', 'student', item.id, `Student updated: ${item.name}`, before, item);
    },
    deleteStudent: async (id: string, skip = false) => {
      const before = students.find((s: any) => s.id === id) || null;
      await studentActions.remove(id, skip);
      await logAudit('delete', 'student', id, 'Student deleted', before, null);
    },
    addTemplate: templateActions.add,
    deleteTemplate: templateActions.remove,
    addAssessment: async (item: any, skip = false) => {
      await assessmentActions.add(item, skip);
      await logAudit(
        'create',
        'assessment',
        item.id,
        `Assessment created: ${item.title || item.id}`,
        null,
        item,
      );
    },
    updateAssessment: async (item: any, skip = false) => {
      const before = assessments.find((a: any) => a.id === item.id) || null;
      await assessmentActions.update(item, skip);
      await logAudit(
        'update',
        'assessment',
        item.id,
        `Assessment updated: ${item.title || item.id}`,
        before,
        item,
      );
    },
    deleteAssessment: async (id: string, skip = false) => {
      const before = assessments.find((a: any) => a.id === id) || null;
      await assessmentActions.remove(id, skip);
      await logAudit('delete', 'assessment', id, 'Assessment deleted', before, null);
    },
    addQuestions: questionActions.add,
    updateQuestions: questionActions.update,
    deleteQuestions: questionActions.remove,
    updateSubmissions: async (item: any, skip = false) => {
      const before = submissions.find((s: any) => s.id === item.id) || null;
      await submissionActions.update(item, skip);
      await logAudit('update', 'submission', item.id, 'Submission updated', before, item);
    },
    deleteSubmission: async (id: string, skip = false) => {
      const before = submissions.find((s: any) => s.id === id) || null;
      await submissionActions.remove(id, skip);
      await logAudit('delete', 'submission', id, 'Submission deleted', before, null);
    },
    updateMarks: async (item: any, skip = false) => {
      const before = marks.find((m: any) => m.id === item.id) || null;
      await markActions.update(item, skip);
      const action: AuditAction =
        before?.isFinalized && item?.isFinalized === false ? 'unlock_marks' : 'update';
      await logAudit(
        action,
        'mark',
        item.id,
        action === 'unlock_marks' ? 'Finalized mark unlocked' : 'Mark updated',
        before,
        item,
      );
    },
    deleteMark: async (id: string, skip = false) => {
      const before = marks.find((m: any) => m.id === id) || null;
      await markActions.remove(id, skip);
      await logAudit('delete', 'mark', id, 'Mark deleted', before, null);
    },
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
