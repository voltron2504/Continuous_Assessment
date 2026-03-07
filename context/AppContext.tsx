import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { collection, doc, getDocs, setDoc, deleteDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { db } from '../firebase';
import {
  INITIAL_SETTINGS, INITIAL_PROGRAMS, INITIAL_FACULTY,
  INITIAL_COURSES, INITIAL_STUDENTS, INITIAL_ASSESSMENT_TEMPLATES
} from '../constants';
import { captureError } from '../utils/errorLogger';
import { 
  Role, User, UniversitySettings, Faculty, Student, Course, 
  Program, Assessment, Question, Submission, Mark, AssessmentTemplate, ActiveAttempt 
} from '../types';

interface AppContextType {
  view: 'gateway' | 'admin' | 'faculty' | 'student';
  setView: (view: 'gateway' | 'admin' | 'faculty' | 'student') => void;
  user: any;
  setUser: (user: any) => void;
  isDarkMode: boolean;
  setIsDarkMode: (isDark: boolean) => void;
  isLoading: boolean;
  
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
  saveMarks: (aId: string, sId: string, qMarks: any, total: number, isFinalized: boolean) => Promise<void>;
  attemptExam: (aId: string, sId: string, answers: any, driveFileId?: string, remainingTime?: number, attemptCount?: number, notesDriveFileId?: string) => Promise<void>;
  startExamAttempt: (aId: string, sId: string, initialRemainingTime?: number) => Promise<void>;
  saveExamAttemptDraft: (aId: string, sId: string, draftAnswers: Record<string, any>, remainingTime?: number) => Promise<void>;
  clearExamAttempt: (aId: string, sId: string) => Promise<void>;
  changePassword: (newPass: string) => Promise<void>;
  changeAvatar: (url: string) => Promise<void>;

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

const cleanUndefined = (obj: any): any => {
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj;
  if (Array.isArray(obj)) return obj.map(cleanUndefined);
  const clean: any = {};
  Object.keys(obj).forEach(key => {
    const val = obj[key];
    if (val !== undefined) clean[key] = cleanUndefined(val);
  });
  return clean;
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [view, setView] = useState<'gateway' | 'admin' | 'faculty' | 'student'>('gateway');
  const [user, setUser] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isLoading, setIsLoading] = useState(true);

  // Firestore Collections
  const [settingsList, setSettingsList] = useState<UniversitySettings[]>([INITIAL_SETTINGS]);
  const [programs, setPrograms] = useState<Program[]>(INITIAL_PROGRAMS);
  const [faculty, setFaculty] = useState<Faculty[]>(INITIAL_FACULTY);
  const [courses, setCourses] = useState<Course[]>(INITIAL_COURSES);
  const [students, setStudents] = useState<Student[]>(INITIAL_STUDENTS);
  const [assessmentTemplates, setAssessmentTemplates] = useState<AssessmentTemplate[]>(INITIAL_ASSESSMENT_TEMPLATES);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [questions, setQuestions] = useState<any[]>([]);
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [activeAttempts, setActiveAttempts] = useState<ActiveAttempt[]>([]);
  const [marks, setMarks] = useState<any[]>([]);

  const setupCollection = (name: string, setter: any, initial: any[]) => {
    const colRef = collection(db, name);
    return onSnapshot(
      colRef,
      (snapshot) => {
        if (snapshot.empty && initial.length > 0) {
          initial.forEach(item => {
            if (item.id) setDoc(doc(colRef, item.id), item);
          });
          setter(initial);
        } else {
          setter(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
        }
      },
      (error) => {
        captureError(error, { source: 'firestore.onSnapshot', collection: name });
      }
    );
  };

  // Always-on collections needed for gateway & login
  useEffect(() => {
    const unsubs = [
      setupCollection('settings', setSettingsList, [INITIAL_SETTINGS]),
      setupCollection('programs', setPrograms, INITIAL_PROGRAMS),
      setupCollection('faculty', setFaculty, INITIAL_FACULTY),
      setupCollection('courses', setCourses, INITIAL_COURSES),
      setupCollection('students', setStudents, INITIAL_STUDENTS)
    ];
    setIsLoading(false);
    return () => unsubs.forEach(u => u());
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
      setupCollection('marks', setMarks, [])
    ];
    return () => unsubs.forEach(u => u());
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
          else setter((prev: any) => prev.map((d: any) => d.id === item.id ? item : d));
        } catch (error) {
          captureError(error, { source: 'firestore.update', collection: colName, itemId: item?.id });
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
              items.slice(i, i + 500).forEach(item => {
                batch.set(doc(colRef, item.id), cleanUndefined(item));
              });
              await batch.commit();
            }
          } else {
            setter((prev: any) => [...prev, ...items]);
          }
        } catch (error) {
          captureError(error, { source: 'firestore.addMany', collection: colName, itemCount: items.length });
          throw error;
        }
      }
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

  const submissionsMap = useMemo(() => submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {}), [submissions]);
  const activeAttemptsMap = useMemo(() => activeAttempts.reduce((acc, a) => ({ ...acc, [a.id]: a }), {}), [activeAttempts]);
  const questionsMap = useMemo(() => questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {}), [questions]);
  const marksMap = useMemo(() => marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {}), [marks]);

  const activeSettings = settingsList[0] || INITIAL_SETTINGS;

  const value = {
    view, setView, user, setUser, isDarkMode, setIsDarkMode, isLoading,
    settings: activeSettings,
    programs, faculty, courses, students, assessmentTemplates, assessments, questions, submissions, activeAttempts, marks,
    submissionsMap, activeAttemptsMap, questionsMap, marksMap,

    logout: () => {
      setView('gateway');
      setUser(null);
      sessionStorage.removeItem('session');
      window.location.hash = '';
    },
    updateAdminPassword: (p: string) => settingsActions.update({ ...activeSettings, adminPassword: p }),
    saveAssessment: async (a: Assessment, qs: Question[]) => {
      await assessmentActions.add(a);
      await questionActions.add({ id: a.id, questions: qs });
    },
    editAssessment: async (a: Assessment, qs: Question[]) => {
      await assessmentActions.update(a);
      await questionActions.update({ id: a.id, questions: qs });
    },
    saveMarks: (aId: string, sId: string, qMarks: any, total: number, isFinalized: boolean) => {
      const markId = `${aId}_${sId}`;
      return markActions.update({ id: markId, assessmentId: aId, studentId: sId, questionMarks: qMarks, total, isFinalized, updatedAt: new Date().toISOString() });
    },
    attemptExam: (aId: string, sId: string, answers: any, driveFileId?: string, remainingTime?: number, attemptCount?: number, notesDriveFileId?: string) => {
      return submissionActions.update({ 
        id: `${aId}_${sId}`, 
        assessmentId: aId, 
        studentId: sId, 
        answers, 
        driveFileId, 
        remainingTime,
        attempts: attemptCount,
        notesDriveFileId,
        submittedAt: new Date().toISOString() 
      });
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
        draftAnswers: {}
      });
    },
    saveExamAttemptDraft: (aId: string, sId: string, draftAnswers: Record<string, any>, remainingTime?: number) => {
      const id = `${aId}_${sId}`;
      return activeAttemptActions.update({
        id,
        assessmentId: aId,
        studentId: sId,
        status: 'active',
        lastSavedAt: Date.now(),
        remainingTime,
        draftAnswers
      });
    },
    clearExamAttempt: (aId: string, sId: string) => {
      const id = `${aId}_${sId}`;
      return activeAttemptActions.remove(id);
    },
    changePassword: (newPass: string) => studentActions.update({ ...user, password: newPass }),
    changeAvatar: (url: string) => studentActions.update({ ...user, avatar: url }),

    updateSettings: settingsActions.update,
    addProgram: programActions.add, updateProgram: programActions.update, deleteProgram: programActions.remove,
    addFaculty: facultyActions.add, updateFaculty: facultyActions.update, deleteFaculty: facultyActions.remove,
    addCourse: courseActions.add, updateCourse: courseActions.update, deleteCourse: courseActions.remove,
    addStudents: studentActions.addMany, updateStudent: studentActions.update, deleteStudent: studentActions.remove,
    addTemplate: templateActions.add, deleteTemplate: templateActions.remove,
    addAssessment: assessmentActions.add, updateAssessment: assessmentActions.update, deleteAssessment: assessmentActions.remove,
    addQuestions: questionActions.add, updateQuestions: questionActions.update, deleteQuestions: questionActions.remove,
    updateSubmissions: submissionActions.update, deleteSubmission: submissionActions.remove,
    updateMarks: markActions.update, deleteMark: markActions.remove,
    setStudents, setAssessments, setQuestions, setSubmissions, setMarks
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
};
