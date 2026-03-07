import React, { useState, useRef, useEffect } from 'react';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import { Course, Faculty, Program, Student, UniversitySettings, User, AssessmentTemplate, EvaluationComponent, Assessment, Submission, Question, Mark, APP_VERSION } from '../types';
import { initGoogleApi, loginToGoogle, createFolder, syncFile, getFileContent } from '../googleDriveService';
import { generateStudentEvaluationReport } from '../utils/excelGenerator';
import { useDeviceType } from '../hooks/useDeviceType';
import BottomNav from '../components/BottomNav';
import { DevAdminSettings } from '../dev_mode/DevUI';

// Import Decomposed Tabs
import OversightTab from '../components/admin/OversightTab';
import ProgramsTab from '../components/admin/ProgramsTab';
import FacultyTab from '../components/admin/FacultyTab';
import SettingsTab from '../components/admin/SettingsTab';

interface AdminPortalProps {
  user: User;
  settings: UniversitySettings;
  isSettingsLoading?: boolean;
  programs: Program[];
  faculty: Faculty[];
  courses: Course[];
  students: Student[];
  assessmentTemplates: AssessmentTemplate[];
  isDarkMode: boolean;
  onToggleTheme: () => void;
  onLogout: () => void;
  onUpdateSettings: (s: UniversitySettings) => void;
  onUpdateAdminPassword: (p: string) => void;
  onAddProgram: (p: Program) => void;
  onUpdateProgram: (p: Program) => void;
  onDeleteProgram: (id: string) => void;
  onAddFaculty: (f: Faculty) => void;
  onUpdateFaculty: (f: Faculty) => void;
  onDeleteFaculty: (id: string) => void;
  onAddCourse: (c: Course) => void;
  onUpdateCourse: (c: Course) => void;
  onDeleteCourse: (id: string) => void;
  onAddStudents: (s: Student[]) => void;
  onUpdateStudent: (s: Student) => void;
  onDeleteStudent: (id: string) => void;
  onAddTemplate: (t: AssessmentTemplate) => void;
  onDeleteTemplate: (id: string) => void;
  // Data for downloads section
  assessments?: Assessment[];
  submissions?: Record<string, Submission>;
  questions?: Record<string, Question[]>;
  marks?: Record<string, Mark>;
  onUnlockMark?: (markId: string) => void;
}

const AdminPortal: React.FC<AdminPortalProps> = ({
  user, settings, isSettingsLoading, programs, faculty, courses, students, assessmentTemplates, isDarkMode, onToggleTheme, onLogout, onUpdateSettings, onUpdateAdminPassword,
  onAddProgram, onUpdateProgram, onDeleteProgram, onAddFaculty, onUpdateFaculty, onDeleteFaculty,
  onAddCourse, onUpdateCourse, onDeleteCourse, onAddStudents, onUpdateStudent, onDeleteStudent,
  onAddTemplate, onDeleteTemplate,
  assessments = [], submissions = {}, questions = {}, marks = {}, onUnlockMark
}) => {
  const [activeTab, setActiveTab] = useState('Oversight');
  const [showModal, setShowModal] = useState<'program' | 'faculty' | 'course' | 'student' | 'template' | 'scheme' | 'promote' | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const deviceType = useDeviceType();
  const isMobile = deviceType === 'mobile';
  const isTablet = deviceType === 'tablet';

  // Promotion States
  const [promotionSemester, setPromotionSemester] = useState('');
  const [promotionExceptions, setPromotionExceptions] = useState<string[]>([]);

  // Filter States for Subject Assignment
  const [filterCode, setFilterCode] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [filterFaculty, setFilterFaculty] = useState('');

  // Oversight Semester & Session Switch
  const [viewFilter, setViewFilter] = useState({
    type: 'Even' as 'All' | 'Odd' | 'Even',
    session: settings.academicSession || '2025-26'
  });

  // Expanded Groups for Student List
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  // Expanded Faculty Groups for Data Downloads
  const [expandedFaculty, setExpandedFaculty] = useState<Set<string>>(new Set());
  // Selection state for Bulk Downloads
  const [bulkSelection, setBulkSelection] = useState({
    facultyId: '',
    courseId: '',
    compId: '',
    type: 'QP' as 'QP' | 'SUB'
  });
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [dataCenterTab, setDataCenterTab] = useState<'QP' | 'SUB' | 'MARKS'>('QP');

  const downloadContainerRef = useRef<HTMLDivElement>(null);

  const toggleGroup = (groupId: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupId)) newExpanded.delete(groupId);
    else newExpanded.add(groupId);
    setExpandedGroups(newExpanded);
  };

  // Auto-Update Global minAppVersion to match current build
  useEffect(() => {
    if (!isSettingsLoading && settings && (!settings.minAppVersion || settings.minAppVersion < APP_VERSION)) {
      console.log(`AdminPortal: Syncing global minAppVersion to ${APP_VERSION}`);
      onUpdateSettings({ ...settings, minAppVersion: APP_VERSION });
    }
  }, [settings?.minAppVersion, isSettingsLoading]);

  // Derived filtered data
  const filteredStudents = students.filter(s => {
    // Session Filter
    if (viewFilter.session !== 'All' && s.year !== viewFilter.session) return false;
    // Semester Type Filter
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(s.semester);
    if (isNaN(sem)) return true;
    const isOdd = sem % 2 !== 0;
    return viewFilter.type === 'Odd' ? isOdd : !isOdd;
  });

  const viewCourses = courses.filter(c => {
    // Session Filter (using year if available)
    if (viewFilter.session !== 'All' && c.year && c.year !== viewFilter.session) return false;
    // Semester Type Filter
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(c.semester);
    if (isNaN(sem)) return true;
    return viewFilter.type === 'Odd' ? sem % 2 !== 0 : sem % 2 === 0;
  });

  // Filtered Courses for Subject Assignment (uses viewCourses as base)
  const filteredCourses = viewCourses.filter(c => {
    const matchesCode = c.code.toLowerCase().includes(filterCode.toLowerCase()) ||
      c.title.toLowerCase().includes(filterCode.toLowerCase());
    const matchesSem = filterSemester === '' || c.semester === filterSemester;
    const matchesFac = filterFaculty === '' || c.facultyId === filterFaculty;
    return matchesCode && matchesSem && matchesFac;
  });

  const [localSettings, setLocalSettings] = useState<UniversitySettings>(settings);
  const [newAdminPin, setNewAdminPin] = useState('');

  const studentFileRef = useRef<HTMLInputElement>(null);
  const courseFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const [progForm, setProgForm] = useState({ name: '', semesters: '8', specs: '' });
  const [facForm, setFacForm] = useState({ name: '', email: '', dept: '' });
  const [courseForm, setCourseForm] = useState({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '', ciaMaxMarks: '40' });
  const [studentForm, setStudentForm] = useState({ name: '', prf: '', programId: '', spec: '', sem: '1', year: new Date().getFullYear().toString() });

  const resetForms = () => {
    setProgForm({ name: '', semesters: '8', specs: '' });
    setFacForm({ name: '', email: '', dept: '' });
    setCourseForm({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '', ciaMaxMarks: '40' });
    setStudentForm({ name: '', prf: '', programId: '', spec: '', sem: '1', year: new Date().getFullYear().toString() });
    setShowModal(null);
    setEditId(null);
    setSelectedCourse(null);
    setPromotionSemester('');
    setPromotionExceptions([]);
  };

  const getStudentsInSemester = (sem: string) => students.filter(s => s.semester === sem);

  const handlePromoteStudents = () => {
    if (!promotionSemester) return;
    const studentsToPromote = getStudentsInSemester(promotionSemester).filter(s => !promotionExceptions.includes(s.id));

    let promotedCount = 0;
    let passoutCount = 0;

    studentsToPromote.forEach(s => {
      const program = programs.find(p => p.id === s.programId);
      if (!program) return;

      const currentSem = parseInt(s.semester);
      if (isNaN(currentSem)) return; // Already passed out or invalid

      if (currentSem >= program.totalSemesters) {
        onUpdateStudent({ ...s, semester: 'Passout' });
        passoutCount++;
      } else {
        const nextSemester = (currentSem + 1).toString();
        onUpdateStudent({ ...s, semester: nextSemester });
        promotedCount++;
      }
    });

    alert(`Successfully promoted students!\nPromoted to Next Semester: ${promotedCount}\nGraduated (Passout): ${passoutCount}`);
    resetForms();
  };

  const togglePromotionException = (studentId: string) => {
    setPromotionExceptions(prev =>
      prev.includes(studentId)
        ? prev.filter(id => id !== studentId)
        : [...prev, studentId]
    );
  };

  const handleEditProgram = (p: Program) => {
    setProgForm({ name: p.name, semesters: p.totalSemesters.toString(), specs: p.specializations.join(', ') });
    setEditId(p.id);
    setShowModal('program');
  };

  const handleEditFaculty = (f: Faculty) => {
    setFacForm({ name: f.name, email: f.email, dept: f.dept });
    setEditId(f.id);
    setShowModal('faculty');
  };

  const handleEditCourse = (c: Course) => {
    setCourseForm({ title: c.title, code: c.code, programId: c.programId, spec: c.specialization, sem: c.semester, facId: c.facultyId, ciaMaxMarks: c.ciaMaxMarks ? c.ciaMaxMarks.toString() : '40' });
    setEditId(c.id);
    setShowModal('course');
  };

  const handleEditStudent = (s: Student) => {
    setStudentForm({ name: s.name, prf: s.prfId, programId: s.programId, spec: s.specialization, sem: s.semester, year: s.year });
    setEditId(s.id);
    setShowModal('student');
  };

  const handleSaveProgram = () => {
    if (!progForm.name) return;
    const data: Program = {
      id: editId || `p_${Date.now()}`,
      name: progForm.name,
      totalSemesters: parseInt(progForm.semesters),
      specializations: progForm.specs.split(',').map(s => s.trim()).filter(Boolean)
    };
    if (editId) onUpdateProgram(data);
    else onAddProgram(data);
    resetForms();
  };

  const handleSaveFaculty = () => {
    if (!facForm.name || !facForm.email) return;
    const data: Faculty = {
      id: editId || `f_${Date.now()}`,
      name: facForm.name,
      email: facForm.email,
      dept: facForm.dept
    };
    if (editId) onUpdateFaculty(data);
    else onAddFaculty(data);
    resetForms();
  };

  const handleSaveCourse = () => {
    if (!courseForm.title || !courseForm.programId) return;

    const existing = courses.find(c => c.id === editId);
    const ciaTotal = parseInt(courseForm.ciaMaxMarks) || 40;

    const defaultScheme = assessmentTemplates.map((t, idx) => ({
      id: `ec_${Date.now()}_${idx}`,
      name: t.name,
      maxMarks: t.defaultMaxScore
    }));

    // Validate: Sum of component max marks should equal CIA total (only for Course Mapping)
    // In Subject Assignment, we auto-fix the scheme
    if (activeTab === 'Course Mapping') {
      const scheme = existing?.evaluationScheme || defaultScheme;
      const schemeTotal = scheme.reduce((sum, comp) => sum + (comp.maxMarks || 0), 0);
      if (schemeTotal !== ciaTotal) {
        alert(`Warning: Sum of component marks (${schemeTotal}) does not equal CIA Total Marks (${ciaTotal}). This will be auto-corrected when assigning to faculty.`);
        // Don't block, just warn - they can adjust later
      }
    }

    // If it's Subject Assignment, we update faculty. If it's Course Mapping, we DO NOT assign faculty (facId = '').
    // BUT if editing an existing course from Course Mapping, we preserve its facultyId if it exists.
    let finalFacId = activeTab === 'Subject Assignment' ? (courseForm.facId || '') : '';
    if (editId && activeTab === 'Course Mapping') {
      finalFacId = existing?.facultyId || '';
    }

    // Auto-fix evaluation scheme if in Subject Assignment and totals don't match
    let finalScheme = existing?.evaluationScheme || defaultScheme;
    if (activeTab === 'Subject Assignment' && existing) {
      const schemeTotal = finalScheme.reduce((sum, comp) => sum + (comp.maxMarks || 0), 0);
      if (schemeTotal !== ciaTotal) {
        // Auto-correct to standardized 4-mark components (except Attendance: 8)
        finalScheme = assessmentTemplates.map((t, idx) => ({
          id: `ec_${Date.now()}_${idx}`,
          name: t.name,
          maxMarks: t.defaultMaxScore
        }));
        console.log('AdminPortal - Auto-corrected evaluation scheme from', schemeTotal, 'to', ciaTotal);
      }
    }

    const data: Course = {
      id: editId || `c_${Date.now()}`,
      code: courseForm.code,
      title: courseForm.title,
      semester: courseForm.sem,
      programId: courseForm.programId,
      specialization: courseForm.spec,
      facultyId: finalFacId,
      studentCount: existing ? existing.studentCount : 0,
      progress: existing ? existing.progress : 0,
      evaluationScheme: finalScheme,
      ciaMaxMarks: ciaTotal
    };

    console.log('AdminPortal - Saving Course:', data);
    console.log('AdminPortal - activeTab:', activeTab);
    console.log('AdminPortal - editId:', editId);
    console.log('AdminPortal - finalFacId:', finalFacId);

    if (editId) onUpdateCourse(data);
    else onAddCourse(data);
    resetForms();
  };

  // Helper function to get initials from name
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(word => word.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('');
  };

  const handleSaveStudent = () => {
    if (!studentForm.name || !studentForm.prf) return;

    // For edit, preserve existing avatar if it exists and is a real upload (not empty)
    const existingStudent = students.find(s => s.id === editId);
    const existingAvatar = existingStudent?.avatar || '';

    const data: Student = {
      id: editId || `s_${Date.now()}`,
      name: studentForm.name,
      prfId: studentForm.prf,
      password: studentForm.prf,
      avatar: editId ? existingAvatar : '', // Empty avatar for new students, preserve for edits
      programId: studentForm.programId,
      specialization: studentForm.spec,
      semester: studentForm.sem,
      year: studentForm.year
    };
    if (editId) onUpdateStudent(data);
    else onAddStudents([data]);
    resetForms();
  };

  const handleBulkStudentCSV = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n');
      const newStudents: Student[] = [];
      const errors: string[] = [];

      // Skip header: Name, PRF_ID, Program_Name, Specialization, Semester, Year
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const parts = line.split(',');
        const [name, prfId, programName, specialization, semester, year] = parts.map(p => p?.trim() || '');

        // Validate all required fields
        if (!name || !prfId || !programName || !specialization || !semester || !year) {
          errors.push(`Row ${i + 1}: Missing required fields (Name, PRF_ID, Program_Name, Specialization, Semester, Year are all required)`);
          continue;
        }

        // Check for duplicate student by PRF ID (skip if already exists)
        const existingStudent = students.find(s => s.prfId.toLowerCase() === prfId.toLowerCase());
        if (existingStudent) {
          errors.push(`Row ${i + 1}: Student with PRF ID "${prfId}" already exists. Skipping.`);
          continue;
        }

        // Also check within current batch for duplicates
        const duplicateInBatch = newStudents.find(s => s.prfId.toLowerCase() === prfId.toLowerCase());
        if (duplicateInBatch) {
          errors.push(`Row ${i + 1}: Duplicate PRF ID "${prfId}" found in import file. Skipping.`);
          continue;
        }

        // Match program name with existing programs (case-insensitive)
        const matchedProgram = programs.find(
          p => p.name.toLowerCase() === programName.toLowerCase()
        );

        if (!matchedProgram) {
          errors.push(`Row ${i + 1}: Program "${programName}" not found in system. Please add it first in Programs section.`);
          continue;
        }

        // Match specialization with program's specializations (case-insensitive)
        const matchedSpec = matchedProgram.specializations.find(
          s => s.toLowerCase() === specialization.toLowerCase()
        );

        if (!matchedSpec) {
          errors.push(`Row ${i + 1}: Specialization "${specialization}" not found in program "${matchedProgram.name}". Available: ${matchedProgram.specializations.join(', ')}`);
          continue;
        }

        // All validations passed, add student
        newStudents.push({
          id: `s_bulk_${Date.now()}_${i}`,
          name: name,
          prfId: prfId,
          password: prfId,
          avatar: '', // Empty avatar - will show initials
          programId: matchedProgram.id, // Use the matched program's ID
          specialization: matchedSpec, // Use the exact matched specialization
          semester: semester,
          year: year
        });
      }

      // Show results
      if (errors.length > 0) {
        const errorSummary = errors.slice(0, 10).join('\n');
        const moreErrors = errors.length > 10 ? `\n... and ${errors.length - 10} more errors` : '';
        alert(`Import completed with issues:\n\n${errorSummary}${moreErrors}\n\n${newStudents.length} students imported successfully.`);
      }

      if (newStudents.length > 0) {
        onAddStudents(newStudents);
        if (errors.length === 0) {
          alert(`Successfully imported ${newStudents.length} students!`);
        }
      } else if (errors.length === 0) {
        alert('No valid student data found in the file.');
      }
    };
    reader.readAsText(file);
    if (studentFileRef.current) studentFileRef.current.value = '';
  };

  // Bulk Course CSV Import Handler
  // CSV Format: Course_Title, Course_Code, Program_Name, Specialization, Semester, Assigned_Faculty (optional)
  const handleBulkCourseCSV = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      const lines = text.split('\n');
      const newCourses: Course[] = [];
      const errors: string[] = [];
      const facultyAssignmentNotes: string[] = [];

      // Skip header: Course_Title, Course_Code, Program_Name, Specialization, Semester, Assigned_Faculty
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;

        const parts = line.split(',');
        const [title, code, programName, specialization, semester, assignedFaculty] = parts.map(p => p?.trim() || '');

        // Validate all required fields
        if (!title || !code || !programName || !specialization || !semester) {
          errors.push(`Row ${i + 1}: Missing required fields (Course_Title, Course_Code, Program_Name, Specialization, Semester are all required)`);
          continue;
        }

        // Check for duplicate course by code (skip if already exists)
        const existingCourse = courses.find(c => c.code.toLowerCase() === code.toLowerCase());
        if (existingCourse) {
          errors.push(`Row ${i + 1}: Course with code "${code}" already exists. Skipping.`);
          continue;
        }

        // Also check within current batch for duplicates
        const duplicateInBatch = newCourses.find(c => c.code.toLowerCase() === code.toLowerCase());
        if (duplicateInBatch) {
          errors.push(`Row ${i + 1}: Duplicate course code "${code}" found in import file. Skipping.`);
          continue;
        }

        // Match program name with existing programs (case-insensitive)
        const matchedProgram = programs.find(
          p => p.name.toLowerCase() === programName.toLowerCase()
        );

        if (!matchedProgram) {
          errors.push(`Row ${i + 1}: Program "${programName}" not found. Please add it first in Programs section.`);
          continue;
        }

        // Match specialization with program's specializations (case-insensitive)
        const matchedSpec = matchedProgram.specializations.find(
          s => s.toLowerCase() === specialization.toLowerCase()
        );

        if (!matchedSpec) {
          errors.push(`Row ${i + 1}: Specialization "${specialization}" not found in program "${matchedProgram.name}". Available: ${matchedProgram.specializations.join(', ')}`);
          continue;
        }



        // Match faculty if provided (by name or email, case-insensitive)
        let matchedFacultyId = '';
        if (assignedFaculty) {
          const matchedFac = faculty.find(
            f => f.name.toLowerCase() === assignedFaculty.toLowerCase() ||
              f.email.toLowerCase() === assignedFaculty.toLowerCase()
          );
          if (matchedFac) {
            matchedFacultyId = matchedFac.id;
            facultyAssignmentNotes.push(`Row ${i + 1}: "${title}" assigned to ${matchedFac.name}`);
          } else {
            errors.push(`Row ${i + 1}: Faculty "${assignedFaculty}" not found. Course will be added without faculty assignment.`);
          }
        }

        // Get default evaluation scheme from templates
        const defaultScheme = assessmentTemplates.map((t, idx) => ({
          id: `ec_${Date.now()}_${idx}`,
          name: t.name,
          maxMarks: t.defaultMaxScore,
          weightage: t.defaultWeightage
        }));

        // All validations passed, add course
        newCourses.push({
          id: `c_bulk_${Date.now()}_${i}`,
          title: title,
          code: code,
          programId: matchedProgram.id,
          specialization: matchedSpec,
          semester: semester,
          facultyId: matchedFacultyId, // Assign faculty if matched, empty otherwise
          studentCount: 0,
          progress: 0,
          evaluationScheme: defaultScheme
        });
      }

      // Show results
      let resultMessage = '';
      if (errors.length > 0) {
        const errorSummary = errors.slice(0, 10).join('\n');
        const moreErrors = errors.length > 10 ? `\n... and ${errors.length - 10} more errors` : '';
        resultMessage += `Issues:\n${errorSummary}${moreErrors}\n\n`;
      }
      if (facultyAssignmentNotes.length > 0) {
        const assignSummary = facultyAssignmentNotes.slice(0, 5).join('\n');
        const moreAssignments = facultyAssignmentNotes.length > 5 ? `\n... and ${facultyAssignmentNotes.length - 5} more assignments` : '';
        resultMessage += `Faculty Assignments:\n${assignSummary}${moreAssignments}\n\n`;
      }

      if (newCourses.length > 0) {
        newCourses.forEach(course => onAddCourse(course));
        resultMessage += `Successfully imported ${newCourses.length} courses!`;
        alert(resultMessage || `Successfully imported ${newCourses.length} courses!`);
      } else if (errors.length === 0) {
        alert('No valid course data found in the file.');
      } else {
        alert(resultMessage);
      }
    };
    reader.readAsText(file);
    if (courseFileRef.current) courseFileRef.current.value = '';
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLocalSettings({ ...localSettings, logoUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleHeaderImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLocalSettings({ ...localSettings, headerImageUrl: reader.result as string });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveAllSettings = () => {
    onUpdateSettings(localSettings);
    if (newAdminPin) {
      if (newAdminPin.length < 4) {
        alert("PIN must be at least 4 characters.");
        return;
      }
      onUpdateAdminPassword(newAdminPin);
      setNewAdminPin('');
    } else {
      alert("Settings saved successfully.");
    }
  };

  const handleAddNewButtonClick = () => {
    if (activeTab === 'Programs') setShowModal('program');
    else if (activeTab === 'Faculty Roster') setShowModal('faculty');
    else if (activeTab === 'Course Mapping') setShowModal('course');
    else if (activeTab === 'Subject Assignment') setShowModal('course');
    else if (activeTab === 'Students') setShowModal('student');
  };

  const menuItems = [
    { label: 'Oversight', icon: 'grid_view' },
    { label: 'Programs', icon: 'hub' },
    { label: 'Faculty Roster', icon: 'supervisor_account' },
    { label: 'Course Mapping', icon: 'auto_stories' },
    { label: 'Subject Assignment', icon: 'assignment_turned_in' },
    { label: 'Students', icon: 'groups' },
    { label: 'Data Downloads', icon: 'download' },
    { label: 'Settings', icon: 'settings' }
  ];

  /* REMOVED OLD FILTERED COURSES LOGIC, MOVED UP */

  return (
    <div className={`min-h-screen flex font-plus transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark text-white' : 'bg-slate-50 text-slate-900'} selection:bg-glass-teal/30`}>

      {/* Mobile Sidebar Overlay */}
      <div
        className={`fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      {/* Sidebar Navigation */}
      <aside className={`fixed lg:sticky top-0 left-0 z-[70] w-80 flex flex-col h-screen overflow-hidden border-r transition-all duration-300 transform ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${isDarkMode ? 'bg-slate-950/95 border-white/10 backdrop-blur-3xl' : 'bg-white border-slate-200 shadow-xl'}`}>
        <div className="p-10 flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-gradient-to-br from-glass-teal to-glass-violet flex items-center justify-center text-slate-950 shadow-xl shadow-glass-teal/20 ring-1 ring-white/20">
            <span className="material-symbols-outlined text-3xl font-bold">blur_on</span>
          </div>
          <div>
            <h1 className={`text-lg font-extrabold tracking-tight leading-none ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Continuous</h1>
            <p className="text-[10px] uppercase tracking-[0.3em] text-glass-teal font-bold mt-1">Assessment</p>
          </div>
        </div>

        <div className="flex-1 px-4 space-y-1 overflow-y-auto">
          {menuItems.map(item => (
            <div
              key={item.label}
              onClick={() => { setActiveTab(item.label); setIsMobileMenuOpen(false); }}
              className={`admin-nav-item flex items-center gap-4 px-6 py-4 rounded-xl cursor-pointer transition-all duration-300 mb-1 font-bold text-sm ${activeTab === item.label
                ? 'bg-glass-teal text-slate-950 shadow-lg shadow-glass-teal/20'
                : (isDarkMode ? 'text-slate-400 hover:bg-white/5 hover:text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900')
                }`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <div className={`p-6 border-t space-y-4 transition-colors ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}>
          <div className={`p-4 rounded-2xl border transition-colors ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-glass-violet/20 flex items-center justify-center text-glass-violet font-black text-lg">
                {user.name?.charAt(0) || 'A'}
              </div>
              <div className="min-w-0">
                <p className={`text-xs font-bold truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{user.name}</p>
                <p className="text-[9px] text-glass-violet font-bold uppercase tracking-widest">Master Admin</p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={onToggleTheme} className={`flex items-center justify-center py-3 rounded-xl border transition-all ${isDarkMode ? 'bg-white/5 text-white/70 hover:bg-white/10 border-white/5' : 'bg-white text-slate-500 hover:bg-slate-50 border-slate-200'}`}>
              <span className="material-symbols-outlined text-sm">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
            </button>
            <button onClick={onLogout} className="flex items-center justify-center py-3 rounded-xl bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-all border border-red-500/20" title="Logout">
              <span className="material-symbols-outlined text-sm">logout</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto relative pb-24 lg:pb-0">
        <header className={`h-16 lg:h-24 flex items-center justify-between px-4 lg:px-12 sticky top-0 z-40 backdrop-blur-3xl border-b transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark/60 border-white/5' : 'bg-white/60 border-slate-200 shadow-sm'}`}>
          <div className="flex items-center gap-3 lg:gap-4 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-xl">menu</span>
            </button>
            {(isMobile || isTablet) && activeTab !== 'Oversight' && (
              <button
                onClick={() => setActiveTab('Oversight')}
                className={`p-1 mr-1 rounded-lg transition-colors ${isDarkMode ? 'text-slate-400 hover:text-white' : 'text-slate-500 hover:text-slate-900'}`}
              >
                <span className="material-symbols-outlined text-xl">arrow_back</span>
              </button>
            )}
            <div className="flex flex-col min-w-0">
              <h2 className={`text-base lg:text-2xl font-bold tracking-tight truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeTab}</h2>
              <div className="hidden lg:flex items-center gap-2 mt-1">
                <span className="size-2 rounded-full bg-glass-teal animate-pulse"></span>
                <p className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>{settings.name}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 lg:gap-4 shrink-0">
            {/* Session-aware Semester Switch — hidden on mobile, shown on desktop */}
            <select
              className={`hidden lg:block px-4 py-2 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
              value={`${viewFilter.type}|${viewFilter.session}`}
              onChange={(e) => {
                const [type, session] = e.target.value.split('|');
                setViewFilter({ type: type as any, session });
              }}
            >
              {(() => {
                const currentYear = new Date().getFullYear();
                const currentMonth = new Date().getMonth(); // 0-indexed
                // If we are in July or later, the "active" session starts (e.g., 2026-27)
                const startYear = 2025;
                const endYear = currentMonth >= 6 ? currentYear + 1 : currentYear;

                const sessions = [];
                for (let y = startYear; y <= endYear; y++) {
                  sessions.push(`${y}-${(y + 1).toString().slice(-2)}`);
                }

                // Merge with existing student years and ensure YYYY-YY format, starting from 2025-26
                const allSessions = [...new Set([...sessions, ...students.map(s => {
                  if (s.year && /^\d{4}$/.test(s.year)) {
                    return `${s.year}-${(parseInt(s.year) + 1).toString().slice(-2)}`;
                  }
                  return s.year;
                })])]
                  .filter(s => s && /^\d{4}-\d{2}$/.test(s) && s >= '2025-26')
                  .sort();

                return allSessions.map(sess => (
                  <React.Fragment key={sess}>
                    <option value={`Odd|${sess}`} className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>Odd Semester, Session Year {sess}</option>
                    <option value={`Even|${sess}`} className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>Even Semester, Session Year {sess}</option>
                  </React.Fragment>
                ));
              })()}
              <option value="All|All" className={isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900'}>Full History</option>
            </select>
            {/* Mobile semester filter — compact icon button */}
            <select
              className={`lg:hidden px-2 py-1.5 rounded-lg text-[10px] font-bold outline-none border max-w-[120px] ${isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
              value={`${viewFilter.type}|${viewFilter.session}`}
              onChange={(e) => {
                const [type, session] = e.target.value.split('|');
                setViewFilter({ type: type as any, session });
              }}
            >
              {(() => {
                const currentYear = new Date().getFullYear();
                const currentMonth = new Date().getMonth();
                const startYear = 2025;
                const endYear = currentMonth >= 6 ? currentYear + 1 : currentYear;
                const sessions = [];
                for (let y = startYear; y <= endYear; y++) {
                  sessions.push(`${y}-${(y + 1).toString().slice(-2)}`);
                }
                const allSessions = [...new Set([...sessions, ...students.map(s => {
                  if (s.year && /^\d{4}$/.test(s.year)) return `${s.year}-${(parseInt(s.year) + 1).toString().slice(-2)}`;
                  return s.year;
                })])].filter(s => s && /^\d{4}-\d{2}$/.test(s) && s >= '2025-26').sort();
                return allSessions.map(sess => (
                  <React.Fragment key={sess}>
                    <option value={`Odd|${sess}`}>Odd {sess}</option>
                    <option value={`Even|${sess}`}>Even {sess}</option>
                  </React.Fragment>
                ));
              })()}
              <option value="All|All">All</option>
            </select>
            <div className={`hidden lg:block h-8 w-px ${isDarkMode ? 'bg-white/10' : 'bg-slate-200'}`}></div>
            <img src={settings.logoUrl} className={`size-8 lg:size-10 object-contain rounded-lg p-0.5 lg:p-1 ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`} />
          </div>
        </header>

        <div className="p-4 lg:p-12 space-y-8 lg:space-y-12 max-w-[1700px] mx-auto w-full">
          {activeTab === 'Oversight' && (
            <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-4 gap-3 lg:gap-8">
              {[
                { label: 'Students', value: students.length, icon: 'school', color: 'glass-teal', glow: 'shadow-glass-teal/30' },
                { label: 'Faculty', value: faculty.length, icon: 'work_history', color: 'glass-violet', glow: 'shadow-glass-violet/30' },
                { label: 'Courses', value: viewCourses.length, icon: 'hub', color: 'glass-rose', glow: 'shadow-glass-rose/30' },
                { label: 'Programs', value: programs.length, icon: 'verified', color: 'primary', glow: 'shadow-primary/30' }
              ].map(stat => (
                <div key={stat.label} className={`p-4 lg:p-8 rounded-2xl lg:rounded-glass-xl group transition-all duration-400 border relative overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-white/10 hover:border-white/20' : 'bg-white border-slate-200 shadow-sm hover:shadow-xl'} hover:-translate-y-1 lg:hover:-translate-y-2`}>
                  <div className={`absolute top-0 right-0 w-20 lg:w-32 h-20 lg:h-32 bg-${stat.color}/5 rounded-full -mr-10 lg:-mr-16 -mt-10 lg:-mt-16 blur-2xl lg:blur-3xl group-hover:bg-${stat.color}/10 transition-all`}></div>
                  <div className={`flex items-center justify-center rounded-xl lg:rounded-2xl bg-${stat.color}/10 size-10 lg:size-16 text-${stat.color} border border-${stat.color}/20 mb-3 lg:mb-10 group-hover:scale-110 transition-transform ${stat.glow}`}>
                    <span className="material-symbols-outlined text-xl lg:text-4xl">{stat.icon}</span>
                  </div>
                  <div className="relative z-10">
                    <p className={`text-[9px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.25em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{stat.label}</p>
                    <h3 className={`text-2xl lg:text-5xl font-black mt-1 lg:mt-3 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                      {stat.value}
                    </h3>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'Settings' && (
            <div className={`p-4 lg:p-10 rounded-2xl lg:rounded-glass-xl space-y-8 lg:space-y-12 border ${isDarkMode ? 'bg-white/[0.08] border-white/[0.12]' : 'bg-white border-slate-200 shadow-md'}`}>
              <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                  <h3 className={`text-2xl font-bold mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Global Configuration</h3>
                  <p className={`${isDarkMode ? 'text-slate-400' : 'text-slate-500'} text-sm`}>Manage your institutional branding and administrative security.</p>
                </div>
                <button onClick={handleSaveAllSettings} className="bg-glass-teal text-slate-950 font-bold px-8 py-3 rounded-xl uppercase tracking-[0.2em] text-xs shadow-xl shadow-glass-teal/20 hover:scale-105 transition-all w-full md:w-auto">
                  Save Changes
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>University Logo</label>
                  <div className="flex gap-4 items-center p-6 rounded-2xl border bg-slate-500/5 border-white/5">
                    <img
                      src={localSettings.logoUrl}
                      className={`rounded-xl p-2 border object-contain bg-transparent ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`}
                      style={{ width: `${(localSettings.logoScale || 1) * 80}px`, height: `${(localSettings.logoScale || 1) * 80}px` }}
                    />
                    <div className="flex-1 space-y-4">
                      <input type="file" accept="image/*" onChange={handleLogoUpload} className={`w-full text-xs font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`} />
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Logo Scale</span>
                          <span className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-slate-700'}`}>{((localSettings.logoScale || 1) * 100).toFixed(0)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.5"
                          max="2"
                          step="0.1"
                          value={localSettings.logoScale || 1}
                          onChange={(e) => setLocalSettings({ ...localSettings, logoScale: parseFloat(e.target.value) })}
                          className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-glass-teal"
                        />
                      </div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Recommended: Transparent PNG/SVG</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>University Header Image</label>
                  <div className="flex gap-4 items-center p-6 rounded-2xl border bg-slate-500/5 border-white/5">
                    {localSettings.headerImageUrl ? (
                      <img
                        src={localSettings.headerImageUrl}
                        className={`rounded-xl p-2 border object-contain bg-white ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`}
                        style={{ width: `${(localSettings.headerImageScale || 1) * 200}px`, height: 'auto', maxHeight: '100px' }}
                      />
                    ) : (
                      <div className={`size-20 rounded-xl border-2 border-dashed flex items-center justify-center ${isDarkMode ? 'border-slate-700 text-slate-700' : 'border-slate-300 text-slate-300'}`}>
                        <span className="material-symbols-outlined">image</span>
                      </div>
                    )}
                    <div className="flex-1 space-y-4">
                      <input type="file" accept="image/*" onChange={handleHeaderImageUpload} className={`w-full text-xs font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`} />
                      <div className="space-y-2">
                        <div className="flex justify-between items-center">
                          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Image Scale</span>
                          <span className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-slate-700'}`}>{((localSettings.headerImageScale || 1) * 100).toFixed(0)}%</span>
                        </div>
                        <input
                          type="range"
                          min="0.5"
                          max="2"
                          step="0.1"
                          value={localSettings.headerImageScale || 1}
                          onChange={(e) => setLocalSettings({ ...localSettings, headerImageScale: parseFloat(e.target.value) })}
                          className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-glass-teal"
                        />
                      </div>
                      <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">Used in Document Headers (Wide Format)</p>
                    </div>
                  </div>
                </div>
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Admin Security PIN</label>
                  <div className="p-6 rounded-2xl border bg-glass-rose/5 border-glass-rose/10">
                    <input
                      type="password"
                      placeholder="Set New Administrative PIN"
                      className={`w-full border-b bg-transparent py-2 outline-none font-bold placeholder:text-slate-500 ${isDarkMode ? 'border-white/10 text-white' : 'border-slate-200 text-slate-900'}`}
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>University Name</label>
                  <input className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} value={localSettings.name} onChange={(e) => setLocalSettings({ ...localSettings, name: e.target.value })} />
                </div>
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>School / Department Name</label>
                  <input className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} placeholder="e.g. School of Engineering & Technology" value={localSettings.school || ''} onChange={(e) => setLocalSettings({ ...localSettings, school: e.target.value })} />
                </div>
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Current Academic Session</label>
                  <input className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} placeholder="e.g. 2025-26" value={localSettings.academicSession || ''} onChange={(e) => setLocalSettings({ ...localSettings, academicSession: e.target.value })} />
                </div>
                <div className="space-y-4">
                  <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Support Contact</label>
                  <input className={`w-full border rounded-xl px-4 py-3 ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} value={localSettings.supportEmail || ''} onChange={(e) => setLocalSettings({ ...localSettings, supportEmail: e.target.value })} />
                </div>

                <DevAdminSettings
                  isDarkMode={isDarkMode}
                  devModeEnabled={!!localSettings.devModeEnabled}
                  onToggle={(val) => setLocalSettings({ ...localSettings, devModeEnabled: val })}
                />

                {/* Google Drive Hybrid Storage Setup */}
                <div className={`mt-12 p-8 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40'}`}>
                  <div className="flex items-center gap-4 mb-8">
                    <div className="size-12 rounded-2xl bg-blue-500/20 flex items-center justify-center">
                      <span className="material-symbols-outlined text-blue-500">cloud_done</span>
                    </div>
                    <div>
                      <h3 className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Google Drive Hybrid Storage</h3>
                      <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Offload Bulk Data to Free Drive Storage (15GB+)</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-6">
                    <div className="p-6 rounded-2xl bg-amber-500/10 border border-amber-500/20">
                      <h4 className="text-sm font-bold text-amber-600 mb-2">🚀 Billing-Free Sync Configuration</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                        Follow the instruction guide to deploy a <strong>Google Apps Script</strong>.
                        Once deployed as a Web App (Access: Anyone), paste the URL below.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Apps Script Web App URL</label>
                      <div className="flex gap-4">
                        <input
                          className={`flex-1 border rounded-xl px-4 py-3 text-xs ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                          placeholder="https://script.google.com/macros/s/..."
                          value={localSettings.googleAppsScriptUrl || ''}
                          onChange={(e) => setLocalSettings({ ...localSettings, googleAppsScriptUrl: e.target.value })}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (localSettings.googleAppsScriptUrl && localSettings.googleAppsScriptUrl.startsWith('https://script.google.com')) {
                              onUpdateSettings(localSettings);
                              alert("Success! Google Apps Script URL Saved. Document sync is now active.");
                            } else {
                              alert("Please enter a valid Google Apps Script URL.");
                            }
                          }}
                          className="px-6 py-3 rounded-xl bg-blue-500 text-white text-[10px] font-black uppercase tracking-widest hover:scale-105 transition-all shadow-lg shadow-blue-500/20 whitespace-nowrap"
                        >
                          Enable Sync
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'Data Downloads' && (
            <div className="space-y-6 lg:space-y-8 pb-20">
              {/* Header */}
              <div className="flex flex-col gap-4 lg:gap-8 py-2 lg:py-4">
                <div className="flex items-center gap-4 lg:gap-6">
                  <div className="size-10 lg:size-14 rounded-xl lg:rounded-2xl bg-gradient-to-tr from-glass-violet to-glass-teal flex items-center justify-center shadow-lg shadow-glass-violet/20 shrink-0">
                    <span className="material-symbols-outlined text-lg lg:text-2xl text-white">analytics</span>
                  </div>
                  <div className="min-w-0">
                    <h2 className={`text-xl lg:text-4xl font-black tracking-tight mb-0.5 lg:mb-1 truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Data Center</h2>
                    <p className={`text-[9px] lg:text-[10px] font-black tracking-[0.2em] uppercase opacity-50 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>Control • Download • Export</p>
                  </div>
                </div>

                <div className={`p-4 lg:p-6 rounded-2xl lg:rounded-3xl border flex flex-col sm:flex-row items-start sm:items-center gap-4 lg:gap-6 transition-all ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40 hover:shadow-2xl'}`}>
                  <div className="flex flex-col min-w-0">
                    <p className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>System Operations</p>
                    <h4 className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Bulk Data Downloader</h4>
                  </div>
                  <button
                    onClick={() => setShowBulkModal(true)}
                    className="w-full sm:w-auto px-6 lg:px-8 py-3 lg:py-3.5 rounded-xl lg:rounded-2xl bg-slate-900 text-white dark:bg-glass-teal dark:text-slate-950 text-[10px] font-black uppercase tracking-[0.15em] lg:tracking-[0.2em] shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 lg:gap-3 group"
                  >
                    <span className="material-symbols-outlined text-base lg:text-lg transition-transform group-hover:rotate-12">folder_zip</span>
                    Batch Export
                  </button>
                </div>
              </div>

              {/* Tab Navigation */}
              <div className={`p-1.5 lg:p-2 rounded-2xl lg:rounded-[2rem] border flex items-center gap-1 lg:gap-2 overflow-x-auto ${isDarkMode ? 'bg-slate-950/40 border-white/5' : 'bg-slate-100/50 border-slate-200'}`}>
                {[
                  { id: 'QP', label: 'Papers', fullLabel: 'Question Papers', icon: 'quiz' },
                  { id: 'SUB', label: 'Submissions', fullLabel: "Student's Submission", icon: 'assignment_turned_in' },
                  { id: 'MARKS', label: 'Reports', fullLabel: 'Component Wise Reports', icon: 'insights' }
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setDataCenterTab(tab.id as any)}
                    className={`flex-1 flex items-center justify-center gap-2 lg:gap-3 py-3 lg:py-5 rounded-xl lg:rounded-[1.5rem] text-[9px] lg:text-[10px] font-black uppercase tracking-widest transition-all relative whitespace-nowrap min-w-0 ${dataCenterTab === tab.id
                      ? (isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900 shadow-lg')
                      : 'text-slate-500 hover:scale-[1.02]'
                      }`}
                  >
                    <span className={`material-symbols-outlined text-base lg:text-lg ${dataCenterTab === tab.id ? (tab.id === 'QP' ? 'text-glass-rose' : tab.id === 'SUB' ? 'text-glass-violet' : 'text-glass-teal') : ''}`}>{tab.icon}</span>
                    <span className="hidden lg:inline">{tab.fullLabel}</span>
                    <span className="lg:hidden">{tab.label}</span>
                    {dataCenterTab === tab.id && (
                      <div className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-8 lg:w-12 h-1 rounded-full ${tab.id === 'QP' ? 'bg-glass-rose' : tab.id === 'SUB' ? 'bg-glass-violet' : 'bg-glass-teal'}`}></div>
                    )}
                  </button>
                ))}
              </div>

              {/* Sub-header with Search/Filter */}
              <div className="flex items-center justify-between px-2 lg:px-4">
                <div className="min-w-0">
                  <h3 className={`text-base lg:text-xl font-black tracking-tight truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                    {dataCenterTab === 'QP' ? 'Question Papers' : dataCenterTab === 'SUB' ? "Submissions" : 'Reports'}
                  </h3>
                  <p className="text-[9px] lg:text-[10px] font-bold text-slate-500 uppercase tracking-widest opacity-60">Repository</p>
                </div>
                <div className="flex items-center gap-2">
                  <button className={`size-9 lg:size-10 rounded-xl flex items-center justify-center border transition-all ${isDarkMode ? 'bg-white/5 border-white/10 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-500'}`}>
                    <span className="material-symbols-outlined text-base lg:text-lg">filter_list</span>
                  </button>
                  <button className={`size-9 lg:size-10 rounded-xl flex items-center justify-center border transition-all ${isDarkMode ? 'bg-white/5 border-white/10 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-500'}`}>
                    <span className="material-symbols-outlined text-base lg:text-lg">search</span>
                  </button>
                </div>
              </div>

              {/* View Content */}
              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 lg:gap-8">
                {dataCenterTab === 'QP' && (
                  (() => {
                    const byFaculty: Record<string, Course[]> = {};
                    viewCourses.forEach(c => {
                      const fac = faculty.find(f => f.id === c.facultyId)?.name || 'Unassigned';
                      if (!byFaculty[fac]) byFaculty[fac] = [];
                      byFaculty[fac].push(c);
                    });

                    return Object.entries(byFaculty).map(([facName, facCourses]) => (
                      <div key={facName} className={`rounded-[2.5rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40'}`}>
                        <div className={`p-8 border-b flex items-center justify-between ${isDarkMode ? 'bg-rose-950/20 border-white/5' : 'bg-rose-50 border-rose-100'}`}>
                          <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-glass-rose/20 flex items-center justify-center">
                              <span className="material-symbols-outlined text-glass-rose text-lg">person</span>
                            </div>
                            <h3 className="text-xs font-black uppercase tracking-widest">{facName}</h3>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-glass-teal/10 text-glass-teal text-[8px] font-black uppercase tracking-widest">Active</span>
                        </div>
                        <div className="p-8 space-y-6 max-h-[400px] overflow-y-auto custom-scrollbar">
                          {facCourses.map(course => {
                            const scheme = course.evaluationScheme || assessmentTemplates.map(t => ({ id: t.id, name: t.name }));
                            return (
                              <div key={course.id} className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-4 truncate">{course.code} • {course.title}</p>
                                <div className="grid grid-cols-2 gap-3">
                                  {scheme.map(comp => {
                                    const ass = assessments.find(a => a.courseId === course.id && a.type === comp.name);
                                    const hasQ = ass && (questions[ass.id] || []).length > 0;
                                    return (
                                      <div key={comp.name} className="flex flex-col gap-2">
                                        <button
                                          disabled={!hasQ}
                                          onClick={() => {
                                            const ass = assessments.find(a => a.courseId === course.id && a.type === comp.name);
                                            if (!ass) return;
                                            const qList = questions[ass.id] || [];
                                            const element = document.createElement('div');
                                            element.innerHTML = `
                                              <div style="font-family: 'Times New Roman', serif; padding: 40px; color: black; background: white;">
<div style="text-align: center; border-bottom: 2px solid black; padding-bottom: 20px; margin-bottom: 30px;">
                                                  ${settings.headerImageUrl ? `<img src="${settings.headerImageUrl}" style="max-height: 80px; margin-bottom: 10px;" />` : ''}
                                                  <h1 style="font-size: 24pt; margin: 0;">${settings.name}</h1>
                                                  <h2 style="font-size: 16pt; margin: 5px 0;">${settings.school}</h2>
                                                  <h3 style="font-size: 14pt; margin: 10px 0; display: inline-block; padding: 5px 20px;">${comp.name.toUpperCase()}</h3>
                                                  <div style="font-size: 12pt; font-weight: bold;">QUESTION PAPER</div>
                                                </div>
                                                <div style="margin-bottom: 30px; display: grid; grid-template-cols: 1fr 1fr; gap: 10px;">
                                                  <div><strong>Course:</strong> ${course.title} (${course.code})</div>
                                                  <div><strong>Semester:</strong> ${course.semester}</div>
                                                  <div><strong>Scheme:</strong> ${comp.name}</div>
                                                  <div><strong>Time:</strong> 2 Hours</div>
                                                </div>
                                                <div style="border-top: 1px solid black; padding-top: 20px;">
                                                  ${qList.map((q, i) => `
                                                    <div style="margin-bottom: 25px; page-break-inside: avoid;">
                                                      <div style="display: flex; justify-content: space-between;">
                                                        <div style="flex: 1;"><strong>Q${i + 1}.</strong> ${q.text}</div>
                                                        <div style="margin-left: 20px;"><strong>[${q.marks}]</strong></div>
                                                      </div>
                                                    </div>
                                                  `).join('')}
                                                </div>
                                              </div>
                                            `;
                                            html2pdf().from(element).set({
                                              margin: 0.5,
                                              filename: `${course.code}_${course.title}_${comp.name}_QP.pdf`.replace(/[^a-z0-9.]/gi, '_'),
                                              image: { type: 'jpeg', quality: 0.98 },
                                              html2canvas: { scale: 2 },
                                              jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
                                            }).save();
                                          }}
                                          className={`py-3 rounded-xl text-[9px] font-black uppercase transition-all ${hasQ ? 'bg-glass-rose/10 text-glass-rose border border-glass-rose/20 hover:scale-105' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                                        >
                                          {comp.name}
                                        </button>
                                        <p className="text-[7px] font-black uppercase text-center opacity-40">{hasQ ? 'Ready' : 'Pending'}</p>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()
                )}

                {dataCenterTab === 'SUB' && (
                  (() => {
                    const byFaculty: Record<string, Course[]> = {};
                    viewCourses.forEach(c => {
                      const fac = faculty.find(f => f.id === c.facultyId)?.name || 'Unassigned';
                      if (!byFaculty[fac]) byFaculty[fac] = [];
                      byFaculty[fac].push(c);
                    });

                    return Object.entries(byFaculty).map(([facName, facCourses]) => (
                      <div key={facName} className={`rounded-[2.5rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40'}`}>
                        <div className={`p-8 border-b flex items-center justify-between ${isDarkMode ? 'bg-violet-950/20 border-white/5' : 'bg-violet-50 border-violet-100'}`}>
                          <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-glass-violet/20 flex items-center justify-center">
                              <span className="material-symbols-outlined text-glass-violet text-lg">person</span>
                            </div>
                            <h3 className="text-xs font-black uppercase tracking-widest">{facName}</h3>
                          </div>
                          <span className="material-symbols-outlined text-slate-500 text-sm">lock_open</span>
                        </div>
                        <div className="p-8 space-y-6 max-h-[400px] overflow-y-auto custom-scrollbar">
                          {facCourses.map(course => {
                            const stCount = students.filter(s => s.programId === course.programId && s.semester === course.semester).length;
                            return (
                              <div key={course.id} className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                                <div className="flex justify-between items-center mb-4">
                                  <p className="text-[10px] font-black uppercase tracking-widest opacity-40 truncate">{course.code}</p>
                                  <span className="text-[8px] font-black opacity-30 tracking-widest">{stCount} STU.</span>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                  {assessments.filter(a => a.courseId === course.id).map(a => {
                                    const subsCount = Object.values(submissions).filter((s: any) => s.assessmentId === a.id).length;
                                    return (
                                      <div key={a.id} className="relative">
                                        <button
                                          disabled={subsCount === 0}
                                          onClick={async () => {
                                            const subList = (Object.values(submissions) as Submission[]).filter(s => s.assessmentId === a.id);
                                            if (subList.length === 0) return;

                                            // Show a simple loading indicator (optional, but good for UX)
                                            const btn = document.activeElement as HTMLButtonElement;
                                            const originalText = btn.innerHTML;
                                            btn.innerHTML = '<span class="animate-spin material-symbols-outlined text-xs">sync</span>';
                                            btn.disabled = true;

                                            try {
                                              const zip = new JSZip();
                                              const folderName = `${course.code}_${a.type}_Submissions`.replace(/[^a-z0-9]/gi, '_');
                                              const zipFolder = zip.folder(folderName);

                                              for (const sub of subList) {
                                                const student = students.find(s => s.id === sub.studentId);
                                                if (!student) continue;

                                                const element = document.createElement('div');
                                                element.innerHTML = `
<div style="font-family: 'Times New Roman', serif; padding: 40px; color: black; background: white;">
                                                    <div style="text-align: center; border-bottom: 2px solid black; padding-bottom: 20px; margin-bottom: 30px;">
                                                      ${settings.headerImageUrl ? `<img src="${settings.headerImageUrl}" style="max-height: 80px; margin-bottom: 10px;" />` : ''}
                                                      <h1 style="font-size: 20pt; margin: 0;">${settings.name}</h1>
                                                      <h2 style="font-size: 14pt; margin: 5px 0;">${settings.school}</h2>
                                                      <h3 style="font-size: 14pt; margin: 10px 0; display: inline-block; padding: 5px 20px;">${a.type.toUpperCase()}</h3>
                                                      <div style="font-size: 12pt; text-transform: uppercase; font-weight: bold;">Student Submission Report</div>
                                                    </div>
                                                    
                                                    <div style="margin-bottom: 30px; display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-size: 10pt; line-height: 1.6;">
                                                      <div><strong>Student Name:</strong> ${student.name}</div>
                                                      <div><strong>PRF/Roll No:</strong> ${student.prfId}</div>
                                                      <div><strong>Subject:</strong> ${course.title}</div>
                                                      <div><strong>Code:</strong> ${course.code}</div>
                                                      <div><strong>Semester:</strong> ${course.semester}</div>
                                                      <div><strong>Submission Date:</strong> ${new Date().toLocaleDateString()}</div>
                                                    </div>

                                                    <div style="border-top: 1px solid #ccc; padding-top: 20px;">
                                                      <h4 style="font-size: 11pt; border-bottom: 1px solid #eee; padding-bottom: 10px; margin-bottom: 20px;">RESPONSE DATA</h4>
                                                      ${Object.entries(sub.answers || {}).map(([qId, ans]) => `
                                                        <div style="margin-bottom: 25px; page-break-inside: avoid;">
                                                          <div style="font-weight: bold; margin-bottom: 8px; color: #333;">Question ID: ${qId}</div>
                                                          <div style="padding: 15px; background: #f9f9f9; border-left: 3px solid #666; font-style: italic; white-space: pre-wrap;">${ans}</div>
                                                        </div>
                                                      `).join('')}
                                                    </div>

                                                    <div style="margin-top: 50px; border-top: 1px solid #eee; pt-10; font-size: 8pt; color: #999; text-align: center;">
                                                      Digitally generated via ${settings.name} Assessment Portal
                                                    </div>
                                                  </div>
                                                `;

                                                const pdfBlob = await html2pdf().from(element).set({
                                                  margin: 0.5,
                                                  filename: `TEMP.pdf`,
                                                  image: { type: 'jpeg', quality: 0.98 },
                                                  html2canvas: { scale: 1.5 },
                                                  jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
                                                }).outputPdf('blob');

                                                // Filename naming convention: StudentName_PRF_SubjectCode_Component
                                                const fileName = `${student.name}_${student.prfId}_${course.code}_${a.type}.pdf`.replace(/[^a-z0-9.]/gi, '_');
                                                zipFolder?.file(fileName, pdfBlob);
                                              }

                                              const zipBlob = await zip.generateAsync({ type: 'blob' });
                                              const link = document.createElement('a');
                                              link.href = URL.createObjectURL(zipBlob);
                                              link.download = `${folderName}.zip`;
                                              link.click();
                                              URL.revokeObjectURL(link.href);
                                            } catch (err) {
                                              console.error("ZIP Generation failed:", err);
                                              alert("Failed to generate ZIP archive. Please try again.");
                                            } finally {
                                              btn.innerHTML = originalText;
                                              btn.disabled = false;
                                            }
                                          }}
                                          className={`w-full py-3 rounded-xl text-[9px] font-black uppercase transition-all ${subsCount > 0 ? 'bg-glass-violet/10 text-glass-violet border border-glass-violet/20 hover:scale-105' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                                        >
                                          {a.type}
                                        </button>
                                        {subsCount > 0 && <span className="absolute -top-1 -right-1 size-3.5 bg-glass-violet text-white text-[7px] flex items-center justify-center rounded-full font-black border border-white">{subsCount}</span>}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()
                )}

                {dataCenterTab === 'MARKS' && (
                  (() => {
                    const byFaculty: Record<string, Course[]> = {};
                    viewCourses.forEach(c => {
                      const fac = faculty.find(f => f.id === c.facultyId)?.name || 'Unassigned';
                      if (!byFaculty[fac]) byFaculty[fac] = [];
                      byFaculty[fac].push(c);
                    });

                    return Object.entries(byFaculty).map(([facName, facCourses]) => (
                      <div key={facName} className={`rounded-[2.5rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40'}`}>
                        <div className={`p-8 border-b flex items-center justify-between ${isDarkMode ? 'bg-teal-950/20 border-white/5' : 'bg-teal-50 border-teal-100'}`}>
                          <div className="flex items-center gap-4">
                            <div className="size-10 rounded-xl bg-glass-teal/20 flex items-center justify-center">
                              <span className="material-symbols-outlined text-glass-teal text-lg">person</span>
                            </div>
                            <h3 className="text-xs font-black uppercase tracking-widest">{facName}</h3>
                          </div>
                          <span className="px-3 py-1 rounded-full bg-slate-500/10 text-slate-500 text-[8px] font-black uppercase tracking-widest underline underline-offset-4">Reports Ready</span>
                        </div>
                        <div className="p-8 space-y-6 max-h-[400px] overflow-y-auto custom-scrollbar">
                          {facCourses.map(course => {
                            const courseAss = assessments.filter(a => a.courseId === course.id);
                            const hasM = courseAss.some(a => Object.keys(marks).some(k => k.startsWith(`${a.id}_`)));
                            return (
                              <div key={course.id} className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}>
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-4 truncate">{course.code} • {course.title}</p>
                                <button
                                  disabled={!hasM}
                                  onClick={() => {
                                    const courseStudents = students.filter(s => s.programId === course.programId && s.semester === course.semester);
                                    // Use the unified generator to match Faculty Portal's report
                                    const courseFacultyName = faculty.find(f => f.id === course.facultyId)?.name || 'Unassigned';
                                    const courseAssessments = assessments.filter(a => a.courseId === course.id);
                                    generateStudentEvaluationReport(course, courseFacultyName, courseStudents, courseAssessments, marks, programs, settings);
                                  }}
                                  className={`w-full py-4 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${hasM ? 'bg-glass-teal/10 text-glass-teal border border-glass-teal/20 hover:scale-[1.02] shadow-lg shadow-glass-teal/5' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                                >
                                  Download Marksheet (.xlsx)
                                </button>

                                {/* Finalized Marks Management */}
                                {(() => {
                                  const courseAss = assessments.filter(a => a.courseId === course.id);
                                  const courseStudents = students.filter(s => s.programId === course.programId && s.semester === course.semester);
                                  const finalizedMarks = courseStudents.flatMap(student =>
                                    courseAss.map(ass => {
                                      const markKey = `${ass.id}_${student.id}`;
                                      const mark = marks[markKey];
                                      if (mark?.isFinalized) {
                                        return { mark, markKey, student, ass };
                                      }
                                      return null;
                                    }).filter(Boolean)
                                  );

                                  if (finalizedMarks.length === 0) return null;

                                  return (
                                    <div className="mt-4 space-y-2">
                                      <p className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}>
                                        Finalized Records ({finalizedMarks.length})
                                      </p>
                                      <div className="max-h-32 overflow-y-auto space-y-1">
                                        {finalizedMarks.slice(0, 5).map((item: any) => (
                                          <div key={item.markKey} className={`flex items-center justify-between p-2 rounded-lg ${isDarkMode ? 'bg-slate-800/50' : 'bg-slate-100'}`}>
                                            <div className="flex flex-col">
                                              <span className={`text-[10px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{item.student.name}</span>
                                              <span className={`text-[8px] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{item.ass.type} • {item.mark.score}/{item.ass.maxScore}</span>
                                            </div>
                                            {onUnlockMark && (
                                              <button
                                                onClick={() => {
                                                  if (window.confirm(`Unlock ${item.student.name}'s ${item.ass.type} marks for re-evaluation?`)) {
                                                    onUnlockMark(item.markKey);
                                                  }
                                                }}
                                                className={`px-2 py-1 rounded-lg text-[8px] font-bold uppercase tracking-wider transition-all ${isDarkMode ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30' : 'bg-amber-100 text-amber-700 hover:bg-amber-200'}`}
                                              >
                                                Unlock
                                              </button>
                                            )}
                                          </div>
                                        ))}
                                        {finalizedMarks.length > 5 && (
                                          <p className={`text-[8px] text-center ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}>
                                            +{finalizedMarks.length - 5} more finalized records
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })()}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ));
                  })()
                )}
              </div>
            </div>
          )}


          {
            ['Programs', 'Faculty Roster', 'Course Mapping', 'Subject Assignment', 'Students'].includes(activeTab) && (
              <div className={`rounded-glass-xl overflow-hidden border transition-colors ${isDarkMode ? 'bg-white/[0.08] border-white/10' : 'bg-white border-slate-200 shadow-md'}`}>
                <div className={`p-8 border-b flex flex-col gap-6 transition-colors ${isDarkMode ? 'border-white/10 bg-slate-950/40' : 'border-slate-100 bg-slate-50/50'}`}>
                  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <h3 className={`text-xl font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeTab}</h3>
                    <div className="flex flex-wrap gap-4">
                      {activeTab === 'Students' && (
                        <>
                          <input
                            type="file"
                            accept=".csv"
                            className="hidden"
                            ref={studentFileRef}
                            onChange={handleBulkStudentCSV}
                          />
                          <button
                            onClick={() => studentFileRef.current?.click()}
                            className="bg-glass-violet text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all hover:bg-glass-violet/80 border border-white/10"
                          >
                            Bulk Import (CSV)
                          </button>
                          <button
                            onClick={() => setShowModal('promote')}
                            className="bg-amber-500 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all duration-300 hover:bg-amber-400 hover:scale-105 hover:shadow-lg hover:shadow-amber-500/30 flex items-center gap-2"
                          >
                            <span className="material-symbols-outlined text-sm">trending_up</span>
                            Promote Students
                          </button>
                        </>
                      )}
                      {activeTab === 'Course Mapping' && (
                        <>
                          <input
                            type="file"
                            accept=".csv"
                            className="hidden"
                            ref={courseFileRef}
                            onChange={handleBulkCourseCSV}
                          />
                          <button
                            onClick={() => courseFileRef.current?.click()}
                            className="bg-glass-violet text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all duration-300 hover:bg-glass-violet/80 hover:scale-105 hover:shadow-lg hover:shadow-glass-violet/30 border border-white/10 flex items-center gap-2"
                          >
                            <span className="material-symbols-outlined text-sm">upload_file</span>
                            Bulk Import (CSV)
                          </button>
                        </>
                      )}
                      <button
                        onClick={handleAddNewButtonClick}
                        className="bg-glass-teal text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all duration-300 hover:scale-110 hover:shadow-xl hover:shadow-glass-teal/40 flex items-center gap-2 group"
                      >
                        <span className="material-symbols-outlined text-sm transition-transform duration-300 group-hover:rotate-90">add</span>
                        Add New
                      </button>
                    </div>
                  </div>

                  {activeTab === 'Subject Assignment' && (
                    <div className={`flex flex-col md:flex-row flex-wrap items-center gap-6 p-6 rounded-[1.5rem] border transition-all ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                      <div className="flex items-center gap-2 w-full md:w-auto">
                        <span className="material-symbols-outlined text-slate-500">filter_list</span>
                        <span className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Filters:</span>
                      </div>

                      <div className="flex-1 w-full min-w-[200px] relative">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">search</span>
                        <input
                          type="text"
                          placeholder="Course Code / Title"
                          className={`w-full pl-11 pr-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/40 border-white/10 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                          value={filterCode}
                          onChange={(e) => setFilterCode(e.target.value)}
                        />
                      </div>

                      <select
                        className={`w-full md:w-auto min-w-[140px] px-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/40 border-white/10 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                        value={filterSemester}
                        onChange={(e) => setFilterSemester(e.target.value)}
                      >
                        <option value="">All Semesters</option>
                        {[...new Set(courses.map(c => c.semester))].sort().map(sem => (
                          <option key={sem} value={sem}>Semester {sem}</option>
                        ))}
                      </select>

                      <select
                        className={`w-full md:w-auto min-w-[180px] px-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/40 border-white/10 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                        value={filterFaculty}
                        onChange={(e) => setFilterFaculty(e.target.value)}
                      >
                        <option value="">All Faculty</option>
                        {faculty.map(f => (
                          <option key={f.id} value={f.id}>{f.name}</option>
                        ))}
                      </select>

                      {(filterCode || filterSemester || filterFaculty) && (
                        <button
                          onClick={() => { setFilterCode(''); setFilterSemester(''); setFilterFaculty(''); }}
                          className="text-glass-rose font-black text-[10px] uppercase tracking-widest px-4 py-2 rounded-lg hover:bg-glass-rose/10 transition-all w-full md:w-auto"
                        >
                          Clear All
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-left hidden lg:table">
                    <thead>
                      <tr className={`text-[10px] font-black uppercase tracking-[0.3em] transition-colors ${isDarkMode ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                        <th className="px-6 py-6 w-16">Sr. No.</th>
                        <th className="px-10 py-6">Identity / Title</th>
                        <th className="px-10 py-6">Details</th>
                        <th className="px-10 py-6 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className={`divide-y transition-colors ${isDarkMode ? 'divide-white/[0.05]' : 'divide-slate-100'}`}>
                      {activeTab === 'Programs' && programs.map((p, idx) => (
                        <tr key={p.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                          <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-10 py-6 font-bold">{p.name}</td>
                          <td className="px-10 py-6 opacity-70">{p.totalSemesters} Semesters</td>
                          <td className="px-10 py-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleEditProgram(p)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                                title="Edit"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">edit</span>
                              </button>
                              <button
                                onClick={() => onDeleteProgram(p.id)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                title="Delete"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {activeTab === 'Faculty Roster' && faculty.map((f, idx) => (
                        <tr key={f.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                          <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-10 py-6 font-bold">{f.name}</td>
                          <td className="px-10 py-6 opacity-70">{f.email}</td>
                          <td className="px-10 py-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleEditFaculty(f)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                                title="Edit"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">edit</span>
                              </button>
                              <button
                                onClick={() => onDeleteFaculty(f.id)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                title="Remove"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">person_remove</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {activeTab === 'Course Mapping' && viewCourses.map((c, idx) => (
                        <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                          <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                          <td className="px-10 py-6">
                            <div className="font-bold">{c.title}</div>
                            <div className="text-[10px] opacity-60 uppercase tracking-widest">{c.code}</div>
                          </td>
                          <td className="px-10 py-6">
                            <div className="text-glass-teal text-[10px] uppercase font-bold">Sem {c.semester} • {c.specialization}</div>
                          </td>
                          <td className="px-10 py-6 text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleEditCourse(c)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                                title="Edit"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">edit</span>
                              </button>
                              <button
                                onClick={() => onDeleteCourse(c.id)}
                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                title="Delete"
                              >
                                <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">delete</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {activeTab === 'Subject Assignment' && (filteredCourses.length > 0 ? filteredCourses.map((c, idx) => {
                        const fac = faculty.find(f => f.id === c.facultyId);
                        return (
                          <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                            <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                            <td className="px-10 py-6">
                              <div className="font-bold">{c.title}</div>
                              <div className="text-[10px] opacity-60 uppercase tracking-widest">{c.code}</div>
                            </td>
                            <td className="px-10 py-6">
                              <div className="flex flex-col gap-2">
                                <div className="flex items-center gap-3">
                                  <div className="size-8 rounded-lg bg-glass-violet/20 flex items-center justify-center text-glass-violet">
                                    <span className="material-symbols-outlined text-sm">person</span>
                                  </div>
                                  <span className="font-bold text-sm">{fac ? fac.name : 'Unassigned'}</span>
                                </div>
                                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
                                  Semester {c.semester} • {Math.ceil(parseInt(c.semester) / 2)} Year
                                </div>
                              </div>
                            </td>
                            <td className="px-10 py-6 text-right">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  onClick={() => handleEditCourse(c)}
                                  className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-violet/10 hover:bg-glass-violet/20 hover:shadow-glass-violet/20' : 'bg-violet-50 hover:bg-violet-100 hover:shadow-violet-200'}`}
                                  title="Reassign Faculty"
                                >
                                  <span className="material-symbols-outlined text-lg text-glass-violet transition-transform duration-300 group-hover:rotate-180">swap_horiz</span>
                                </button>
                                <button
                                  onClick={() => onDeleteCourse(c.id)}
                                  className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                  title="Remove"
                                >
                                  <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">delete</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      }) : (
                        <tr>
                          <td colSpan={4} className="px-10 py-16 text-center text-slate-500 font-bold italic">No subjects found matching your filters.</td>
                        </tr>
                      ))}
                      {activeTab === 'Students' && (
                        (() => {
                          const grouped: Record<string, Record<string, Record<string, Student[]>>> = {};
                          students.forEach(s => {
                            const pName = programs.find(p => p.id === s.programId)?.name || 'Unassigned Program';
                            const spec = s.specialization || 'General';
                            const sem = `Semester ${s.semester}`;
                            if (!grouped[pName]) grouped[pName] = {};
                            if (!grouped[pName][spec]) grouped[pName][spec] = {};
                            if (!grouped[pName][spec][sem]) grouped[pName][spec][sem] = [];
                            grouped[pName][spec][sem].push(s);
                          });

                          return Object.entries(grouped).sort().map(([pName, specs]) => (
                            <React.Fragment key={pName}>
                              <tr
                                onClick={() => toggleGroup(pName)}
                                className={`cursor-pointer transition-colors ${isDarkMode ? 'bg-primary/5 hover:bg-primary/10' : 'bg-slate-100/50 hover:bg-slate-200/50'}`}
                              >
                                <td colSpan={4} className="px-6 py-4">
                                  <div className="flex items-center gap-3">
                                    <span className="material-symbols-outlined text-primary text-xl">
                                      {expandedGroups.has(pName) ? 'expand_more' : 'chevron_right'}
                                    </span>
                                    <span className="font-black uppercase tracking-widest text-sm text-primary">{pName}</span>
                                    <span className="text-[10px] font-bold opacity-50">({Object.values(specs).reduce((acc, semObj) => acc + Object.values(semObj).flat().length, 0)} Students)</span>
                                  </div>
                                </td>
                              </tr>
                              {expandedGroups.has(pName) && Object.entries(specs).sort().map(([specName, semesters]) => (
                                <React.Fragment key={`${pName}-${specName}`}>
                                  <tr
                                    onClick={() => toggleGroup(`${pName}-${specName}`)}
                                    className={`cursor-pointer transition-colors ${isDarkMode ? 'bg-white/5 hover:bg-white/10' : 'bg-slate-50 hover:bg-slate-100'}`}
                                  >
                                    <td colSpan={4} className="px-10 py-3">
                                      <div className="flex items-center gap-3 pl-4">
                                        <span className="material-symbols-outlined text-glass-violet text-lg">
                                          {expandedGroups.has(`${pName}-${specName}`) ? 'expand_more' : 'chevron_right'}
                                        </span>
                                        <span className="font-bold uppercase tracking-widest text-xs text-glass-violet">{specName}</span>
                                      </div>
                                    </td>
                                  </tr>
                                  {expandedGroups.has(`${pName}-${specName}`) && Object.entries(semesters).sort().map(([semName, semStudents]) => (
                                    <React.Fragment key={`${pName}-${specName}-${semName}`}>
                                      <tr
                                        onClick={() => toggleGroup(`${pName}-${specName}-${semName}`)}
                                        className={`cursor-pointer transition-colors ${isDarkMode ? 'bg-white/[0.02] hover:bg-white/[0.05]' : 'bg-slate-50/30 hover:bg-slate-100/30'}`}
                                      >
                                        <td colSpan={4} className="px-14 py-2 border-b border-transparent">
                                          <div className="flex items-center gap-3 pl-8">
                                            <span className="material-symbols-outlined text-glass-teal text-base">
                                              {expandedGroups.has(`${pName}-${specName}-${semName}`) ? 'expand_more' : 'chevron_right'}
                                            </span>
                                            <span className="font-bold text-[11px] uppercase tracking-widest text-glass-teal">{semName}</span>
                                          </div>
                                        </td>
                                      </tr>
                                      {expandedGroups.has(`${pName}-${specName}-${semName}`) && semStudents.sort((a, b) => a.name.localeCompare(b.name)).map((s, idx) => (
                                        <tr key={s.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                          <td className="px-6 py-6 font-bold text-slate-500 text-center w-20">{idx + 1}</td>
                                          <td className="px-10 py-6">
                                            <div className="flex items-center gap-4">
                                              {s.avatar ? (
                                                <div className="size-10 rounded-xl bg-cover" style={{ backgroundImage: `url('${s.avatar}')` }}></div>
                                              ) : (
                                                <div className={`size-10 rounded-xl flex items-center justify-center font-bold text-sm ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}>
                                                  {getInitials(s.name)}
                                                </div>
                                              )}
                                              <div className="font-bold">{s.name}</div>
                                            </div>
                                          </td>
                                          <td className="px-10 py-6">
                                            <div className="flex flex-col">
                                              <span className="opacity-70 text-xs font-bold uppercase tracking-widest">{s.prfId}</span>
                                              <span className="text-[9px] text-glass-teal font-black uppercase tracking-widest mt-1">Session {s.year} • {pName}</span>
                                            </div>
                                          </td>
                                          <td className="px-10 py-6 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                              <button
                                                onClick={() => handleEditStudent(s)}
                                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                                                title="Edit"
                                              >
                                                <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">edit</span>
                                              </button>
                                              <button
                                                onClick={() => onDeleteStudent(s.id)}
                                                className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                                title="Remove"
                                              >
                                                <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">person_remove</span>
                                              </button>
                                            </div>
                                          </td>
                                        </tr>
                                      ))}
                                    </React.Fragment>
                                  ))}
                                </React.Fragment>
                              ))}
                            </React.Fragment>
                          ));
                        })()
                      )}
                    </tbody>
                  </table>

                  {/* MOBILE/TABLET CARDS VIEW */}
                  <div className="lg:hidden space-y-4 py-4 w-full px-4 overflow-hidden">
                    {/* Programs */}
                    {activeTab === 'Programs' && programs.map((p, idx) => (
                      <div key={p.id} className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                        <div className="flex justify-between items-start mb-4">
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">#{idx + 1}</span>
                            <h4 className={`font-black text-sm mt-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{p.name}</h4>
                          </div>
                          <span className="text-[10px] font-bold opacity-60 px-3 py-1 rounded-full bg-slate-500/10 whitespace-nowrap">{p.totalSemesters} Sem</span>
                        </div>
                        <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                          <button onClick={() => handleEditProgram(p)} className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">edit</span> Edit</button>
                          <button onClick={() => onDeleteProgram(p.id)} className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">delete</span> Delete</button>
                        </div>
                      </div>
                    ))}

                    {/* Faculty Roster */}
                    {activeTab === 'Faculty Roster' && faculty.map((f, idx) => (
                      <div key={f.id} className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                        <div className="flex gap-4 items-center mb-4">
                          <div className="size-10 rounded-xl bg-glass-teal/20 flex items-center justify-center text-glass-teal font-black text-lg">
                            {f.name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <h4 className={`font-black text-sm truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{f.name}</h4>
                            <p className="text-[10px] opacity-60 truncate">{f.email}</p>
                          </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                          <button onClick={() => handleEditFaculty(f)} className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">edit</span> Edit</button>
                          <button onClick={() => onDeleteFaculty(f.id)} className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">person_remove</span> Remove</button>
                        </div>
                      </div>
                    ))}

                    {/* Course Mapping */}
                    {activeTab === 'Course Mapping' && viewCourses.map((c, idx) => (
                      <div key={c.id} className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                        <div className="flex justify-between items-start mb-4">
                          <div className="flex-1 min-w-0 pr-4">
                            <span className="text-[10px] font-black uppercase tracking-widest text-glass-teal">{c.code}</span>
                            <h4 className={`font-black text-sm mt-1 truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{c.title}</h4>
                          </div>
                          <span className="text-[10px] font-bold opacity-60 px-3 py-1 rounded-full bg-slate-500/10 whitespace-nowrap">Sem {c.semester}</span>
                        </div>
                        <p className="text-[10px] font-bold opacity-60 mb-4 truncate">{c.specialization}</p>
                        <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                          <button onClick={() => handleEditCourse(c)} className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">edit</span> Edit</button>
                          <button onClick={() => onDeleteCourse(c.id)} className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">delete</span> Delete</button>
                        </div>
                      </div>
                    ))}

                    {/* Subject Assignment */}
                    {activeTab === 'Subject Assignment' && (filteredCourses.length > 0 ? filteredCourses.map((c, idx) => {
                      const fac = faculty.find(f => f.id === c.facultyId);
                      return (
                        <div key={c.id} className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                          <div className="mb-4 pr-10">
                            <span className="text-[10px] font-black uppercase tracking-widest text-glass-violet break-words">{c.code} • Sem {c.semester}</span>
                            <h4 className={`font-black text-xl mt-1 leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{c.title}</h4>
                          </div>
                          <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-500/5 mb-4 border border-slate-500/10">
                            <div className="size-8 rounded-lg min-w-8 bg-glass-violet/20 flex items-center justify-center text-glass-violet">
                              <span className="material-symbols-outlined text-sm">person</span>
                            </div>
                            <span className={`font-bold text-xs truncate ${isDarkMode ? 'text-white' : 'text-slate-700'}`}>{fac ? fac.name : 'Unassigned'}</span>
                          </div>
                          <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                            <button onClick={() => handleEditCourse(c)} className="flex-1 py-3 rounded-xl bg-glass-violet/10 text-glass-violet font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">swap_horiz</span> Reassign</button>
                            <button onClick={() => onDeleteCourse(c.id)} className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">delete</span> Remove</button>
                          </div>
                        </div>
                      );
                    }) : (
                      <div className="p-8 text-center text-slate-500 font-bold italic border rounded-2xl border-dashed">No subjects found matching your filters.</div>
                    ))}

                    {/* Students */}
                    {activeTab === 'Students' && (
                      <div className="space-y-4">
                        <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-500 text-xs font-bold text-center">
                          Please use Desktop View to manage massive student rosters.
                        </div>
                        {students.slice(0, 20).map(s => {
                          const pName = programs.find(p => p.id === s.programId)?.name || 'Unassigned';
                          return (
                            <div key={s.id} className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}>
                              <div className="flex items-center gap-4 mb-4">
                                {s.avatar ? (
                                  <div className="size-10 rounded-xl bg-cover min-w-10" style={{ backgroundImage: `url('${s.avatar}')` }}></div>
                                ) : (
                                  <div className={`size-10 rounded-xl flex items-center justify-center font-bold text-sm min-w-10 ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}>
                                    {getInitials(s.name)}
                                  </div>
                                )}
                                <div className="flex-1 min-w-0 pr-2">
                                  <h4 className={`font-black text-sm truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{s.name}</h4>
                                  <p className="text-[10px] opacity-60 truncate font-bold uppercase tracking-widest">{s.prfId}</p>
                                </div>
                              </div>
                              <p className="text-[10px] font-black uppercase text-glass-teal tracking-widest mb-4 truncate">Sem {s.semester} • {pName}</p>
                              <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                                <button onClick={() => handleEditStudent(s)} className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">edit</span> Edit</button>
                                <button onClick={() => onDeleteStudent(s.id)} className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-black text-[10px] uppercase tracking-widest flex justify-center items-center gap-2"><span className="material-symbols-outlined text-sm">person_remove</span> Remove</button>
                              </div>
                            </div>
                          );
                        })}
                        {students.length > 20 && (
                          <div className="text-center text-xs font-bold text-slate-500 uppercase tracking-widest py-4">
                            + {students.length - 20} More Students...
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          }
        </div >

        {/* Modal Rendering Engine */}
        {
          showModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-slate-950/40 overflow-y-auto">
              <div className={`w-full max-w-lg rounded-[2.5rem] shadow-2xl p-10 border animate-in zoom-in-95 duration-200 my-auto ${isDarkMode ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-100'}`}>
                <div className="flex justify-between items-center mb-10">
                  <h3 className="text-2xl font-black uppercase tracking-tight">{editId ? 'Modify' : 'Create'} Entry</h3>
                  <button onClick={resetForms} className="material-symbols-outlined text-slate-400">close</button>
                </div>

                {showModal === 'program' && (
                  <div className="space-y-6">
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Program Name" value={progForm.name} onChange={e => setProgForm({ ...progForm, name: e.target.value })} autoComplete="organization" />
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Semesters (e.g. 8)" type="number" value={progForm.semesters} onChange={e => setProgForm({ ...progForm, semesters: e.target.value })} autoComplete="off" />
                    <textarea className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Specializations (Comma separated)" value={progForm.specs} onChange={e => setProgForm({ ...progForm, specs: e.target.value })} autoComplete="off" />
                    <button onClick={handleSaveProgram} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20 hover:scale-[1.02] hover:shadow-2xl transition-all">Finalize Program</button>
                  </div>
                )}

                {showModal === 'faculty' && (
                  <div className="space-y-6">
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Full Name" value={facForm.name} onChange={e => setFacForm({ ...facForm, name: e.target.value })} autoComplete="name" />
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Email Address" type="email" value={facForm.email} onChange={e => setFacForm({ ...facForm, email: e.target.value })} autoComplete="email" />
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Department" value={facForm.dept} onChange={e => setFacForm({ ...facForm, dept: e.target.value })} autoComplete="organization" />
                    <button onClick={handleSaveFaculty} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20 hover:scale-[1.02] hover:shadow-2xl transition-all">Finalize Faculty</button>
                  </div>
                )}

                {showModal === 'course' && (
                  <div className="space-y-6">
                    {activeTab === 'Subject Assignment' ? (
                      <div className="space-y-4">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Select Course from Mapping</label>
                        <select
                          className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white"
                          value={editId || ''}
                          onChange={e => {
                            const c = courses.find(item => item.id === e.target.value);
                            if (c) {
                              setEditId(c.id);
                              setCourseForm({ title: c.title, code: c.code, programId: c.programId, spec: c.specialization, sem: c.semester, facId: c.facultyId, ciaMaxMarks: c.ciaMaxMarks ? c.ciaMaxMarks.toString() : '40' });
                            }
                          }}
                        >
                          <option value="">Choose Course</option>
                          {courses.map(c => <option key={c.id} value={c.id} className="text-slate-900">{c.code} - {c.title}</option>)}
                        </select>

                        {editId && (
                          <div className="p-4 rounded-xl bg-glass-teal/5 border border-glass-teal/20">
                            <p className="text-[10px] font-black text-glass-teal uppercase tracking-widest mb-1">Subject Info</p>
                            <p className="font-bold text-sm text-slate-500">{courseForm.code} • {courseForm.title}</p>
                          </div>
                        )}

                        <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.facId} onChange={e => setCourseForm({ ...courseForm, facId: e.target.value })}>
                          <option value="">Assign Faculty</option>
                          {faculty.map(f => <option key={f.id} value={f.id} className="text-slate-900">{f.name}</option>)}
                        </select>
                      </div>
                    ) : (
                      <>
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Course Title" value={courseForm.title} onChange={e => setCourseForm({ ...courseForm, title: e.target.value })} />
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Course Code" value={courseForm.code} onChange={e => setCourseForm({ ...courseForm, code: e.target.value })} />
                        <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.programId} onChange={e => setCourseForm({ ...courseForm, programId: e.target.value })}>
                          <option value="">Select Program</option>
                          {programs.map(p => <option key={p.id} value={p.id} className="text-slate-900">{p.name}</option>)}
                        </select>

                        {courseForm.programId && (
                          <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.spec} onChange={e => setCourseForm({ ...courseForm, spec: e.target.value })}>
                            <option value="">Select Specialization</option>
                            {programs.find(p => p.id === courseForm.programId)?.specializations.map(s => <option key={s} value={s} className="text-slate-900">{s}</option>)}
                          </select>
                        )}

                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Semester (1, 2, 3...)" type="number" value={courseForm.sem} onChange={e => setCourseForm({ ...courseForm, sem: e.target.value })} />
                        <div className="space-y-2">
                          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Subject CIA Max Marks</label>
                          <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" type="number" value={courseForm.ciaMaxMarks} onChange={e => setCourseForm({ ...courseForm, ciaMaxMarks: e.target.value })} />
                        </div>
                      </>
                    )}

                    <button onClick={handleSaveCourse} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">
                      {activeTab === 'Subject Assignment' ? 'Update Assignment' : 'Finalize Course'}
                    </button>
                  </div>
                )}

                {showModal === 'student' && (
                  <div className="space-y-6">
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Student Full Name" value={studentForm.name} onChange={e => setStudentForm({ ...studentForm, name: e.target.value })} autoComplete="name" />
                    <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="PRF ID (Enrollment No.)" value={studentForm.prf} onChange={e => setStudentForm({ ...studentForm, prf: e.target.value })} autoComplete="off" />

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Year / Session</label>
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="e.g. 2025" value={studentForm.year} onChange={e => setStudentForm({ ...studentForm, year: e.target.value })} />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Semester</label>
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="1, 2..." type="number" value={studentForm.sem} onChange={e => setStudentForm({ ...studentForm, sem: e.target.value })} />
                      </div>
                    </div>

                    <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={studentForm.programId} onChange={e => setStudentForm({ ...studentForm, programId: e.target.value })}>
                      <option value="">Select Program</option>
                      {programs.map(p => <option key={p.id} value={p.id} className="text-slate-900">{p.name}</option>)}
                    </select>

                    {studentForm.programId && (
                      <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={studentForm.spec} onChange={e => setStudentForm({ ...studentForm, spec: e.target.value })}>
                        <option value="">Select Specialization</option>
                        {programs.find(p => p.id === studentForm.programId)?.specializations.map(s => <option key={s} value={s} className="text-slate-900">{s}</option>)}
                      </select>
                    )}

                    <button onClick={handleSaveStudent} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">Finalize Student</button>
                  </div>
                )}

                {showModal === 'promote' && (
                  <div className="space-y-6">
                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
                      <div className="flex items-center gap-3 text-amber-500">
                        <span className="material-symbols-outlined">info</span>
                        <p className="text-xs font-bold">Select a semester to promote all students to the next semester. You can exclude specific students from promotion.</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Select Current Semester</label>
                      <select
                        className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white"
                        value={promotionSemester}
                        onChange={e => { setPromotionSemester(e.target.value); setPromotionExceptions([]); }}
                      >
                        <option value="">Choose Semester</option>
                        {[...new Set(students.map(s => s.semester))].sort((a: string, b: string) => parseInt(a) - parseInt(b)).map((sem: string) => (
                          <option key={sem} value={sem} className="text-slate-900">Semester {sem} ({getStudentsInSemester(sem).length} students)</option>
                        ))}
                      </select>
                    </div>

                    {promotionSemester && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Students in Semester {promotionSemester}</label>
                          <span className="text-xs font-bold text-glass-teal">
                            {getStudentsInSemester(promotionSemester).length - promotionExceptions.length} will be promoted
                          </span>
                        </div>
                        <div className="max-h-60 overflow-y-auto space-y-2 p-4 rounded-xl bg-slate-500/5 border border-white/10">
                          {getStudentsInSemester(promotionSemester).map(s => (
                            <div
                              key={s.id}
                              onClick={() => togglePromotionException(s.id)}
                              className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${promotionExceptions.includes(s.id)
                                ? 'bg-glass-rose/10 border border-glass-rose/30'
                                : 'bg-glass-teal/5 border border-glass-teal/20 hover:bg-glass-teal/10'
                                }`}
                            >
                              <div className="flex items-center gap-3">
                                {s.avatar ? (
                                  <div className="size-8 rounded-lg bg-cover" style={{ backgroundImage: `url('${s.avatar}')` }}></div>
                                ) : (
                                  <div className={`size-8 rounded-lg flex items-center justify-center font-bold text-xs ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}>
                                    {getInitials(s.name)}
                                  </div>
                                )}
                                <div>
                                  <p className="text-sm font-bold">{s.name}</p>
                                  <p className="text-[10px] text-slate-500 font-bold">{s.prfId}</p>
                                </div>
                              </div>
                              {promotionExceptions.includes(s.id) ? (
                                <span className="text-glass-rose text-[10px] font-black uppercase flex items-center gap-1">
                                  <span className="material-symbols-outlined text-sm">block</span> Excluded
                                </span>
                              ) : (
                                <span className="text-glass-teal text-[10px] font-black uppercase flex items-center gap-1">
                                  <span className="material-symbols-outlined text-sm">check_circle</span> Will Promote
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                        <p className="text-[10px] text-slate-500 font-bold text-center">Click on a student to toggle their promotion status</p>
                      </div>
                    )}

                    <button
                      onClick={handlePromoteStudents}
                      disabled={!promotionSemester || getStudentsInSemester(promotionSemester).length === promotionExceptions.length}
                      className="w-full bg-amber-500 text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-amber-400 transition-all"
                    >
                      Promote to Semester {promotionSemester ? parseInt(promotionSemester) + 1 : '...'}
                    </button>

                    <div className="pt-4 border-t border-white/10">
                      <p className="text-[10px] font-black uppercase text-slate-500 tracking-widest mb-3 text-center">Individual Exceptions</p>
                      <div className="relative">
                        <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">person_search</span>
                        <input
                          type="text"
                          placeholder="Search Student by Name / PRF to Exclude"
                          className="w-full bg-slate-500/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 outline-none text-xs font-bold"
                          onChange={(e) => {
                            const term = e.target.value.toLowerCase();
                            if (term.length > 2) {
                              const match = students.find(s => s.name.toLowerCase().includes(term) || s.prfId.toLowerCase().includes(term));
                              if (match && !promotionExceptions.includes(match.id)) {
                                // Add to exceptions with a visual cue if needed
                                // For now, we'll just allow clicking them in the list if they match the semester.
                                // If they don't match the semester, the user can search them here.
                              }
                            }
                          }}
                        />
                      </div>
                      <p className="text-[9px] text-slate-500 text-center mt-2 italic">Students in the list above are automatically toggled. Search is for filtering the list.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        }
      </main >
      {/* Bulk Download Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className={`w-full max-w-xl rounded-[2.5rem] p-10 border transition-all shadow-2xl ${isDarkMode ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-200'}`}>
            <div className="flex justify-between items-center mb-10">
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-glass-teal/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-glass-teal">batch_prediction</span>
                </div>
                <div>
                  <h3 className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Bulk Export Hub</h3>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Select Parameters</p>
                </div>
              </div>
              <button onClick={() => setShowBulkModal(false)} className="size-10 rounded-full flex items-center justify-center hover:bg-white/5 text-slate-500 transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <div className="space-y-8">
              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-2">Assigned Faculty</label>
                <select
                  className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                  value={bulkSelection.facultyId}
                  onChange={(e) => setBulkSelection({ ...bulkSelection, facultyId: e.target.value, courseId: '' })}
                >
                  <option value="">Choose Faculty</option>
                  {faculty.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                </select>
              </div>

              <div className="space-y-3">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-2">Target Subject</label>
                <select
                  disabled={!bulkSelection.facultyId}
                  className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all disabled:opacity-30 ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                  value={bulkSelection.courseId}
                  onChange={(e) => setBulkSelection({ ...bulkSelection, courseId: e.target.value })}
                >
                  <option value="">Choose Subject</option>
                  {courses.filter(c => c.facultyId === bulkSelection.facultyId).map(c => <option key={c.id} value={c.id}>{c.title} ({c.code})</option>)}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-2">Component</label>
                  <select
                    className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                    value={bulkSelection.compId}
                    onChange={(e) => setBulkSelection({ ...bulkSelection, compId: e.target.value })}
                  >
                    <option value="">All Components</option>
                    {assessmentTemplates.map(t => <option key={t.id} value={t.name}>{t.name}</option>)}
                  </select>
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 px-2">Content Type</label>
                  <select
                    className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                    value={bulkSelection.type}
                    onChange={(e) => setBulkSelection({ ...bulkSelection, type: e.target.value as any })}
                  >
                    <option value="QP">Question Papers</option>
                    <option value="SUB">Submissions</option>
                  </select>
                </div>
              </div>

              <button
                onClick={async () => {
                  if (!bulkSelection.facultyId) return alert('Select a faculty first.');
                  const zip = new JSZip();
                  const targetCourses = courses.filter(c => c.facultyId === bulkSelection.facultyId && (!bulkSelection.courseId || c.id === bulkSelection.courseId));
                  let hasData = false;

                  for (const c of targetCourses) {
                    const courseAss = assessments.filter(a => a.courseId === c.id && (!bulkSelection.compId || a.type === bulkSelection.compId));
                    for (const a of courseAss) {
                      if (bulkSelection.type === 'QP') {
                        const qs = questions[a.id] || [];
                        if (qs.length > 0) {
                          zip.file(`${c.code}/${a.type}_QP_Data.txt`, JSON.stringify(qs, null, 2));
                          hasData = true;
                        }
                      } else {
                        const subs = (Object.values(submissions) as Submission[]).filter(s => s.assessmentId === a.id);
                        if (subs.length > 0) {
                          zip.file(`${c.code}/${a.type}_Submissions_Data.txt`, JSON.stringify(subs, null, 2));
                          hasData = true;
                        }
                      }
                    }
                  }

                  if (!hasData) return alert('No data available for these filters.');
                  const blob = await zip.generateAsync({ type: "blob" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `Bulk_Export_${bulkSelection.type}_${Date.now()}.zip`;
                  link.click();
                  setShowBulkModal(false);
                }}
                className="w-full py-5 rounded-2xl bg-glass-teal text-slate-950 font-black text-xs uppercase tracking-[0.3em] shadow-xl shadow-glass-teal/20 hover:scale-[1.02] transition-all mt-4"
              >
                Assemble & Download ZIP
              </button>
            </div>
          </div>
        </div>
      )}

      {(isMobile || isTablet) && (
        <BottomNav
          items={[
            { id: 'Oversight', label: 'Monitor', icon: 'grid_view' },
            { id: 'Students', label: 'Students', icon: 'groups' },
            { id: 'Course Mapping', label: 'Mapping', icon: 'auto_stories' },
            { id: 'Data Downloads', label: 'Data', icon: 'download' },
            { id: 'menu', label: 'Menu', icon: 'menu' }
          ]}
          activeItemId={activeTab}
          onItemSelect={(id) => {
            if (id === 'menu') {
              setIsMobileMenuOpen(prev => !prev);
            } else {
              setActiveTab(id);
              setIsMobileMenuOpen(false);
            }
          }}
          isDarkMode={isDarkMode}
        />
      )}
    </div >
  );
};

export default AdminPortal;
