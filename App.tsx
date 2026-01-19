
import React, { useState, useEffect } from 'react';
import { 
  INITIAL_SETTINGS, INITIAL_PROGRAMS, INITIAL_FACULTY, 
  INITIAL_COURSES, INITIAL_STUDENTS, INITIAL_ASSESSMENT_TEMPLATES
} from './constants';
import { Role, UniversitySettings, Faculty, Student, Course, Program, Assessment, Question, Submission, Mark, AssessmentTemplate } from './types';
import Gateway from './views/Gateway';
import AdminPortal from './views/AdminPortal';
import FacultyPortal from './views/FacultyPortal';
import StudentPortal from './views/StudentPortal';

// Helper for local storage persistence
const getStored = (key: string, fallback: any) => {
  const data = localStorage.getItem(`ca_portal_${key}`);
  try {
    return data ? JSON.parse(data) : fallback;
  } catch {
    return fallback;
  }
};

const saveStored = (key: string, value: any) => {
  localStorage.setItem(`ca_portal_${key}`, JSON.stringify(value));
};

export default function App() {
  const [view, setView] = useState<'gateway' | 'admin' | 'faculty' | 'student'>('gateway');
  const [user, setUser] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  
  // Global Data State with Persistence
  const [settings, setSettings] = useState<UniversitySettings>(() => getStored('settings', INITIAL_SETTINGS));
  const [adminPassword, setAdminPassword] = useState(() => getStored('admin_password', '0000'));
  const [programs, setPrograms] = useState<Program[]>(() => getStored('programs', INITIAL_PROGRAMS));
  const [faculty, setFaculty] = useState<Faculty[]>(() => getStored('faculty', INITIAL_FACULTY));
  const [courses, setCourses] = useState<Course[]>(() => getStored('courses', INITIAL_COURSES));
  const [students, setStudents] = useState<Student[]>(() => getStored('students', INITIAL_STUDENTS));
  const [assessmentTemplates, setAssessmentTemplates] = useState<AssessmentTemplate[]>(() => getStored('templates', INITIAL_ASSESSMENT_TEMPLATES));
  
  // Evaluation State with Persistence
  const [assessments, setAssessments] = useState<Assessment[]>(() => getStored('assessments', []));
  const [questions, setQuestions] = useState<Record<string, Question[]>>(() => getStored('questions', {}));
  const [submissions, setSubmissions] = useState<Record<string, Submission>>(() => getStored('submissions', {}));
  const [marks, setMarks] = useState<Record<string, Mark>>(() => getStored('marks', {}));

  // Sync state to local storage whenever it changes
  useEffect(() => saveStored('settings', settings), [settings]);
  useEffect(() => saveStored('admin_password', adminPassword), [adminPassword]);
  useEffect(() => saveStored('programs', programs), [programs]);
  useEffect(() => saveStored('faculty', faculty), [faculty]);
  useEffect(() => saveStored('courses', courses), [courses]);
  useEffect(() => saveStored('students', students), [students]);
  useEffect(() => saveStored('templates', assessmentTemplates), [assessmentTemplates]);
  useEffect(() => saveStored('assessments', assessments), [assessments]);
  useEffect(() => saveStored('questions', questions), [questions]);
  useEffect(() => saveStored('submissions', submissions), [submissions]);
  useEffect(() => saveStored('marks', marks), [marks]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  // Auth Logic - Updated to return error types for UI feedback
  const handleLogin = (role: Role, data: any): { success: boolean; errorType?: 'prf' | 'password' | 'unauthorized' | 'admin' } => {
    if (role === 'admin') {
      if (data.password === adminPassword) {
        setUser({ name: 'System Admin', role: 'admin' });
        setView('admin');
        return { success: true };
      } else return { success: false, errorType: 'admin' };
    } else if (role === 'faculty') {
      const authorizedFaculty = faculty.find(fac => fac.email.toLowerCase() === data.email.toLowerCase());
      if (authorizedFaculty) {
        setUser({ ...authorizedFaculty, role: 'faculty' });
        setView('faculty');
        return { success: true };
      } else {
        return { success: false, errorType: 'unauthorized' };
      }
    } else if (role === 'student') {
      const s = students.find(std => std.prfId.toUpperCase() === data.prfId.toUpperCase());
      if (s) {
        if (s.password === data.password) {
          setUser({ ...s, role: 'student' });
          setView('student');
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
    if ((window as any).firebase && (window as any).firebase.auth) {
      (window as any).firebase.auth().signOut().catch(() => {});
    }
  };

  const handleUpdateStudentPassword = (studentId: string, newPassword: string) => {
    setStudents(prev => prev.map(s => s.id === studentId ? { ...s, password: newPassword } : s));
    if (user && user.id === studentId) {
      setUser({ ...user, password: newPassword });
    }
    alert("Password updated successfully.");
  };

  const handleUpdateStudentAvatar = (studentId: string, avatarUrl: string) => {
    setStudents(prev => prev.map(s => s.id === studentId ? { ...s, avatar: avatarUrl } : s));
    if (user && user.id === studentId) {
      setUser({ ...user, avatar: avatarUrl });
    }
    alert("Profile picture updated.");
  };

  const handleUpdateAdminPassword = (newPass: string) => {
    setAdminPassword(newPass);
    alert("Admin Security PIN updated successfully.");
  };

  const handleSaveMarks = (aId: string, sId: string, qMarks: Record<string, number>, total: number) => {
    const key = `${aId}_${sId}`;
    setSubmissions(prev => ({
      ...prev,
      [key]: { ...prev[key], questionMarks: qMarks, status: 'graded' }
    }));
    setMarks(prev => ({
      ...prev,
      [key]: { score: total, status: 'present', remarks: 'Evaluation Finalized' }
    }));
  };

  const handleAttemptExam = (aId: string, sId: string, answers: Record<string, any>) => {
    const key = `${aId}_${sId}`;
    const existing = submissions[key];
    const newCount = existing ? (existing.editCount || 0) + 1 : 0;

    setSubmissions(prev => ({
      ...prev,
      [key]: { 
        assessmentId: aId, 
        studentId: sId, 
        answers, 
        questionMarks: (existing ? existing.questionMarks : {}), 
        status: 'submitted', 
        editCount: newCount 
      }
    }));
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-slate-900' : 'bg-slate-50'}`}>
      {view === 'gateway' && <Gateway onLogin={handleLogin} settings={settings} onToggleTheme={toggleTheme} isDarkMode={isDarkMode} />}
      
      {view === 'admin' && (
        <AdminPortal 
          user={user} 
          settings={settings}
          programs={programs}
          faculty={faculty}
          courses={courses}
          students={students}
          assessmentTemplates={assessmentTemplates}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onUpdateSettings={setSettings}
          onUpdateAdminPassword={handleUpdateAdminPassword}
          onAddProgram={(p) => setPrograms([...programs, p])}
          onUpdateProgram={(p) => setPrograms(programs.map(item => item.id === p.id ? p : item))}
          onDeleteProgram={(id) => setPrograms(programs.filter(p => p.id !== id))}
          onAddFaculty={(f) => setFaculty([...faculty, f])}
          onUpdateFaculty={(f) => setFaculty(faculty.map(item => item.id === f.id ? f : item))}
          onDeleteFaculty={(id) => setFaculty(faculty.filter(f => f.id !== id))}
          onAddCourse={(c) => setCourses([...courses, c])}
          onUpdateCourse={(c) => setCourses(courses.map(item => item.id === c.id ? c : item))}
          onDeleteCourse={(id) => setCourses(courses.filter(c => c.id !== id))}
          onAddStudents={(s) => setStudents([...students, ...s])}
          onUpdateStudent={(s) => setStudents(students.map(item => item.id === s.id ? s : item))}
          onDeleteStudent={(id) => setStudents(students.filter(s => s.id !== id))}
          onAddTemplate={(t) => setAssessmentTemplates([...assessmentTemplates, t])}
          onDeleteTemplate={(id) => setAssessmentTemplates(assessmentTemplates.filter(t => t.id !== id))}
        />
      )}

      {view === 'faculty' && (
        <FacultyPortal 
          user={user} 
          courses={courses.filter(c => c.facultyId === user.id)}
          assessments={assessments}
          questions={questions}
          students={students}
          marks={marks}
          submissions={submissions}
          assessmentTemplates={assessmentTemplates}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onAddAssessment={(a, q) => {
            setAssessments([...assessments, a]);
            setQuestions({ ...questions, [a.id]: q });
          }}
          onSaveMarks={handleSaveMarks}
          settings={settings}
        />
      )}

      {view === 'student' && (
        <StudentPortal 
          user={user} 
          courses={courses.filter(c => c.programId === user.programId && c.semester === user.semester)}
          assessments={assessments}
          marks={marks}
          submissions={submissions}
          questions={questions}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onAttemptExam={handleAttemptExam}
          onChangePassword={(newPass) => handleUpdateStudentPassword(user.id, newPass)}
          onChangeAvatar={(avatarUrl) => handleUpdateStudentAvatar(user.id, avatarUrl)}
        />
      )}
    </div>
  );
}
