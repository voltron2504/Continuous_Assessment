import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import {
  collection,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  documentId,
  onSnapshot,
  writeBatch,
  query,
  where,
  or,
  getDocs,
} from 'firebase/firestore';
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
import { deleteFile, syncJsonFileWithVerification } from '../services/googleDriveService';
import { buildCanonicalDrivePath, resolveSemesterSession } from '../utils/drivePaths';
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

/**
 * Extract a clean Google Drive File ID from a variety of potential inputs:
 * 1. A raw File ID (e.g., '1abc_123')
 * 2. A full view URL (.../file/d/FILE_ID/view)
 * 3. An open URL (...?id=FILE_ID)
 */
const extractDriveId = (input: string | null | undefined): string | null => {
  if (!input || typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  // 1. Check for /d/FILE_ID/ pattern
  const dMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{25,})\b/);
  if (dMatch) return dMatch[1];

  // 2. Check for id=FILE_ID pattern
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{25,})\b/);
  if (idMatch) return idMatch[1];

  // 3. Fallback: If it looks like a raw ID (no slashes, no dots, right length)
  if (!trimmed.includes('/') && !trimmed.includes('.') && trimmed.length >= 20) {
    return trimmed;
  }

  return null;
};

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
    submissionMethod?: 'typed' | 'handwritten',
    answersJsonDriveId?: string,
  ) => Promise<void>;
  startExamAttempt: (aId: string, sId: string, initialRemainingTime?: number) => Promise<void>;
  saveExamAttemptDraft: (
    aId: string,
    sId: string,
    draftAnswers: Record<string, any>,
    remainingTime?: number,
    submissionMethod?: 'typed' | 'handwritten',
  ) => Promise<void>;
  clearExamAttempt: (aId: string, sId: string) => Promise<void>;
  unlockExamAttempt: (aId: string, sId: string, reason: string) => Promise<void>;
  unlockMarks: (aId: string, sId: string, reason: string) => Promise<void>;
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
  batchUpdateStudents: (items: any[]) => Promise<void>;
  addCourses: (items: any[]) => Promise<void>;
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

  const setupSeededCollection = (name: string, setter: any, initial: any[]) => {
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

  const setupScopedCollection = (name: string, queryRef: any, setter: any) =>
    onSnapshot(
      queryRef,
      (snapshot) => {
        setter(snapshot.docs.map((d: any) => ({ id: d.id, ...d.data() })));
      },
      (error) => {
        captureError(error, { source: 'firestore.onSnapshot.scoped', collection: name });
      },
    );

  const setupChunkedInCollection = (
    name: string,
    fieldPath: any,
    rawValues: Array<string | undefined | null>,
    setter: any,
    chunkSize = 10,
  ) => {
    const values = Array.from(
      new Set(
        rawValues.filter((value): value is string => typeof value === 'string' && value.length > 0),
      ),
    );

    if (values.length === 0) {
      setter([]);
      return () => {};
    }

    const chunks: string[][] = [];
    for (let i = 0; i < values.length; i += chunkSize) {
      chunks.push(values.slice(i, i + chunkSize));
    }

    const chunkSnapshots = new Map<number, any[]>();
    const syncMergedResults = () => {
      const merged = new Map<string, any>();
      chunkSnapshots.forEach((items) => {
        items.forEach((item) => merged.set(item.id, item));
      });
      setter(Array.from(merged.values()));
    };

    const unsubs = chunks.map((chunk, index) =>
      onSnapshot(
        query(collection(db, name), where(fieldPath, 'in', chunk)),
        (snapshot) => {
          chunkSnapshots.set(
            index,
            snapshot.docs.map((d) => ({ id: d.id, ...d.data() })),
          );
          syncMergedResults();
        },
        (error) => {
          captureError(error, {
            source: 'firestore.onSnapshot.chunked',
            collection: name,
            chunkIndex: index,
          });
        },
      ),
    );

    return () => {
      unsubs.forEach((unsub) => unsub());
    };
  };

  const resetDeferredCollections = () => {
    setPrograms(INITIAL_PROGRAMS);
    setFaculty(INITIAL_FACULTY);
    setCourses(INITIAL_COURSES);
    setStudents(INITIAL_STUDENTS);
    setAssessmentTemplates(INITIAL_ASSESSMENT_TEMPLATES);
    setAssessments([]);
    setQuestions([]);
    setSubmissions([]);
    setActiveAttempts([]);
    setMarks([]);
  };

  // Gateway: only settings needed for branding + admin PIN
  useEffect(() => {
    const unsub = setupSeededCollection('settings', setSettingsList, [INITIAL_SETTINGS]);
    setIsLoading(false);
    return () => unsub();
  }, []);

  // All data collections — deferred until after login to eliminate gateway read costs
  useEffect(() => {
    if (view === 'gateway') resetDeferredCollections();
  }, [view]);

  useEffect(() => {
    if (user?.role !== 'admin') return;

    const unsubs = [
      setupSeededCollection('programs', setPrograms, INITIAL_PROGRAMS),
      setupSeededCollection('faculty', setFaculty, INITIAL_FACULTY),
      setupSeededCollection('courses', setCourses, INITIAL_COURSES),
      setupSeededCollection('students', setStudents, INITIAL_STUDENTS),
      setupSeededCollection(
        'assessmentTemplates',
        setAssessmentTemplates,
        INITIAL_ASSESSMENT_TEMPLATES,
      ),
      setupSeededCollection('assessments', setAssessments, []),
      setupSeededCollection('questions', setQuestions, []),
      setupSeededCollection('submissions', setSubmissions, []),
      setupSeededCollection('activeAttempts', setActiveAttempts, []),
      setupSeededCollection('marks', setMarks, []),
    ];

    return () => {
      unsubs.forEach((unsub) => unsub());
      resetDeferredCollections();
    };
  }, [user?.role]);

  useEffect(() => {
    if (user?.role !== 'student' || !user?.id || !user.programId) return;

    setCourses([]);
    setAssessments([]);
    setQuestions([]);
    setSubmissions([]);
    setActiveAttempts([]);
    setMarks([]);

    const courseQuery =
      user.semester && user.semester.trim()
        ? query(
            collection(db, 'courses'),
            where('programId', '==', user.programId),
            where('semester', '==', user.semester),
          )
        : query(collection(db, 'courses'), where('programId', '==', user.programId));

    const unsubs = [
      setupSeededCollection('faculty', setFaculty, INITIAL_FACULTY),
      setupScopedCollection('courses', courseQuery, setCourses),
      setupScopedCollection(
        'submissions',
        query(collection(db, 'submissions'), where('studentId', '==', user.id)),
        setSubmissions,
      ),
      setupScopedCollection(
        'activeAttempts',
        query(collection(db, 'activeAttempts'), where('studentId', '==', user.id)),
        setActiveAttempts,
      ),
      setupScopedCollection(
        'marks',
        query(collection(db, 'marks'), where('studentId', '==', user.id)),
        setMarks,
      ),
    ];

    setPrograms([]);
    setStudents([]);
    setAssessmentTemplates([]);

    return () => {
      unsubs.forEach((unsub) => unsub());
      setFaculty([]);
      setCourses([]);
      setSubmissions([]);
      setActiveAttempts([]);
      setMarks([]);
    };
  }, [user?.id, user?.programId, user?.role, user?.semester]);

  useEffect(() => {
    if (user?.role !== 'student' || !user?.id) return;

    return setupChunkedInCollection(
      'assessments',
      'courseId',
      courses.map((course) => course.id),
      setAssessments,
    );
  }, [courses, user?.id, user?.role]);

  useEffect(() => {
    if (user?.role !== 'student' || !user?.id) return;

    return setupChunkedInCollection(
      'questions',
      documentId(),
      assessments.map((assessment) => assessment.id),
      setQuestions,
    );
  }, [assessments, user?.id, user?.role]);

  useEffect(() => {
    if (user?.role !== 'faculty' || !user?.id) return;

    setCourses([]);
    setStudents([]);
    setAssessments([]);
    setQuestions([]);
    setSubmissions([]);
    setActiveAttempts([]);
    setMarks([]);

    const unsubs = [
      setupSeededCollection('programs', setPrograms, INITIAL_PROGRAMS),
      setupSeededCollection(
        'assessmentTemplates',
        setAssessmentTemplates,
        INITIAL_ASSESSMENT_TEMPLATES,
      ),
      setupScopedCollection(
        'courses',
        query(
          collection(db, 'courses'),
          or(where('facultyId', '==', user.id), where('facultyHistory', 'array-contains', user.id)),
        ),
        setCourses,
      ),
    ];

    setFaculty([]);

    return () => {
      unsubs.forEach((unsub) => unsub());
      setPrograms([]);
      setAssessmentTemplates([]);
      setCourses([]);
    };
  }, [user?.id, user?.role]);

  useEffect(() => {
    if (user?.role !== 'faculty' || !user?.id) return;

    const studentsUnsub = setupChunkedInCollection(
      'students',
      'programId',
      courses.map((course) => course.programId),
      setStudents,
    );
    const assessmentsUnsub = setupChunkedInCollection(
      'assessments',
      'courseId',
      courses.map((course) => course.id),
      setAssessments,
    );

    return () => {
      studentsUnsub();
      assessmentsUnsub();
      setStudents([]);
      setAssessments([]);
    };
  }, [courses, user?.id, user?.role]);

  useEffect(() => {
    if (user?.role !== 'faculty' || !user?.id) return;

    const assessmentIds = assessments.map((assessment) => assessment.id);
    const unsubs = [
      setupChunkedInCollection('questions', documentId(), assessmentIds, setQuestions),
      setupChunkedInCollection('submissions', 'assessmentId', assessmentIds, setSubmissions),
      setupChunkedInCollection('activeAttempts', 'assessmentId', assessmentIds, setActiveAttempts),
      setupChunkedInCollection('marks', 'assessmentId', assessmentIds, setMarks),
    ];

    return () => {
      unsubs.forEach((unsub) => unsub());
      setQuestions([]);
      setSubmissions([]);
      setActiveAttempts([]);
      setMarks([]);
    };
  }, [assessments, user?.id, user?.role]);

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
      Object.keys(sessionStorage).forEach((key) => {
        if (
          key.startsWith('student-guidelines-') ||
          key.startsWith('student-visible-assessments-')
        ) {
          sessionStorage.removeItem(key);
        }
      });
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
      const course = courses.find((item: any) => item.id === a.courseId);
      const maxAllowed = Number(course?.ciaMaxMarks ?? 40);
      const siblingTotal = assessments
        .filter(
          (item: any) => item.courseId === a.courseId && (item.session || '') === (a.session || ''),
        )
        .reduce((sum: number, item: any) => sum + Number(item.maxScore || 0), 0);
      const nextTotal = siblingTotal + Number(a.maxScore || 0);

      if (nextTotal > maxAllowed) {
        throw new Error(
          `Component total would become ${nextTotal}, which exceeds the course limit of ${maxAllowed}.`,
        );
      }

      await assessmentActions.add(a);
      await questionActions.add({ id: a.id, questions: qs });
    },
    editAssessment: async (a: Assessment, qs: Question[]) => {
      const existingAssessment = assessments.find((item: any) => item.id === a.id);
      const course = courses.find((item: any) => item.id === a.courseId);
      const maxAllowed = Number(course?.ciaMaxMarks ?? 40);
      const siblingTotal = assessments
        .filter(
          (item: any) =>
            item.courseId === a.courseId &&
            item.id !== a.id &&
            (item.session || '') === (a.session || ''),
        )
        .reduce((sum: number, item: any) => sum + Number(item.maxScore || 0), 0);
      const nextTotal = siblingTotal + Number(a.maxScore || 0);

      if (nextTotal > maxAllowed) {
        throw new Error(
          `Component total would become ${nextTotal}, which exceeds the course limit of ${maxAllowed}.`,
        );
      }

      if (existingAssessment?.published) {
        const maxScoreChanged =
          Number(existingAssessment.maxScore || 0) !== Number(a.maxScore || 0);

        if (maxScoreChanged) {
          throw new Error('Unit Score is locked after publish. Unpublish to change it.');
        }
      }

      await assessmentActions.update(a);
      // Only write questions doc when questions are provided; prevents
      // accidental overwrite with [] (e.g. publish-toggle before state loads).
      if (qs.length > 0) {
        await questionActions.update({ id: a.id, questions: qs });
      }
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
      // When Notes scoring mode is active, use the notesScore as the effective score
      const rawScore =
        gradingMeta?.useNotesScore && gradingMeta.notesScore != null
          ? Number(gradingMeta.notesScore)
          : assessmentQuestions.length > 0
            ? computedQuestionTotal
            : Number(total || 0);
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
      submissionMethod?: 'typed' | 'handwritten',
      answersJsonDriveId?: string,
    ) => {
      const id = `${aId}_${sId}`;
      const before = submissions.find((sub: any) => sub.id === id) || null;
      const currentAttempts = Number(before?.attempts ?? 0);
      const finalAttemptCount = Number.isFinite(Number(attemptCount))
        ? Number(attemptCount)
        : currentAttempts + 1;
      // --- Enhanced Submission Logic ---
      // 1. Always upload both PDF and JSON for manual/typed answers
      // 2. Always update file IDs after upload
      // 3. For handwritten, ensure only one file per student per assessment
      // 4. On unlock/resubmission, clear old file IDs and delete old files
      // 5. Robust error handling

      let updatedDriveFileId = driveFileId || before?.driveFileId;
      let updatedAnswersJsonDriveId = answersJsonDriveId || before?.answersJsonDriveId;
      let updatedNotesDriveFileId = notesDriveFileId || before?.notesDriveFileId;

      // Backfill Drive artifacts when the caller did not already provide them.
      if (activeSettings?.googleAppsScriptUrl) {
        const assessmentForSync = assessments.find((a: any) => a.id === aId);
        const courseForSync = courses.find((c: any) => c.id === assessmentForSync?.courseId);
        const studentForSync = students.find((s: any) => s.id === sId);
        let courseFaculty = faculty.find((f: any) => f.id === courseForSync?.facultyId);
        if (!courseFaculty && courseForSync?.facultyId) {
          courseFaculty = faculty.find((f: any) => f.name === courseForSync.facultyId);
        }
        const facultyName = courseFaculty?.name || 'Unknown Faculty';
        const questions = (questionsMap[aId] || []) as Question[];

        // --- Manual/Typed: Upload PDF and JSON ---
        if (submissionMethod === 'typed' && assessmentForSync && courseForSync && studentForSync) {
          // PDF
          if (!updatedDriveFileId) {
            try {
              const pdfId = await syncSubmission(
                courseForSync,
                assessmentForSync,
                studentForSync,
                {
                  ...(before || {}),
                  answers,
                  driveFileId: updatedDriveFileId,
                } as Submission,
                activeSettings,
                activeSettings.googleAppsScriptUrl,
                facultyName,
                questions,
              );
              if (pdfId) updatedDriveFileId = pdfId;
            } catch (err) {
              captureError(err, {
                source: 'submission.typedPdfSync',
                assessmentId: aId,
                studentId: sId,
              });
            }
          }
          // JSON
          if (!updatedAnswersJsonDriveId) {
            try {
              const fileName =
                `${studentForSync.name}_${studentForSync.prfId}_${assessmentForSync.type}_${courseForSync.code}_answers.json`.replace(
                  /[^a-z0-9._-]/gi,
                  '_',
                );
              const category = 'Submissions';
              const path = buildCanonicalDrivePath(
                facultyName,
                courseForSync,
                category,
                assessmentForSync.type,
                resolveSemesterSession(courseForSync, activeSettings),
              );
              const jsonId = await syncJsonFileWithVerification(
                answers,
                fileName,
                path,
                activeSettings.googleAppsScriptUrl,
                updatedAnswersJsonDriveId,
              );
              if (jsonId) updatedAnswersJsonDriveId = jsonId;
            } catch (err) {
              captureError(err, {
                source: 'submission.typedJsonSync',
                assessmentId: aId,
                studentId: sId,
              });
            }
          }
        }

        // --- Handwritten: Only upload PDF, ensure no duplicates ---
        if (submissionMethod === 'handwritten' && notesDriveFileId) {
          // The UI should ensure only one upload, but we can enforce by always updating the fileId
          updatedNotesDriveFileId = notesDriveFileId;
        }
      }

      // Update Firestore with the latest file IDs
      const shouldStripTypedAnswers =
        submissionMethod === 'typed' && Boolean(updatedAnswersJsonDriveId);
      const shouldStripHandwrittenAnswers =
        submissionMethod === 'handwritten' && Boolean(updatedNotesDriveFileId);

      const payload = {
        id: `${aId}_${sId}`,
        assessmentId: aId,
        studentId: sId,
        status: 'submitted' as const,
        answers: shouldStripTypedAnswers || shouldStripHandwrittenAnswers ? {} : answers,
        driveFileId: updatedDriveFileId,
        answersJsonDriveId: updatedAnswersJsonDriveId,
        notesDriveFileId: updatedNotesDriveFileId,
        remainingTime,
        submissionMethod,
        attempts: finalAttemptCount,
        submittedAt: new Date().toISOString(),
      };
      await submissionActions.update(payload);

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
      submissionMethod?: 'typed' | 'handwritten',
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
        submissionMethod,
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
        answers: {}, // Clean slate: remove previous answers
        questionMarks: {},
        submittedAt: null,
        driveFileId: null,
        answersJsonDriveId: null,
        notesDriveFileId: null, // Also clear handwritten upload reference
        submissionMethod: null, // Clear method to allow fresh choice
        remainingTime: previousRemainingTime,
      };

      // Cleanup Google Drive files in the background to prevent duplicates
      if (activeSettings?.googleAppsScriptUrl) {
        const ids: string[] = [];
        const dId = extractDriveId(existing.driveFileId);
        const jId = extractDriveId(existing.answersJsonDriveId);
        const nId = extractDriveId(existing.notesDriveFileId);
        if (dId) ids.push(dId);
        if (jId) ids.push(jId);
        if (nId) ids.push(nId);
        if (existing.driveLinks) {
          Object.values(existing.driveLinks).forEach((val: any) => {
            const fid = extractDriveId(val as string);
            if (fid) ids.push(fid);
          });
        }

        const uniqueIds = Array.from(new Set(ids));
        uniqueIds.forEach((fid) => {
          void deleteFile(fid, activeSettings.googleAppsScriptUrl!).catch((err) =>
            console.error(`[UnlockAttemptCleanup] Failed to delete old file ${fid}:`, err),
          );
        });
      }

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
          draftAnswers: {}, // Clean slate for draft as well
        },
        { merge: true },
      );
      batch.delete(markRef);

      await batch.commit();
    },
    unlockMarks: async (aId: string, sId: string, _reason: string) => {
      const markId = `${aId}_${sId}`;
      const existing = marks.find((item: any) => item.id === markId);
      if (!existing) throw new Error('No saved grading record found for this student.');
      await markActions.remove(markId);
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
    deleteProgram: async (id: string, skip = false) => {
      try {
        // Cascade to courses
        const courseSnap = await getDocs(
          query(collection(db, 'courses'), where('programId', '==', id)),
        );
        for (const cDoc of courseSnap.docs) {
          await value.deleteCourse(cDoc.id);
        }
        // Cascade to students
        const studentSnap = await getDocs(
          query(collection(db, 'students'), where('programId', '==', id)),
        );
        for (const sDoc of studentSnap.docs) {
          await value.deleteStudent(sDoc.id);
        }
        await programActions.remove(id, skip);
      } catch (error) {
        console.error('Failed to delete program and cascade:', error);
        throw error;
      }
    },
    addFaculty: (item: any, skip = false) => facultyActions.add(item, skip),
    updateFaculty: (item: any, skip = false) => facultyActions.update(item, skip),
    deleteFaculty: async (id: string, skip = false) => {
      try {
        // Cascade to courses
        const courseSnap = await getDocs(
          query(collection(db, 'courses'), where('facultyId', '==', id)),
        );
        for (const cDoc of courseSnap.docs) {
          await value.deleteCourse(cDoc.id);
        }
        await facultyActions.remove(id, skip);
      } catch (error) {
        console.error('Failed to delete faculty and cascade:', error);
        throw error;
      }
    },
    addCourse: (item: any, skip = false) => courseActions.add(item, skip),
    updateCourse: (item: any, skip = false) => courseActions.update(item, skip),
    deleteCourse: async (id: string) => {
      const scriptsUrl = activeSettings?.googleAppsScriptUrl;
      try {
        const courseSnap = await getDoc(doc(db, 'courses', id));
        if (courseSnap.exists()) {
          const courseData = courseSnap.data() as Course;
          const marksheetId = extractDriveId(courseData.marksheetDriveId);
          if (marksheetId && scriptsUrl) {
            deleteFile(marksheetId, scriptsUrl).catch((err) =>
              console.error(`[CourseCleanup] Failed to trash marksheet ${marksheetId}:`, err),
            );
          }
        }

        const assessSnap = await getDocs(
          query(collection(db, 'assessments'), where('courseId', '==', id)),
        );
        for (const aDoc of assessSnap.docs) {
          await value.deleteAssessment(aDoc.id);
        }
        await deleteDoc(doc(db, 'courses', id));
      } catch (error) {
        console.error('Failed to delete course and cascade:', error);
        throw error;
      }
    },
    addStudents: (items: any[], skip = false) => studentActions.addMany(items, skip),
    updateStudent: (item: any, skip = false) => studentActions.update(item, skip),
    deleteStudent: async (id: string) => {
      const scriptsUrl = activeSettings?.googleAppsScriptUrl;
      const fileIdsToDelete: string[] = [];
      try {
        const subSnap = await getDocs(
          query(collection(db, 'submissions'), where('studentId', '==', id)),
        );
        const batch = writeBatch(db);

        subSnap.docs.forEach((sDoc) => {
          const s = sDoc.data() as Submission;
          batch.delete(sDoc.ref);
          const dId = extractDriveId(s.driveFileId);
          const jId = extractDriveId(s.answersJsonDriveId);
          const nId = extractDriveId(s.notesDriveFileId);
          const fId = extractDriveId(s.driveFolderId);
          if (dId) fileIdsToDelete.push(dId);
          if (jId) fileIdsToDelete.push(jId);
          if (nId) {
            fileIdsToDelete.push(nId);
          } else if (s.submissionMethod === 'handwritten') {
            console.warn(
              `[DeleteStudent] Submission ${sDoc.id} is handwritten but notesDriveFileId is missing!`,
            );
          }
          if (fId) fileIdsToDelete.push(fId);
          if (s.driveLinks) {
            Object.values(s.driveLinks).forEach((val) => {
              const fid = extractDriveId(val as string);
              if (fid) fileIdsToDelete.push(fid);
            });
          }
        });

        const marksSnap = await getDocs(
          query(collection(db, 'marks'), where('studentId', '==', id)),
        );
        marksSnap.docs.forEach((mDoc) => batch.delete(mDoc.ref));

        const activeSnap = await getDocs(
          query(collection(db, 'activeAttempts'), where('studentId', '==', id)),
        );
        activeSnap.docs.forEach((aDoc) => batch.delete(aDoc.ref));

        batch.delete(doc(db, 'students', id));
        await batch.commit();

        if (scriptsUrl && fileIdsToDelete.length > 0) {
          const uniqueFileIds = Array.from(new Set(fileIdsToDelete));
          uniqueFileIds.forEach((fid) => {
            deleteFile(fid, scriptsUrl).catch((err) =>
              console.error(`[StudentCleanup] Failed to trash file ${fid}:`, err),
            );
          });
        }
      } catch (error) {
        console.error('Failed to delete student cleanup:', error);
        throw error;
      }
    },
    batchUpdateStudents: (items: any[]) => studentActions.addMany(items, false),
    addCourses: (items: any[]) => courseActions.addMany(items, false),
    addTemplate: templateActions.add,
    deleteTemplate: templateActions.remove,
    addAssessment: (item: any, skip = false) => assessmentActions.add(item, skip),
    updateAssessment: (item: any, skip = false) => assessmentActions.update(item, skip),
    deleteAssessment: async (id: string) => {
      const batch = writeBatch(db);
      const scriptsUrl = activeSettings?.googleAppsScriptUrl;
      const fileIdsToDelete: string[] = [];

      try {
        const qSnap = await getDocs(
          query(collection(db, 'questions'), where('assessmentId', '==', id)),
        );
        qSnap.docs.forEach((qDoc) => batch.delete(qDoc.ref));

        const subSnap = await getDocs(
          query(collection(db, 'submissions'), where('assessmentId', '==', id)),
        );
        subSnap.docs.forEach((sDoc) => {
          const s = sDoc.data() as Submission;
          batch.delete(sDoc.ref);
          const dId = extractDriveId(s.driveFileId);
          const jId = extractDriveId(s.answersJsonDriveId);
          const nId = extractDriveId(s.notesDriveFileId);
          const fId = extractDriveId(s.driveFolderId);
          if (dId) fileIdsToDelete.push(dId);
          if (jId) fileIdsToDelete.push(jId);
          if (nId) {
            fileIdsToDelete.push(nId);
          } else if (s.submissionMethod === 'handwritten') {
            console.warn(
              `[DeleteAssessment] Submission ${sDoc.id} is handwritten but notesDriveFileId is missing!`,
            );
          }
          if (fId) fileIdsToDelete.push(fId);
          if (s.driveLinks) {
            Object.values(s.driveLinks).forEach((val) => {
              const fid = extractDriveId(val as string);
              if (fid) fileIdsToDelete.push(fid);
            });
          }
        });

        const marksSnap = await getDocs(
          query(collection(db, 'marks'), where('assessmentId', '==', id)),
        );
        marksSnap.docs.forEach((mDoc) => batch.delete(mDoc.ref));

        const activeSnap = await getDocs(
          query(collection(db, 'activeAttempts'), where('assessmentId', '==', id)),
        );
        activeSnap.docs.forEach((aDoc) => batch.delete(aDoc.ref));

        const assessmentSnap = await getDoc(doc(db, 'assessments', id));
        if (assessmentSnap.exists()) {
          const assessmentData = assessmentSnap.data() as Assessment;
          const pdfId = extractDriveId(assessmentData?.pdfFileId);
          const jsonDataId = extractDriveId(assessmentData?.driveFileId);
          if (pdfId) fileIdsToDelete.push(pdfId);
          if (jsonDataId) fileIdsToDelete.push(jsonDataId);
          batch.delete(assessmentSnap.ref);
        }

        await batch.commit();

        if (scriptsUrl && fileIdsToDelete.length > 0) {
          const uniqueFileIds = Array.from(new Set(fileIdsToDelete));
          uniqueFileIds.forEach((fid) => {
            deleteFile(fid, scriptsUrl).catch((err) =>
              console.error(`[DriveCleanup] Failed to trash file ${fid}:`, err),
            );
          });
        }
      } catch (error) {
        console.error('Failed to delete assessment cleanup:', error);
        throw error;
      }
    },
    addQuestions: (item: any, skip = false) => questionActions.add(item, skip),
    updateQuestions: (item: any, skip = false) => questionActions.update(item, skip),
    deleteQuestions: (id: string, skip = false) => questionActions.remove(id, skip),
    updateSubmissions: (item: any, skip = false) => submissionActions.update(item, skip),
    deleteSubmission: async (id: string, skip = false) => {
      const scriptsUrl = activeSettings?.googleAppsScriptUrl;
      const fileIdsToDelete: string[] = [];
      try {
        const sub = submissions.find((s) => s.id === id);
        if (sub) {
          const dId = extractDriveId(sub.driveFileId);
          const jId = extractDriveId(sub.answersJsonDriveId);
          const nId = extractDriveId(sub.notesDriveFileId);
          const fId = extractDriveId(sub.driveFolderId);
          if (dId) fileIdsToDelete.push(dId);
          if (jId) fileIdsToDelete.push(jId);
          if (nId) fileIdsToDelete.push(nId);
          if (fId) fileIdsToDelete.push(fId);
          if (sub.driveLinks) {
            Object.values(sub.driveLinks).forEach((val) => {
              const fid = extractDriveId(val as string);
              if (fid) fileIdsToDelete.push(fid);
            });
          }
        }

        await submissionActions.remove(id, skip);

        if (scriptsUrl && fileIdsToDelete.length > 0) {
          const uniqueFileIds = Array.from(new Set(fileIdsToDelete));
          uniqueFileIds.forEach((fid) => {
            deleteFile(fid, scriptsUrl).catch((err) =>
              console.error(`[SubmissionCleanup] Failed to trash file ${fid}:`, err),
            );
          });
        }
      } catch (error) {
        console.error('Failed to delete submission cleanup:', error);
        throw error;
      }
    },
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
