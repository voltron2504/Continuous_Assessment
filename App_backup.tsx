
import React, { useState, useEffect } from 'react';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from './firebase'; // Make sure this path is correct
import {
  INITIAL_SETTINGS, INITIAL_PROGRAMS, INITIAL_FACULTY,
  INITIAL_COURSES, INITIAL_STUDENTS, INITIAL_ASSESSMENT_TEMPLATES
} from './constants';
import { Role, UniversitySettings, Faculty, Student, Course, Program, Assessment, Question, Submission, Mark, AssessmentTemplate, APP_VERSION } from './types';
import Gateway from './views/Gateway';
import AdminPortal from './views/AdminPortal';
import FacultyPortal from './views/FacultyPortal';
import StudentPortal from './views/StudentPortal';
import SplashScreen from './components/SplashScreen';
import { syncQuestionPaper, syncQuestionPaperData, syncSubmission, syncMarksheet } from './utils/syncUtils';
import { initGoogleApi, loginToGoogle, deleteAssessmentFolder } from './googleDriveService';
import bcrypt from 'bcryptjs';
import { handleDevLogin, shouldSkipFirestore } from './dev_mode/DevLogic';

// Type declaration for pre-loaded data from index.html
declare global {
  interface Window {
    __PRELOADED_DATA__?: {
      logoUrl: string | null;
      universityName: string | null;
      logoReady: boolean;
    };
  }
}

// Get pre-loaded data (logo is already cached by index.html)
const getPreloadedData = () => {
  return window.__PRELOADED_DATA__ || { logoUrl: null, universityName: null, logoReady: false };
};

// Helper to strip undefined values recursively (Firebase doesn't allow undefined)
const cleanUndefined = (obj: any): any => {
  if (obj === null || typeof obj !== 'object') return obj;
  if (obj instanceof Date) return obj; // Keep Date objects as is
  if (Array.isArray(obj)) return obj.map(cleanUndefined);

  const clean: any = {};
  Object.keys(obj).forEach(key => {
    const val = obj[key];
    if (val !== undefined) {
      clean[key] = cleanUndefined(val);
    }
  });
  return clean;
};

// Custom hook for Firestore persistence
const useFirestoreCollection = (collectionName: string, initialData: any[]) => {
  const [data, setData] = useState<any[]>(initialData);
  const [isLoading, setIsLoading] = useState(true);
  const collectionRef = collection(db, collectionName);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const snapshot = await getDocs(collectionRef);
        if (snapshot.empty) {
          // If the collection is empty, populate it with initial data
          for (const item of initialData) {
            if (item.id) { // Ensure item has an id before trying to save
              await setDoc(doc(collectionRef, item.id), item);
            }
          }
          setData(initialData);
        } else {
          const fetchedData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setData(fetchedData);
        }
      } catch (error) {
        console.error(`Error fetching ${collectionName}:`, error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchData();
  }, [collectionName]);

  const addItem = async (item: any, skipFirestore: boolean = false) => {
    try {
      if (!skipFirestore) {
        const cleaned = cleanUndefined(item);
        await setDoc(doc(collectionRef, item.id), cleaned);
      }
      setData(prevData => [...prevData, item]);
    } catch (error) {
      console.error(`Error adding to ${collectionName}:`, error);
    }
  };

  const updateItem = async (item: any, skipFirestore: boolean = false) => {
    try {
      if (!item.id) {
        console.error("Item must have an id to be updated");
        return;
      }
      if (!skipFirestore) {
        const cleaned = cleanUndefined(item);
        await setDoc(doc(collectionRef, item.id), cleaned, { merge: true });
      }
      setData(prevData => {
        const index = prevData.findIndex(d => d.id === item.id);
        if (index > -1) {
          return prevData.map(d => d.id === item.id ? item : d);
        }
        return [...prevData, item];
      });
    } catch (error) {
      console.error(`Error updating in ${collectionName}:`, error);
    }
  };

  const deleteItem = async (id: string, skipFirestore: boolean = false) => {
    try {
      if (!skipFirestore) {
        await deleteDoc(doc(collectionRef, id));
      }
      setData(prevData => prevData.filter(d => d.id !== id));
    } catch (error) {
      console.error(`Error deleting from ${collectionName}:`, error);
    }
  };

  const addMultipleItems = async (items: any[], skipFirestore: boolean = false) => {
    try {
      if (!skipFirestore) {
        for (const item of items) {
          const cleaned = cleanUndefined(item);
          await setDoc(doc(collectionRef, item.id), cleaned);
        }
      }
      setData(prevData => [...prevData, ...items]);
    } catch (error) {
      console.error(`Error adding multiple items to ${collectionName}:`, error);
    }
  };

  return { data, addItem, updateItem, deleteItem, addMultipleItems, setData, isLoading };
};


export default function App() {
  const [view, setView] = useState<'gateway' | 'admin' | 'faculty' | 'student'>('gateway');
  const [user, setUser] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [showSplash, setShowSplash] = useState(true);
  const [showReloadNotice, setShowReloadNotice] = useState(false);
  const [pendingRoute, setPendingRoute] = useState<'admin' | 'faculty' | 'student' | null>(null);
  const sessionRestoredRef = React.useRef(false);

  // Get pre-loaded data (logo already cached by index.html before React started)
  const preloadedData = getPreloadedData();

  // Global Data State with Firestore Persistence
  const { data: settings, updateItem: updateSettings, isLoading: isSettingsLoading } = useFirestoreCollection('settings', [INITIAL_SETTINGS]);
  const { data: programs, addItem: addProgram, updateItem: updateProgram, deleteItem: deleteProgram } = useFirestoreCollection('programs', INITIAL_PROGRAMS);
  const { data: faculty, addItem: addFaculty, updateItem: updateFaculty, deleteItem: deleteFaculty } = useFirestoreCollection('faculty', INITIAL_FACULTY);
  const { data: courses, addItem: addCourse, updateItem: updateCourse, deleteItem: deleteCourse } = useFirestoreCollection('courses', INITIAL_COURSES);
  const { data: students, addMultipleItems: addStudents, updateItem: updateStudent, deleteItem: deleteStudent, setData: setStudents } = useFirestoreCollection('students', INITIAL_STUDENTS);
  const { data: assessmentTemplates, addItem: addTemplate, deleteItem: deleteTemplate } = useFirestoreCollection('assessmentTemplates', INITIAL_ASSESSMENT_TEMPLATES);
  const { data: assessments, addItem: addAssessment, updateItem: updateAssessment, deleteItem: deleteAssessment, setData: setAssessments } = useFirestoreCollection('assessments', []);
  const { data: questions, addItem: addQuestions, updateItem: updateQuestions, deleteItem: deleteQuestions, setData: setQuestions } = useFirestoreCollection('questions', []);
  const { data: submissions, updateItem: updateSubmissions, deleteItem: deleteSubmission, setData: setSubmissions } = useFirestoreCollection('submissions', []);
  const { data: marks, updateItem: updateMarks, deleteItem: deleteMark, setData: setMarks } = useFirestoreCollection('marks', []);

  // Get current settings
  const currentSettings = settings[0] || INITIAL_SETTINGS;

  // Admin Password State (synced with settings)
  const [adminPassword, setAdminPassword] = useState('0000');

  useEffect(() => {
    if (currentSettings.adminPassword) {
      setAdminPassword(currentSettings.adminPassword);
    }
  }, [currentSettings.adminPassword]);

  // Global Version Check: If running app is older than Firestore minAppVersion, force reload
  useEffect(() => {
    if (currentSettings.minAppVersion && APP_VERSION < currentSettings.minAppVersion) {
      console.warn(`Version Mismatch: Current (${APP_VERSION}) < Required (${currentSettings.minAppVersion}). Forcing Reload...`);
      setShowReloadNotice(true);

      const timer = setTimeout(() => {
        window.location.reload();
      }, 3000); // 3-second grace period for UI notice

      return () => clearTimeout(timer);
    }
  }, [currentSettings.minAppVersion]);

  // Session Persistence & Refresh Guard
  useEffect(() => {
    // 1. Refresh Guard: Log refresh timestamps
    const refreshLog = JSON.parse(sessionStorage.getItem('refreshLog') || '[]');
    const now = Date.now();
    const recentRefreshes = [...refreshLog.filter((t: number) => now - t < 60000), now];
    sessionStorage.setItem('refreshLog', JSON.stringify(recentRefreshes));

    // If more than 10 refreshes in a minute, force logout
    if (recentRefreshes.length > 10) {
      console.warn("Rapid refresh detected. Forcing logout for session safety.");
      sessionStorage.removeItem('session');
      sessionStorage.removeItem('refreshLog');
      return;
    }

    // 2. Session Restoration
    const storedSession = sessionStorage.getItem('session');
    if (storedSession) {
      try {
        const { user: storedUser, view: storedView } = JSON.parse(storedSession);
        if (storedUser && storedView) {
          setUser(storedUser);
          setView(storedView);
          sessionRestoredRef.current = true;
          setShowSplash(false); // Skip logo animation on page refresh if already logged in
        }
      } catch (e) {
        console.error("Error restoring session:", e);
        sessionStorage.removeItem('session');
      }
    }
  }, []);

  // Hash-based routing: Parse URL hash on load and handle changes
  useEffect(() => {
    const handleHashChange = () => {
      // Skip if session was just restored — don't override the restored view
      if (sessionRestoredRef.current) {
        sessionRestoredRef.current = false;
        return;
      }

      const hash = window.location.hash.replace('#/', '').toLowerCase();
      if (['admin', 'faculty', 'student'].includes(hash)) {
        setPendingRoute(hash as 'admin' | 'faculty' | 'student');
      } else if (hash === '' || hash === 'home') {
        setPendingRoute(null);
      }
    };

    // Check initial hash on mount
    handleHashChange();

    // Listen for hash changes
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Update URL hash when view changes
  useEffect(() => {
    if (view !== 'gateway' && user) {
      window.location.hash = `#/${view}`;
    }
  }, [view, user]);

  // Dynamic favicon from university logo
  useEffect(() => {
    const logoUrl = currentSettings.logoUrl || preloadedData.logoUrl;
    if (logoUrl) {
      // Update or create favicon link
      const setFavicon = (rel: string) => {
        let link = document.querySelector(`link[rel*='${rel}']`) as HTMLLinkElement;
        if (!link) {
          link = document.createElement('link');
          link.rel = rel;
          document.head.appendChild(link);
        }
        link.href = logoUrl;
        if (rel.includes('icon')) link.type = 'image/png';
      };

      setFavicon('icon');
      setFavicon('shortcut icon');
      setFavicon('apple-touch-icon');
    }
  }, [currentSettings.logoUrl, preloadedData.logoUrl]);

  // Dynamic page title based on view and university name
  useEffect(() => {
    const universityName = currentSettings.name || preloadedData.universityName || 'Assessment Portal';
    const viewTitles: Record<string, string> = {
      'gateway': universityName,
      'admin': `Admin Portal | ${universityName}`,
      'faculty': `Faculty Portal | ${universityName}`,
      'student': `Student Portal | ${universityName}`
    };
    document.title = viewTitles[view] || universityName;
  }, [view, currentSettings.name, preloadedData.universityName]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  // Google API initialization is no longer needed with the Apps Script backend.

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const handleUpdateSettings = (updatedSettings: UniversitySettings) => {
    // Ensure the settings object has an ID before updating, preferring existing ID
    updateSettings({ ...updatedSettings, id: updatedSettings.id || 'university-settings' }, user?.isDev);
  };

  // Auth Logic
  const handleLogin = async (role: Role, data: any): Promise<{ success: boolean; errorType?: 'prf' | 'password' | 'unauthorized' | 'admin' }> => {
    // Dev Mode Bypass
    const devRes = handleDevLogin(role, data, faculty, students);
    if (devRes) {
      setUser(devRes.user);
      setView(devRes.view);
      sessionStorage.setItem('session', JSON.stringify({ user: devRes.user, view: devRes.view }));
      return { success: true };
    }

    if (role === 'admin') {
      // Check if password is hashed (starts with $2a$ or $2b$) or plain text
      const isHashed = adminPassword.startsWith('$2a$') || adminPassword.startsWith('$2b$');
      let isValid = false;

      if (isHashed) {
        // Use bcrypt to compare
        isValid = await bcrypt.compare(data.password, adminPassword);
      } else {
        // Fallback for legacy plain text passwords
        isValid = data.password === adminPassword;
      }

      if (isValid) {
        const u = { name: 'System Admin', role: 'admin' };
        const v = 'admin';
        setUser(u);
        setView(v);
        sessionStorage.setItem('session', JSON.stringify({ user: u, view: v }));
        return { success: true };
      } else return { success: false, errorType: 'admin' };
    } else if (role === 'faculty') {
      const authorizedFaculty = faculty.find(fac => fac.email.toLowerCase() === data.email.toLowerCase());
      if (authorizedFaculty) {
        const u = { ...authorizedFaculty, role: 'faculty' };
        const v = 'faculty';
        setUser(u);
        setView(v);
        sessionStorage.setItem('session', JSON.stringify({ user: u, view: v }));
        return { success: true };
      } else {
        return { success: false, errorType: 'unauthorized' };
      }
    } else if (role === 'student') {
      const s = students.find(std => std.prfId.trim().toUpperCase() === data.prfId.trim().toUpperCase());
      if (s) {
        if (s.password === data.password) {
          const u = { ...s, role: 'student' };
          const v = 'student';
          setUser(u);
          setView(v);
          sessionStorage.setItem('session', JSON.stringify({ user: u, view: v }));
          return { success: true };
        } else {
          return { success: false, errorType: 'password' };
        }
      } else return { success: false, errorType: 'prf' };
    }
    return { success: false };
  };

  const handleLogout = () => {
    setView('gateway');
    setUser(null);
    setPendingRoute(null);
    sessionStorage.removeItem('session');
    window.location.hash = ''; // Clear the hash on logout
  };

  const handleUpdateStudentPassword = (studentId: string, newPassword: string) => {
    const studentToUpdate = students.find(s => s.id === studentId);
    if (studentToUpdate) {
      updateStudent({ ...studentToUpdate, password: newPassword }, user?.isDev);
    }
    if (user && user.id === studentId) {
      setUser({ ...user, password: newPassword });
    }
    alert("Password updated successfully.");
  };

  const handleUpdateStudentAvatar = (studentId: string, avatarUrl: string) => {
    const studentToUpdate = students.find(s => s.id === studentId);
    if (studentToUpdate) {
      updateStudent({ ...studentToUpdate, avatar: avatarUrl }, user?.isDev);
    }
    if (user && user.id === studentId) {
      setUser({ ...user, avatar: avatarUrl });
    }
    alert("Profile picture updated.");
  };

  const handleUpdateAdminPassword = async (newPass: string) => {
    // Hash the password before storing
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPass, salt);
    setAdminPassword(hashedPassword);
    updateSettings({ ...currentSettings, adminPassword: hashedPassword, id: currentSettings.id || 'university-settings' }, user?.isDev);
    alert("Admin Security PIN updated successfully (encrypted).");
  };

  const handleSaveMarks = async (aId: string, sId: string, qMarks: Record<string, number>, total: number, isFinalized: boolean = false, answers?: Record<string, any>) => {
    const key = `${aId}_${sId}`;
    const submissionToUpdate = submissions.find(s => s.id === key);

    // Update Submission with Marks and Answers (if provided)
    // This ensures File IDs from uploads are persisted
    if (submissionToUpdate) {
      updateSubmissions({
        ...submissionToUpdate,
        questionMarks: qMarks,
        status: 'graded',
        answers: answers || submissionToUpdate.answers,
        driveFileId: answers?.uploadedFileId || submissionToUpdate.driveFileId || null,
        notesDriveFileId: (answers as any)?.notesDriveFileId || submissionToUpdate.notesDriveFileId || null
      }, user?.isDev);
    } else {
      const newSub = {
        id: key,
        assessmentId: aId,
        studentId: sId,
        answers: answers || {},
        questionMarks: qMarks,
        status: 'graded' as const,
        attempts: 1,
        startedAt: Date.now(),
        driveFileId: answers?.uploadedFileId || null,
        notesDriveFileId: (answers as any)?.notesDriveFileId || null
      };
      updateSubmissions(newSub, user?.isDev);
    }
    const markToUpdate = marks.find(m => m.id === key);
    const markData = {
      id: key,
      score: total,
      status: 'present' as const,
      remarks: isFinalized ? 'Finalized' : 'Draft',
      isFinalized,
      evaluatedBy: user?.name || 'Faculty',
      evaluatedAt: new Date().toISOString()
    };

    if (markToUpdate) {
      updateMarks({ ...markToUpdate, ...markData }, user?.isDev);
    } else {
      updateMarks(markData, user?.isDev);
    }

    // Background Sync to Google Drive via Apps Script
    const scriptUrl = currentSettings.googleAppsScriptUrl;
    if (scriptUrl && !user?.isDev) {
      const ass = assessments.find(a => a.id === aId);
      const course = courses.find(c => c.id === ass?.courseId);
      if (course) {
        const courseAssessments = assessments.filter(a => a.courseId === course.id);
        const courseStudents = students.filter(s => s.programId === course.programId && s.semester === course.semester);
        // Assuming current user is the faculty, or we find the faculty from course
        const courseFaculty = faculty.find(f => f.id === course.facultyId);
        const facultyName = courseFaculty ? courseFaculty.name : (user.role === 'faculty' ? user.name : "Unknown Faculty");
        const marksheetId = await syncMarksheet(course, courseAssessments, courseStudents, { ...marks, [key]: markData }, scriptUrl, facultyName);
        if (marksheetId) {
          updateCourse({ ...course, marksheetDriveId: marksheetId });
        }
      }
    }
  };

  // Admin function to unlock finalized marks for re-evaluation
  const handleUnlockMark = (markId: string) => {
    const markToUnlock = marks.find(m => m.id === markId);
    if (markToUnlock) {
      updateMarks({
        ...markToUnlock,
        isFinalized: false,
        remarks: 'Unlocked by Admin for re-evaluation',
        evaluatedAt: new Date().toISOString()
      }, user?.isDev);
    }
  };

  const handleAttemptExam = (aId: string, sId: string, answers: Record<string, any>, driveFileId?: string, remainingTime?: number, forceAttemptCount?: number, notesDriveFileId?: string) => {
    // FUNCTION A: Immediate Firestore Recording (JSON Format)
    // This makes the submission instantly visible to Evaluators and Faculty Portal
    const key = `${aId}_${sId}`;
    const existing = submissions.find(s => s.id === key);

    let newAttemptCount = 1;
    if (forceAttemptCount !== undefined) {
      newAttemptCount = forceAttemptCount;
    } else {
      const currentAttempts = existing && existing.attempts ? Number(existing.attempts) : (existing ? 1 : 0);
      newAttemptCount = currentAttempts + 1;
    }

    const startedAt = existing?.startedAt || Date.now();

    // Full answers for Firestore (No truncation for evaluators)
    const submissionData: Submission = {
      id: key,
      assessmentId: aId,
      studentId: sId,
      answers: answers, // Full JSON answers to Firestore
      questionMarks: (existing ? existing.questionMarks : {}),
      status: 'submitted' as const,
      attempts: newAttemptCount,
      startedAt,
      driveFileId: driveFileId || null, // JSON File ID
      notesDriveFileId: notesDriveFileId || null, // Handwritten PDF File ID
      remainingTime: remainingTime || null
    };

    // Save to Firestore immediately
    updateSubmissions(submissionData, user?.isDev);

    // Auto-Scoring for Quiz (Group C) - Part of Firestore Logic
    const ass = assessments.find(a => a.id === aId);
    if (ass && ass.type.toLowerCase().includes('quiz')) {
      const assessmentQs = questions.find(q => q.id === aId)?.questions || [];
      let autoGradedMarks: Record<string, number> = {};
      let totalScore = 0;

      assessmentQs.forEach(q => {
        if (q.type === 'mcq') {
          const studentAns = answers[q.id];
          if (studentAns && studentAns === q.correctAnswer) {
            autoGradedMarks[q.id] = q.marks;
            totalScore += q.marks;
          } else {
            autoGradedMarks[q.id] = 0;
          }
        }
      });
      handleSaveMarks(aId, sId, autoGradedMarks, totalScore, true, answers);
    }

    // FUNCTION B: Background Google Drive PDF Synchronization (Formatted Document)
    // This runs independently and links the Drive URL to the record once ready
    const scriptUrl = currentSettings.googleAppsScriptUrl;

    if (scriptUrl && ass && !user?.isDev) {
      const course = courses.find(c => c.id === ass.courseId);
      const student = students.find(s => s.id === sId);
      if (course && student) {
        const courseFaculty = faculty.find(f => f.id === course.facultyId);
        const facultyName = courseFaculty ? courseFaculty.name : "Unknown Faculty";
        const assessmentQuestions = questions.find(q => q.id === aId)?.questions || [];

        // Fire-and-forget background sync
        (async () => {
          try {
            const generatedPdfId = await syncSubmission(course, ass, student, submissionData, currentSettings, scriptUrl, facultyName, assessmentQuestions);
            if (generatedPdfId) {
              // Re-update submission with the generated PDF ID for Data Downloads
              updateSubmissions({ ...submissionData, driveFileId: generatedPdfId });
            }
          } catch (err) {
            console.error("Background Drive Sync Error:", err);
          }
        })();
      }
    }
  };

  const handleResetSubmission = (submissionId: string) => {
    deleteSubmission(submissionId, user?.isDev);
    deleteMark(submissionId, user?.isDev); // Since mark IDs follow the same aId_sId format as submission IDs
    alert("Submission reset successfully. The student can now re-attempt the assessment.");
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-slate-900' : 'bg-slate-50'}`}>
      {showReloadNotice && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md text-white px-6 text-center">
          <div className="max-w-md animate-pulse">
            <span className="material-symbols-outlined text-6xl text-primary mb-4">cached</span>
            <h2 className="text-2xl font-bold mb-2">Updating Version...</h2>
            <p className="text-slate-400">A critical update has been deployed to ensure security and stability. Please wait a moment while the application refreshes.</p>
          </div>
        </div>
      )}

      {showSplash && (
        <SplashScreen
          onComplete={() => setShowSplash(false)}
          duration={2500}
          universityName={preloadedData.universityName || settings[0]?.name || "Continuous Assessment Portal"}
          logoUrl={preloadedData.logoUrl || settings[0]?.logoUrl}
          logoPreloaded={preloadedData.logoReady}
        />
      )}

      {!showSplash && view === 'gateway' && <Gateway onLogin={handleLogin} settings={settings[0]} onToggleTheme={toggleTheme} isDarkMode={isDarkMode} pendingRoute={pendingRoute} />}

      {view === 'admin' && (
        <AdminPortal
          user={user}
          settings={settings[0]}
          isSettingsLoading={isSettingsLoading}
          programs={programs}
          faculty={faculty}
          courses={courses}
          students={students}
          assessmentTemplates={assessmentTemplates}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onUpdateSettings={handleUpdateSettings}
          onUpdateAdminPassword={handleUpdateAdminPassword}
          onAddProgram={(p) => addProgram(p, user?.isDev)}
          onUpdateProgram={(p) => updateProgram(p, user?.isDev)}
          onDeleteProgram={(id) => deleteProgram(id, user?.isDev)}
          onAddFaculty={(f) => addFaculty(f, user?.isDev)}
          onUpdateFaculty={(f) => updateFaculty(f, user?.isDev)}
          onDeleteFaculty={(id) => deleteFaculty(id, user?.isDev)}
          onAddCourse={async (course) => {
            // 1. Add the course itself
            addCourse(course, user?.isDev);

            // 2. Automatically add default assessments based on templates
            const templates = assessmentTemplates.length > 0 ? assessmentTemplates : [];
            templates.forEach((t, idx) => {
              const aId = `a_${Date.now()}_${idx}`;
              const defaultAss: Assessment = {
                id: aId,
                courseId: course.id,
                title: t.name,
                type: t.name,
                maxScore: t.defaultMaxScore || 4,
                deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 day default
                date: new Date().toISOString(),
                status: 'draft',
                allowNotesUpload: ['Attendance', 'Quiz', 'Viva Voce'].includes(t.name) ? false : true,
                pdfFileId: null,
                driveFileId: null
              };
              addAssessment(defaultAss, user?.isDev);

              // Initialize empty question bank for the assessment
              addQuestions({ id: aId, questions: [] }, user?.isDev);
            });
          }}
          onUpdateCourse={(c) => updateCourse(c, user?.isDev)}
          onDeleteCourse={(id) => deleteCourse(id, user?.isDev)}
          onAddStudents={(s) => addStudents(s, user?.isDev)}
          onUpdateStudent={(s) => updateStudent(s, user?.isDev)}
          onDeleteStudent={(id) => deleteStudent(id, user?.isDev)}
          onAddTemplate={(t) => addTemplate(t, user?.isDev)}
          onDeleteTemplate={(id) => deleteTemplate(id, user?.isDev)}
          assessments={assessments}
          submissions={submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {})}
          questions={questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {})}
          marks={marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {})}
          onUnlockMark={handleUnlockMark}
        />
      )}

      {view === 'faculty' && (
        (() => {
          const facultyCourses = courses.filter(c => c.facultyId === user.id);
          console.log('App - Faculty ID:', user.id);
          console.log('App - All Courses:', courses);
          console.log('App - Filtered Courses:', facultyCourses);
          return (
            <FacultyPortal
              user={user}
              courses={facultyCourses}
              assessments={assessments}
              questions={questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {})}
              students={students}
              marks={marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {})}
              submissions={submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {})}
              assessmentTemplates={assessmentTemplates}
              isDarkMode={isDarkMode}
              onToggleTheme={toggleTheme}
              onLogout={handleLogout}
              onAddAssessment={async (a, q) => {
                // 1. Add to local state/DB first
                addAssessment(a, user?.isDev);
                addQuestions({ id: a.id, questions: q }, user?.isDev);

                // 2. Sync to Drive via Apps Script
                const scriptUrl = currentSettings.googleAppsScriptUrl;
                const course = courses.find(c => c.id === a.courseId);

                if (scriptUrl && course && !user?.isDev) {
                  const facultyName = user.role === 'faculty' ? user.name : "Unknown Faculty";

                  // Sync PDF and capture ID
                  const pdfId = await syncQuestionPaper(course, a, q, currentSettings, scriptUrl, facultyName);

                  // Sync JSON Data and capture ID
                  const dataId = await syncQuestionPaperData(course, a, q, scriptUrl, facultyName);

                  // 3. Update Assessment with Drive IDs
                  if (pdfId || dataId) {
                    updateAssessment({
                      ...a,
                      pdfFileId: pdfId,
                      driveFileId: dataId
                    }, user?.isDev);
                  }
                }
              }}
              onUpdateAssessment={async (a, q) => {
                // 1. Update local state/DB
                updateAssessment(a, user?.isDev);
                updateQuestions({ id: a.id, questions: q }, user?.isDev);

                // 2. Sync to Drive via Apps Script
                const scriptUrl = currentSettings.googleAppsScriptUrl;
                const course = courses.find(c => c.id === a.courseId);

                if (scriptUrl && course && !user?.isDev) {
                  const facultyName = user.role === 'faculty' ? user.name : "Unknown Faculty";

                  // Sync PDF (Pass existing pdfFileId to replace)
                  const pdfId = await syncQuestionPaper(course, a, q, currentSettings, scriptUrl, facultyName, a.pdfFileId);

                  // Sync JSON (Pass existing driveFileId to replace)
                  const dataId = await syncQuestionPaperData(course, a, q, scriptUrl, facultyName, a.driveFileId);

                  // 3. Update Assessment with new IDs (if changed)
                  if (pdfId !== a.pdfFileId || dataId !== a.driveFileId) {
                    updateAssessment({
                      ...a,
                      pdfFileId: pdfId || a.pdfFileId,
                      driveFileId: dataId || a.driveFileId
                    }, user?.isDev);
                  }
                }
              }}
              onDeleteAssessment={async (aId) => {
                const assessmentToDelete = assessments.find(a => a.id === aId);
                deleteAssessment(aId, user?.isDev);
                deleteQuestions(aId, user?.isDev);
                const submissionsForAssessment = submissions.filter(s => s.assessmentId === aId);
                submissionsForAssessment.forEach(s => deleteSubmission(s.id, user?.isDev));
                const marksForAssessment = marks.filter(m => m.id.startsWith(`${aId}_`));
                marksForAssessment.forEach(m => deleteMark(m.id, user?.isDev));

                // Clean up Drive folders if possible
                const scriptUrl = currentSettings.googleAppsScriptUrl;
                if (scriptUrl && assessmentToDelete && !user?.isDev) {
                  const course = courses.find(c => c.id === assessmentToDelete.courseId);
                  const facultyName = user.role === 'faculty' ? user.name : "Unknown Faculty";
                  if (course) {
                    // Path: Faculty Name > Document Type > Subject > Component
                    const qpPath = [facultyName, 'Question Papers', `${course.code}_${course.title}`, assessmentToDelete.type];
                    const subPath = [facultyName, 'Submissions', `${course.code}_${course.title}`, assessmentToDelete.type];

                    // We don't await these to avoid blocking UI deletion, but they run in background
                    deleteAssessmentFolder(qpPath, scriptUrl);
                    deleteAssessmentFolder(subPath, scriptUrl);
                  }
                }
              }}
              onSaveMarks={handleSaveMarks}
              onDeleteSubmission={handleResetSubmission}
              settings={settings[0]}
              programs={programs} // Pass programs for export lookup
            />
          );
        })()
      )}

      {view === 'student' && (
        <StudentPortal
          user={user}
          courses={courses.filter(c => c.programId === user.programId && c.semester === user.semester)}
          assessments={assessments}
          marks={marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {})}
          submissions={submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {})}
          questions={questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {})}
          faculty={faculty}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onAttemptExam={handleAttemptExam}
          onChangePassword={(newPass) => handleUpdateStudentPassword(user.id, newPass)}
          onChangeAvatar={(avatarUrl) => handleUpdateStudentAvatar(user.id, avatarUrl)}
          settings={settings[0]}
        />
      )}
    </div>
  );
}
