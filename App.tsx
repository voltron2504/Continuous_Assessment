
import React, { useState, useEffect } from 'react';
import { collection, doc, getDocs, setDoc, deleteDoc } from 'firebase/firestore';
import { db } from './firebase'; // Make sure this path is correct
import { 
  INITIAL_SETTINGS, INITIAL_PROGRAMS, INITIAL_FACULTY, 
  INITIAL_COURSES, INITIAL_STUDENTS, INITIAL_ASSESSMENT_TEMPLATES
} from './constants';
import { Role, UniversitySettings, Faculty, Student, Course, Program, Assessment, Question, Submission, Mark, AssessmentTemplate } from './types';
import Gateway from './views/Gateway';
import AdminPortal from './views/AdminPortal';
import FacultyPortal from './views/FacultyPortal';
import StudentPortal from './views/StudentPortal';

// Custom hook for Firestore persistence
const useFirestoreCollection = (collectionName: string, initialData: any[]) => {
  const [data, setData] = useState<any[]>(initialData);
  const collectionRef = collection(db, collectionName);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const snapshot = await getDocs(collectionRef);
        if (snapshot.empty) {
          // If the collection is empty, populate it with initial data
          initialData.forEach(async (item) => {
            if (item.id) { // Ensure item has an id before trying to save
              await setDoc(doc(collectionRef, item.id), item);
            }
          });
          setData(initialData);
        } else {
          const fetchedData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
          setData(fetchedData);
        }
      } catch (error) {
        console.error(`Error fetching ${collectionName}:`, error);
      }
    };
    fetchData();
  }, [collectionName]);

  const addItem = async (item: any) => {
    try {
      await setDoc(doc(collectionRef, item.id), item);
      setData(prevData => [...prevData, item]);
    } catch (error) {
      console.error(`Error adding to ${collectionName}:`, error);
    }
  };

  const updateItem = async (item: any) => {
    try {
      if (!item.id) {
        console.error("Item must have an id to be updated");
        return;
      }
      await setDoc(doc(collectionRef, item.id), item, { merge: true });
      setData(prevData => prevData.map(d => d.id === item.id ? item : d));
    } catch (error) {
      console.error(`Error updating in ${collectionName}:`, error);
    }
  };

  const deleteItem = async (id: string) => {
    try {
      await deleteDoc(doc(collectionRef, id));
      setData(prevData => prevData.filter(d => d.id !== id));
    } catch (error) {
      console.error(`Error deleting from ${collectionName}:`, error);
    }
  };

  const addMultipleItems = async (items: any[]) => {
    try {
      for (const item of items) {
        await setDoc(doc(collectionRef, item.id), item);
      }
      setData(prevData => [...prevData, ...items]);
    } catch (error) {
      console.error(`Error adding multiple items to ${collectionName}:`, error);
    }
  };

  return { data, addItem, updateItem, deleteItem, addMultipleItems, setData };
};


export default function App() {
  const [view, setView] = useState<'gateway' | 'admin' | 'faculty' | 'student'>('gateway');
  const [user, setUser] = useState<any>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  
  // Global Data State with Firestore Persistence
  const { data: settings, updateItem: updateSettings } = useFirestoreCollection('settings', [INITIAL_SETTINGS]);
  const { data: programs, addItem: addProgram, updateItem: updateProgram, deleteItem: deleteProgram } = useFirestoreCollection('programs', INITIAL_PROGRAMS);
  const { data: faculty, addItem: addFaculty, updateItem: updateFaculty, deleteItem: deleteFaculty } = useFirestoreCollection('faculty', INITIAL_FACULTY);
  const { data: courses, addItem: addCourse, updateItem: updateCourse, deleteItem: deleteCourse } = useFirestoreCollection('courses', INITIAL_COURSES);
  const { data: students, addMultipleItems: addStudents, updateItem: updateStudent, deleteItem: deleteStudent, setData: setStudents } = useFirestoreCollection('students', INITIAL_STUDENTS);
  const { data: assessmentTemplates, addItem: addTemplate, deleteItem: deleteTemplate } = useFirestoreCollection('assessmentTemplates', INITIAL_ASSESSMENT_TEMPLATES);
  const { data: assessments, addItem: addAssessment, setData: setAssessments } = useFirestoreCollection('assessments', []);
  const { data: questions, updateItem: updateQuestions, setData: setQuestions } = useFirestoreCollection('questions', []);
  const { data: submissions, updateItem: updateSubmissions, setData: setSubmissions } = useFirestoreCollection('submissions', []);
  const { data: marks, updateItem: updateMarks, setData: setMarks } = useFirestoreCollection('marks', []);
  const [adminPassword, setAdminPassword] = useState('0000');


  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const handleUpdateSettings = (updatedSettings: UniversitySettings) => {
    // Ensure the settings object has an ID before updating
    updateSettings({ ...updatedSettings, id: 'university-settings' });
  };

  // Auth Logic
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
  };

  const handleUpdateStudentPassword = (studentId: string, newPassword: string) => {
    const studentToUpdate = students.find(s => s.id === studentId);
    if (studentToUpdate) {
      updateStudent({ ...studentToUpdate, password: newPassword });
    }
    if (user && user.id === studentId) {
      setUser({ ...user, password: newPassword });
    }
    alert("Password updated successfully.");
  };

  const handleUpdateStudentAvatar = (studentId: string, avatarUrl: string) => {
    const studentToUpdate = students.find(s => s.id === studentId);
    if (studentToUpdate) {
      updateStudent({ ...studentToUpdate, avatar: avatarUrl });
    }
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
    const submissionToUpdate = submissions.find(s => s.id === key);
    if(submissionToUpdate) {
      updateSubmissions({ ...submissionToUpdate, questionMarks: qMarks, status: 'graded' });
    }
    const markToUpdate = marks.find(m => m.id === key);
    if (markToUpdate) {
      updateMarks({ ...markToUpdate, score: total, status: 'present', remarks: 'Evaluation Finalized' });
    } else {
      updateMarks({ id: key, score: total, status: 'present', remarks: 'Evaluation Finalized' });
    }
  };

  const handleAttemptExam = (aId: string, sId: string, answers: Record<string, any>) => {
    const key = `${aId}_${sId}`;
    const existing = submissions.find(s => s.id === key);
    const newCount = existing ? (existing.editCount || 0) + 1 : 0;

    const submissionData = { 
      id: key,
      assessmentId: aId, 
      studentId: sId, 
      answers, 
      questionMarks: (existing ? existing.questionMarks : {}), 
      status: 'submitted', 
      editCount: newCount 
    };

    if (existing) {
      updateSubmissions(submissionData);
    } else {
      setSubmissions([...submissions, submissionData]);
    }
  };

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-slate-900' : 'bg-slate-50'}`}>
      {view === 'gateway' && <Gateway onLogin={handleLogin} settings={settings[0]} onToggleTheme={toggleTheme} isDarkMode={isDarkMode} />}
      
      {view === 'admin' && (
        <AdminPortal 
          user={user} 
          settings={settings[0]}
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
          onAddProgram={addProgram}
          onUpdateProgram={updateProgram}
          onDeleteProgram={deleteProgram}
          onAddFaculty={addFaculty}
          onUpdateFaculty={updateFaculty}
          onDeleteFaculty={deleteFaculty}
          onAddCourse={addCourse}
          onUpdateCourse={updateCourse}
          onDeleteCourse={deleteCourse}
          onAddStudents={addStudents}
          onUpdateStudent={updateStudent}
          onDeleteStudent={deleteStudent}
          onAddTemplate={addTemplate}
          onDeleteTemplate={deleteTemplate}
        />
      )}

      {view === 'faculty' && (
        <FacultyPortal 
          user={user} 
          courses={courses.filter(c => c.facultyId === user.id)}
          assessments={assessments}
          questions={questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {}) }
          students={students}
          marks={marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {})}
          submissions={submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {})}
          assessmentTemplates={assessmentTemplates}
          isDarkMode={isDarkMode}
          onToggleTheme={toggleTheme}
          onLogout={handleLogout}
          onAddAssessment={(a, q) => {
            addAssessment(a);
            updateQuestions({ id: a.id, questions: q });
          }}
          onSaveMarks={handleSaveMarks}
          settings={settings[0]}
        />
      )}

      {view === 'student' && (
        <StudentPortal 
          user={user} 
          courses={courses.filter(c => c.programId === user.programId && c.semester === user.semester)}
          assessments={assessments}
          marks={marks.reduce((acc, m) => ({ ...acc, [m.id]: m }), {})}
          submissions={submissions.reduce((acc, s) => ({ ...acc, [s.id]: s }), {})}
          questions={questions.reduce((acc, q) => ({ ...acc, [q.id]: q.questions }), {})}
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
