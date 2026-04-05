import React, { useState, useRef } from 'react';
import { Course, Faculty, Program, Student } from '../../../shared/types/types';
import { useAppContext } from '../../../shared/context/AppContext';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';
import { prepareFacultyPhotoDataUrl } from '../../../shared/utils/facultyPhoto';
import {
  generateAcademicSessionRange,
  getConfiguredAcademicSession,
} from '../../../shared/utils/academicSession';

interface EntityManagementTabProps {
  isDarkMode: boolean;
  activeTab: string;
  viewCourses: Course[];
  filteredStudents: Student[];
  viewSession?: string;
}

const ENTITY_TABS = [
  'Programs',
  'Faculty Roster',
  'Course Mapping',
  'Subject Assignment',
  'Students',
];

const EntityManagementTab: React.FC<EntityManagementTabProps> = ({
  isDarkMode,
  activeTab,
  viewCourses,
  filteredStudents,
  viewSession,
}) => {
  const {
    programs,
    faculty,
    courses,
    students,
    assessmentTemplates,
    settings,
    addProgram: onAddProgram,
    updateProgram: onUpdateProgram,
    deleteProgram: onDeleteProgram,
    addFaculty: onAddFaculty,
    updateFaculty: onUpdateFaculty,
    deleteFaculty: onDeleteFaculty,
    addCourse: onAddCourse,
    addCourses: onAddCourses,
    updateCourse: onUpdateCourse,
    deleteCourse: onDeleteCourse,
    addStudents: onAddStudents,
    updateStudent: onUpdateStudent,
    deleteStudent: onDeleteStudent,
    batchUpdateStudents: onBatchUpdateStudents,
  } = useAppContext();

  const [showModal, setShowModal] = useState<
    'program' | 'faculty' | 'course' | 'student' | 'template' | 'scheme' | 'promote' | null
  >(null);
  const [editId, setEditId] = useState<string | null>(null);

  // Promotion States
  const [promotionSemester, setPromotionSemester] = useState('');
  const [promotionExceptions, setPromotionExceptions] = useState<string[]>([]);

  // Filter States for Subject Assignment
  const [filterCode, setFilterCode] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [filterFaculty, setFilterFaculty] = useState('');

  // Expanded Groups for Student List
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const studentFileRef = useRef<HTMLInputElement>(null);
  const courseFileRef = useRef<HTMLInputElement>(null);
  const facultyPhotoInputRef = useRef<HTMLInputElement>(null);

  const [progForm, setProgForm] = useState({ name: '', semesters: '8', specs: '' });
  const [facForm, setFacForm] = useState({ name: '', email: '', dept: '', photoUrl: '' });
  const [courseForm, setCourseForm] = useState({
    title: '',
    code: '',
    programId: '',
    spec: '',
    sem: '1',
    facId: '',
    ciaMaxMarks: '40',
  });
  const [studentForm, setStudentForm] = useState({
    name: '',
    prf: '',
    programId: '',
    spec: '',
    sem: '1',
    year: getConfiguredAcademicSession(settings?.academicSession),
  });
  const [facultyPhotoError, setFacultyPhotoError] = useState('');
  const [isProcessingFacultyPhoto, setIsProcessingFacultyPhoto] = useState(false);

  const modalFieldClass = `w-full rounded-xl border px-5 py-4 outline-none font-bold transition-colors ${
    isDarkMode
      ? 'bg-slate-900 border-white/20 text-white placeholder:text-white/60'
      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400'
  }`;
  const modalSelectClass = `w-full rounded-xl border px-5 py-4 outline-none font-bold transition-colors ${
    isDarkMode
      ? 'bg-slate-900 border-white/20 text-white'
      : 'bg-slate-50 border-slate-200 text-slate-900'
  }`;
  const modalOptionClass = isDarkMode ? 'bg-slate-900 text-white' : 'bg-white text-slate-900';
  const facultyDepartmentOptions = Array.from(
    new Set(programs.map((program) => program.name.trim()).filter(Boolean)),
  );
  const selectedCourseProgram = programs.find((program) => program.id === courseForm.programId);
  const selectedStudentProgram = programs.find((program) => program.id === studentForm.programId);
  const courseSemesterOptions = selectedCourseProgram
    ? Array.from({ length: selectedCourseProgram.totalSemesters }, (_, index) =>
        (index + 1).toString(),
      )
    : [];
  const studentSemesterOptions = selectedStudentProgram
    ? Array.from({ length: selectedStudentProgram.totalSemesters }, (_, index) =>
        (index + 1).toString(),
      )
    : [];

  const renderFacultyAvatar = (member: Faculty, sizeClass: string, textClass: string) =>
    member.photoUrl ? (
      <img
        src={member.photoUrl}
        alt={member.name}
        className={`${sizeClass} rounded-xl object-cover`}
      />
    ) : (
      <div
        className={`${sizeClass} rounded-xl flex items-center justify-center font-black ${textClass} ${
          isDarkMode ? 'bg-glass-teal/20 text-glass-teal' : 'bg-teal-100 text-teal-700'
        }`}
      >
        {getInitials(member.name)}
      </div>
    );

  // Filtered Courses for Subject Assignment (uses viewCourses as base)
  const filteredCourses = viewCourses.filter((c) => {
    const matchesCode =
      c.code.toLowerCase().includes(filterCode.toLowerCase()) ||
      c.title.toLowerCase().includes(filterCode.toLowerCase());
    const matchesSem = filterSemester === '' || c.semester === filterSemester;
    const matchesFac = filterFaculty === '' || c.facultyId === filterFaculty;
    return matchesCode && matchesSem && matchesFac;
  });

  const toggleGroup = (groupId: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(groupId)) newExpanded.delete(groupId);
    else newExpanded.add(groupId);
    setExpandedGroups(newExpanded);
  };

  const resetForms = () => {
    setProgForm({ name: '', semesters: '8', specs: '' });
    setFacForm({ name: '', email: '', dept: '', photoUrl: '' });
    setCourseForm({
      title: '',
      code: '',
      programId: '',
      spec: '',
      sem: '1',
      facId: '',
      ciaMaxMarks: '40',
    });
    setStudentForm({
      name: '',
      prf: '',
      programId: '',
      spec: '',
      sem: '1',
      year: getConfiguredAcademicSession(settings?.academicSession),
    });
    setFacultyPhotoError('');
    setIsProcessingFacultyPhoto(false);
    setShowModal(null);
    setEditId(null);
    setPromotionSemester('');
    setPromotionExceptions([]);
  };

  const handleDeleteProgram = async (id: string) => {
    if (
      window.confirm(
        'CAUTION: Deleting a Program will cascade through ALL associated Courses, Assessments, and Student Submissions. This will move ALL relevant files in Google Drive to the Trash. Proceed?',
      )
    ) {
      await onDeleteProgram(id);
    }
  };

  const handleDeleteFaculty = async (id: string) => {
    if (
      window.confirm(
        'Are you sure you want to remove this Faculty? This will also delete ALL their assigned Courses, Assessments, and associated Google Drive files (Submissions, Question Papers, etc.). Proceed?',
      )
    ) {
      await onDeleteFaculty(id);
    }
  };

  const handleDeleteCourse = async (id: string) => {
    if (
      window.confirm(
        'Delete this Course? This action is IRREVERSIBLE in the app and will also trash ALL associated assessments and student submission files on Google Drive.',
      )
    ) {
      await onDeleteCourse(id);
    }
  };

  const handleDeleteStudent = async (id: string) => {
    if (
      window.confirm(
        'Remove this student? Their academic records, marks, and ALL uploaded submission files in Google Drive will be moved to the Trash.',
      )
    ) {
      await onDeleteStudent(id);
    }
  };

  const getStudentsInSemester = (sem: string) => filteredStudents.filter((s) => s.semester === sem);

  const handlePromoteStudents = async () => {
    if (!promotionSemester) return;
    const studentsToPromote = getStudentsInSemester(promotionSemester).filter(
      (s) => !promotionExceptions.includes(s.id),
    );

    let promotedCount = 0;
    let passoutCount = 0;
    const updatedStudents: typeof students = [];

    studentsToPromote.forEach((s) => {
      const program = programs.find((p) => p.id === s.programId);
      if (!program) return;

      const currentSem = parseInt(s.semester);
      if (isNaN(currentSem)) return; // Already passed out or invalid

      if (currentSem >= program.totalSemesters) {
        updatedStudents.push({ ...s, semester: 'Passout' });
        passoutCount++;
      } else {
        updatedStudents.push({ ...s, semester: (currentSem + 1).toString() });
        promotedCount++;
      }
    });

    if (updatedStudents.length > 0) {
      await onBatchUpdateStudents(updatedStudents);
    }

    toastSuccess(
      `Successfully promoted students. Promoted: ${promotedCount}, Graduated: ${passoutCount}.`,
    );
    resetForms();
  };

  const togglePromotionException = (studentId: string) => {
    setPromotionExceptions((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId],
    );
  };

  const handleEditProgram = (p: Program) => {
    setProgForm({
      name: p.name,
      semesters: p.totalSemesters.toString(),
      specs: p.specializations.join(', '),
    });
    setEditId(p.id);
    setShowModal('program');
  };

  const handleEditFaculty = (f: Faculty) => {
    setFacForm({ name: f.name, email: f.email, dept: f.dept, photoUrl: f.photoUrl || '' });
    setFacultyPhotoError('');
    setEditId(f.id);
    setShowModal('faculty');
  };

  const handleEditCourse = (c: Course) => {
    setCourseForm({
      title: c.title,
      code: c.code,
      programId: c.programId,
      spec: c.specialization,
      sem: c.semester,
      facId: c.facultyId,
      ciaMaxMarks: c.ciaMaxMarks ? c.ciaMaxMarks.toString() : '40',
    });
    setEditId(c.id);
    setShowModal('course');
  };

  const handleEditStudent = (s: Student) => {
    setStudentForm({
      name: s.name,
      prf: s.prfId,
      programId: s.programId,
      spec: s.specialization,
      sem: s.semester,
      year: s.year,
    });
    setEditId(s.id);
    setShowModal('student');
  };

  const handleSaveProgram = () => {
    if (!progForm.name) return;
    const data: Program = {
      id: editId || `p_${Date.now()}`,
      name: progForm.name,
      totalSemesters: parseInt(progForm.semesters),
      specializations: progForm.specs
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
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
      email: facForm.email.toLowerCase().trim(),
      dept: facForm.dept,
      photoUrl: facForm.photoUrl || undefined,
    };
    if (editId) onUpdateFaculty(data);
    else onAddFaculty(data);
    resetForms();
  };

  const handleFacultyPhotoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFacultyPhotoError('');
    setIsProcessingFacultyPhoto(true);
    try {
      const photoUrl = await prepareFacultyPhotoDataUrl(file);
      setFacForm((prev) => ({ ...prev, photoUrl }));
    } catch (error: any) {
      const message = error?.message || 'Unable to process faculty photo.';
      setFacultyPhotoError(message);
      toastError(message);
    } finally {
      setIsProcessingFacultyPhoto(false);
      if (facultyPhotoInputRef.current) facultyPhotoInputRef.current.value = '';
    }
  };

  const handleSaveCourse = () => {
    if (!courseForm.title || !courseForm.programId) return;

    const existing = courses.find((c) => c.id === editId);
    const ciaTotal = parseInt(courseForm.ciaMaxMarks) || 40;

    const defaultScheme = assessmentTemplates.map((t, idx) => ({
      id: `ec_${Date.now()}_${idx}`,
      name: t.name,
      maxMarks: t.defaultMaxScore,
    }));

    // Validate: Sum of component max marks should equal CIA total (only for Course Mapping)
    // In Subject Assignment, we auto-fix the scheme
    if (activeTab === 'Course Mapping') {
      const scheme = existing?.evaluationScheme || defaultScheme;
      const schemeTotal = scheme.reduce((sum, comp) => sum + (comp.maxMarks || 0), 0);
      if (schemeTotal !== ciaTotal) {
        toastInfo(
          `Sum of component marks (${schemeTotal}) does not equal CIA Total Marks (${ciaTotal}). This will be auto-corrected when assigning to faculty.`,
        );
        // Don't block, just warn - they can adjust later
      }
    }

    // If it's Subject Assignment, we update faculty. If it's Course Mapping, we DO NOT assign faculty (facId = '').
    // BUT if editing an existing course from Course Mapping, we preserve its facultyId if it exists.
    let finalFacId = activeTab === 'Subject Assignment' ? courseForm.facId || '' : '';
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
          maxMarks: t.defaultMaxScore,
        }));
        if (import.meta.env.DEV)
          console.log(
            'AdminPortal - Auto-corrected evaluation scheme from',
            schemeTotal,
            'to',
            ciaTotal,
          );
      }
    }

    const currentSession = getConfiguredAcademicSession(settings?.academicSession);

    // Build sessionFaculty map and facultyHistory for session-based tracking
    let sessionFacultyMap = existing?.sessionFaculty || {};
    let historyArr = existing?.facultyHistory || [];
    if (activeTab === 'Subject Assignment' && finalFacId) {
      // Backfill previous faculty for current session if not already recorded
      if (existing?.facultyId && !sessionFacultyMap[currentSession]) {
        sessionFacultyMap = { ...sessionFacultyMap, [currentSession]: existing.facultyId };
      }
      // Stamp the selected session with the new faculty
      const assignSession = viewSession && viewSession !== 'All' ? viewSession : currentSession;
      sessionFacultyMap = { ...sessionFacultyMap, [assignSession]: finalFacId };
      // Append to history if not already present
      if (!historyArr.includes(finalFacId)) {
        historyArr = [...historyArr, finalFacId];
      }
      // Ensure existing faculty is also in history
      if (existing?.facultyId && !historyArr.includes(existing.facultyId)) {
        historyArr = [...historyArr, existing.facultyId];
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
      ciaMaxMarks: ciaTotal,
      year: existing?.year || currentSession,
      sessionFaculty: sessionFacultyMap,
      facultyHistory: historyArr.length > 0 ? historyArr : undefined,
    };

    if (editId) onUpdateCourse(data);
    else onAddCourse(data);
    resetForms();
  };

  // Helper function to get initials from name
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('');
  };

  const handleSaveStudent = () => {
    if (!studentForm.name || !studentForm.prf) return;

    const data: Student = {
      id: editId || `s_${Date.now()}`,
      name: studentForm.name,
      prfId: studentForm.prf.toUpperCase().trim(),
      password: studentForm.prf.toUpperCase().trim(),
      programId: studentForm.programId,
      specialization: studentForm.spec,
      semester: studentForm.sem,
      year: studentForm.year,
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
        const [name, prfId, programName, specialization, semester, year] = parts.map(
          (p) => p?.trim() || '',
        );

        // Validate all required fields
        if (!name || !prfId || !programName || !specialization || !semester || !year) {
          errors.push(
            `Row ${i + 1}: Missing required fields (Name, PRF_ID, Program_Name, Specialization, Semester, Year are all required)`,
          );
          continue;
        }

        // Check for duplicate student by PRF ID (skip if already exists)
        const existingStudent = students.find((s) => s.prfId.toLowerCase() === prfId.toLowerCase());
        if (existingStudent) {
          errors.push(`Row ${i + 1}: Student with PRF ID "${prfId}" already exists. Skipping.`);
          continue;
        }

        // Also check within current batch for duplicates
        const duplicateInBatch = newStudents.find(
          (s) => s.prfId.toLowerCase() === prfId.toLowerCase(),
        );
        if (duplicateInBatch) {
          errors.push(`Row ${i + 1}: Duplicate PRF ID "${prfId}" found in import file. Skipping.`);
          continue;
        }

        // Match program name with existing programs (case-insensitive)
        const matchedProgram = programs.find(
          (p) => p.name.toLowerCase() === programName.toLowerCase(),
        );

        if (!matchedProgram) {
          errors.push(
            `Row ${i + 1}: Program "${programName}" not found in system. Please add it first in Programs section.`,
          );
          continue;
        }

        // Match specialization with program's specializations (case-insensitive)
        const matchedSpec = matchedProgram.specializations.find(
          (s) => s.toLowerCase() === specialization.toLowerCase(),
        );

        if (!matchedSpec) {
          errors.push(
            `Row ${i + 1}: Specialization "${specialization}" not found in program "${matchedProgram.name}". Available: ${matchedProgram.specializations.join(', ')}`,
          );
          continue;
        }

        // All validations passed, add student
        newStudents.push({
          id: `s_bulk_${Date.now()}_${i}`,
          name: name,
          prfId: prfId.toUpperCase().trim(),
          password: prfId.toUpperCase().trim(),
          programId: matchedProgram.id, // Use the matched program's ID
          specialization: matchedSpec, // Use the exact matched specialization
          semester: semester,
          year: year,
        });
      }

      // Show results
      if (errors.length > 0) {
        const errorSummary = errors.slice(0, 3).join('\n');
        const moreErrors = errors.length > 3 ? `\n... and ${errors.length - 3} more errors` : '';
        console.error('Student CSV import issues:\n' + errorSummary + moreErrors);
        toastError(
          `Student import completed with ${errors.length} issues. Check console for details.`,
        );
      }

      if (newStudents.length > 0) {
        onAddStudents(newStudents);
        if (errors.length === 0) {
          toastSuccess(`Successfully imported ${newStudents.length} students.`);
        }
      } else if (errors.length === 0) {
        toastInfo('No valid student data found in the file.');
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
    reader.onload = async (e) => {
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
        const [title, code, programName, specialization, semester, assignedFaculty] = parts.map(
          (p) => p?.trim() || '',
        );

        // Validate all required fields
        if (!title || !code || !programName || !specialization || !semester) {
          errors.push(
            `Row ${i + 1}: Missing required fields (Course_Title, Course_Code, Program_Name, Specialization, Semester are all required)`,
          );
          continue;
        }

        // Check for duplicate course by code (skip if already exists)
        const existingCourse = courses.find((c) => c.code.toLowerCase() === code.toLowerCase());
        if (existingCourse) {
          errors.push(`Row ${i + 1}: Course with code "${code}" already exists. Skipping.`);
          continue;
        }

        // Also check within current batch for duplicates
        const duplicateInBatch = newCourses.find(
          (c) => c.code.toLowerCase() === code.toLowerCase(),
        );
        if (duplicateInBatch) {
          errors.push(
            `Row ${i + 1}: Duplicate course code "${code}" found in import file. Skipping.`,
          );
          continue;
        }

        // Match program name with existing programs (case-insensitive)
        const matchedProgram = programs.find(
          (p) => p.name.toLowerCase() === programName.toLowerCase(),
        );

        if (!matchedProgram) {
          errors.push(
            `Row ${i + 1}: Program "${programName}" not found. Please add it first in Programs section.`,
          );
          continue;
        }

        // Match specialization with program's specializations (case-insensitive)
        const matchedSpec = matchedProgram.specializations.find(
          (s) => s.toLowerCase() === specialization.toLowerCase(),
        );

        if (!matchedSpec) {
          errors.push(
            `Row ${i + 1}: Specialization "${specialization}" not found in program "${matchedProgram.name}". Available: ${matchedProgram.specializations.join(', ')}`,
          );
          continue;
        }

        // Match faculty if provided (by name or email, case-insensitive)
        let matchedFacultyId = '';
        if (assignedFaculty) {
          const matchedFac = faculty.find(
            (f) =>
              f.name.toLowerCase() === assignedFaculty.toLowerCase() ||
              f.email.toLowerCase() === assignedFaculty.toLowerCase(),
          );
          if (matchedFac) {
            matchedFacultyId = matchedFac.id;
            facultyAssignmentNotes.push(`Row ${i + 1}: "${title}" assigned to ${matchedFac.name}`);
          } else {
            errors.push(
              `Row ${i + 1}: Faculty "${assignedFaculty}" not found. Course will be added without faculty assignment.`,
            );
          }
        }

        // Get default evaluation scheme from templates
        const defaultScheme = assessmentTemplates.map((t, idx) => ({
          id: `ec_${Date.now()}_${idx}`,
          name: t.name,
          maxMarks: t.defaultMaxScore,
          weightage: t.defaultWeightage,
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
          evaluationScheme: defaultScheme,
        });
      }

      // Show results
      if (errors.length > 0) {
        const errorSummary = errors.slice(0, 3).join('\n');
        const moreErrors = errors.length > 3 ? `\n... and ${errors.length - 3} more errors` : '';
        console.error('Course CSV import issues:\n' + errorSummary + moreErrors);
      }
      if (facultyAssignmentNotes.length > 0) {
        const _assignSummary = facultyAssignmentNotes.slice(0, 3).join('\n');
        const _moreAssignments =
          facultyAssignmentNotes.length > 3
            ? `\n... and ${facultyAssignmentNotes.length - 3} more assignments`
            : '';
      }

      if (newCourses.length > 0) {
        await onAddCourses(newCourses);
        toastSuccess(`Successfully imported ${newCourses.length} courses.`);
      } else if (errors.length === 0) {
        toastInfo('No valid course data found in the file.');
      } else {
        toastError('Course import completed with issues. Check console for details.');
      }
    };
    reader.readAsText(file);
    if (courseFileRef.current) courseFileRef.current.value = '';
  };

  const handleAddNewButtonClick = () => {
    if (activeTab === 'Programs') setShowModal('program');
    else if (activeTab === 'Faculty Roster') setShowModal('faculty');
    else if (activeTab === 'Course Mapping') setShowModal('course');
    else if (activeTab === 'Subject Assignment') setShowModal('course');
    else if (activeTab === 'Students') setShowModal('student');
  };

  // Safety guard — after all hooks
  if (!ENTITY_TABS.includes(activeTab)) return null;

  return (
    <>
      <div
        className={`rounded-glass-xl overflow-hidden border transition-colors ${isDarkMode ? 'bg-white/[0.08] border-white/10' : 'bg-white border-slate-200 shadow-md'}`}
      >
        <div
          className={`p-8 border-b flex flex-col gap-6 transition-colors ${isDarkMode ? 'border-white/10 bg-slate-950/40' : 'border-slate-100 bg-slate-50/50'}`}
        >
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
            <h3 className={`text-xl font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
              {activeTab}
            </h3>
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
                    className="bg-glass-violet text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wide transition-all hover:bg-glass-violet/80 border border-white/10"
                  >
                    Bulk Import (CSV)
                  </button>
                  <button
                    onClick={() => setShowModal('promote')}
                    className="bg-amber-500 text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wide transition-all duration-300 hover:bg-amber-400 hover:scale-105 hover:shadow-lg hover:shadow-amber-500/30 flex items-center gap-2"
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
                    className="bg-glass-violet text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wide transition-all duration-300 hover:bg-glass-violet/80 hover:scale-105 hover:shadow-lg hover:shadow-glass-violet/30 border border-white/10 flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-sm">upload_file</span>
                    Bulk Import (CSV)
                  </button>
                </>
              )}
              <button
                onClick={handleAddNewButtonClick}
                className="bg-glass-teal text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-wide transition-all duration-300 hover:scale-110 hover:shadow-xl hover:shadow-glass-teal/40 flex items-center gap-2 group"
              >
                <span className="material-symbols-outlined text-sm transition-transform duration-300 group-hover:rotate-90">
                  add
                </span>
                Add New
              </button>
            </div>
          </div>

          {activeTab === 'Subject Assignment' && (
            <div
              className={`flex flex-col md:flex-row flex-wrap items-center gap-6 p-6 rounded-[1.5rem] border transition-all ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
            >
              <div className="flex items-center gap-2 w-full md:w-auto">
                <span className="material-symbols-outlined text-slate-500">filter_list</span>
                <span className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                  Filters:
                </span>
              </div>

              <div className="flex-1 w-full min-w-[200px] relative">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Course Code / Title"
                  className={`w-full pl-11 pr-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/40 border-white/10 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                  value={filterCode}
                  onChange={(e) => setFilterCode(e.target.value)}
                />
              </div>

              <select
                className={`w-full md:w-auto min-w-[140px] px-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                value={filterSemester}
                onChange={(e) => setFilterSemester(e.target.value)}
              >
                <option value="" className={modalOptionClass}>
                  All Semesters
                </option>
                {[...new Set(courses.map((c) => c.semester))].sort().map((sem) => (
                  <option key={sem} value={sem} className={modalOptionClass}>
                    Semester {sem}
                  </option>
                ))}
              </select>

              <select
                className={`w-full md:w-auto min-w-[180px] px-4 py-2.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white focus:border-glass-teal' : 'bg-slate-50 border-slate-200 text-slate-900 focus:border-glass-teal'}`}
                value={filterFaculty}
                onChange={(e) => setFilterFaculty(e.target.value)}
              >
                <option value="" className={modalOptionClass}>
                  All Faculty
                </option>
                {faculty.map((f) => (
                  <option key={f.id} value={f.id} className={modalOptionClass}>
                    {f.name}
                  </option>
                ))}
              </select>

              {(filterCode || filterSemester || filterFaculty) && (
                <button
                  onClick={() => {
                    setFilterCode('');
                    setFilterSemester('');
                    setFilterFaculty('');
                  }}
                  className="text-glass-rose font-semibold text-[10px] uppercase tracking-wide px-4 py-2 rounded-lg hover:bg-glass-rose/10 transition-all w-full md:w-auto"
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
              <tr
                className={`text-[10px] font-black uppercase tracking-[0.3em] transition-colors ${isDarkMode ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
              >
                <th className="px-6 py-6 w-16">Sr. No.</th>
                <th className="px-10 py-6">Identity / Title</th>
                <th className="px-10 py-6">Details</th>
                <th className="px-10 py-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody
              className={`divide-y transition-colors ${isDarkMode ? 'divide-white/[0.05]' : 'divide-slate-100'}`}
            >
              {activeTab === 'Programs' &&
                programs.map((p, idx) => (
                  <tr
                    key={p.id}
                    className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}
                  >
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
                          <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">
                            edit
                          </span>
                        </button>
                        <button
                          onClick={() => handleDeleteProgram(p.id)}
                          className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {activeTab === 'Faculty Roster' &&
                faculty.map((f, idx) => (
                  <tr
                    key={f.id}
                    className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}
                  >
                    <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                    <td className="px-10 py-6">
                      <div className="flex items-center gap-4">
                        {renderFacultyAvatar(f, 'size-12', 'text-sm')}
                        <div>
                          <div className="font-bold">{f.name}</div>
                          <div className="text-[10px] opacity-60 uppercase tracking-wide">
                            {f.dept || 'Faculty'}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-10 py-6 opacity-70">{f.email}</td>
                    <td className="px-10 py-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleEditFaculty(f)}
                          className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                          title="Edit"
                        >
                          <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">
                            edit
                          </span>
                        </button>
                        <button
                          onClick={() => handleDeleteFaculty(f.id)}
                          className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                          title="Remove"
                        >
                          <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">
                            person_remove
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {activeTab === 'Course Mapping' &&
                viewCourses.map((c, idx) => (
                  <tr
                    key={c.id}
                    className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}
                  >
                    <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                    <td className="px-10 py-6">
                      <div className="font-bold">{c.title}</div>
                      <div className="text-[10px] opacity-60 uppercase tracking-wide">{c.code}</div>
                    </td>
                    <td className="px-10 py-6">
                      <div className="text-glass-teal text-[10px] uppercase font-bold">
                        Sem {c.semester} • {c.specialization}
                      </div>
                    </td>
                    <td className="px-10 py-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleEditCourse(c)}
                          className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                          title="Edit"
                        >
                          <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">
                            edit
                          </span>
                        </button>
                        <button
                          onClick={() => handleDeleteCourse(c.id)}
                          className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                          title="Delete"
                        >
                          <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">
                            delete
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              {activeTab === 'Subject Assignment' &&
                (filteredCourses.length > 0 ? (
                  filteredCourses.map((c, idx) => {
                    const fac = faculty.find((f) => f.id === c.facultyId);
                    return (
                      <tr
                        key={c.id}
                        className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}
                      >
                        <td className="px-6 py-6 font-bold text-slate-500">{idx + 1}</td>
                        <td className="px-10 py-6">
                          <div className="font-bold">{c.title}</div>
                          <div className="text-[10px] opacity-60 uppercase tracking-wide">
                            {c.code}
                          </div>
                        </td>
                        <td className="px-10 py-6">
                          <div className="flex flex-col gap-2">
                            <div className="flex items-center gap-3">
                              <div className="size-8 rounded-lg bg-glass-violet/20 flex items-center justify-center text-glass-violet">
                                <span className="material-symbols-outlined text-sm">person</span>
                              </div>
                              <span className="font-bold text-sm">
                                {fac ? fac.name : 'Unassigned'}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide">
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
                              <span className="material-symbols-outlined text-lg text-glass-violet transition-transform duration-300 group-hover:rotate-180">
                                swap_horiz
                              </span>
                            </button>
                            <button
                              onClick={() => handleDeleteCourse(c.id)}
                              className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                              title="Remove"
                            >
                              <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">
                                delete
                              </span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-10 py-16 text-center text-slate-500 font-bold italic"
                    >
                      No subjects found matching your filters.
                    </td>
                  </tr>
                ))}
              {activeTab === 'Students' &&
                (() => {
                  const grouped: Record<string, Record<string, Record<string, Student[]>>> = {};
                  filteredStudents.forEach((s) => {
                    const pName =
                      programs.find((p) => p.id === s.programId)?.name || 'Unassigned Program';
                    const spec = s.specialization || 'General';
                    const sem = `Semester ${s.semester}`;
                    if (!grouped[pName]) grouped[pName] = {};
                    if (!grouped[pName][spec]) grouped[pName][spec] = {};
                    if (!grouped[pName][spec][sem]) grouped[pName][spec][sem] = [];
                    grouped[pName][spec][sem].push(s);
                  });

                  return Object.entries(grouped)
                    .sort()
                    .map(([pName, specs]) => (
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
                              <span className="font-semibold uppercase tracking-wide text-sm text-primary">
                                {pName}
                              </span>
                              <span className="text-[10px] font-bold opacity-50">
                                (
                                {Object.values(specs).reduce(
                                  (acc, semObj) => acc + Object.values(semObj).flat().length,
                                  0,
                                )}{' '}
                                Students)
                              </span>
                            </div>
                          </td>
                        </tr>
                        {expandedGroups.has(pName) &&
                          Object.entries(specs)
                            .sort()
                            .map(([specName, semesters]) => (
                              <React.Fragment key={`${pName}-${specName}`}>
                                <tr
                                  onClick={() => toggleGroup(`${pName}-${specName}`)}
                                  className={`cursor-pointer transition-colors ${isDarkMode ? 'bg-white/5 hover:bg-white/10' : 'bg-slate-50 hover:bg-slate-100'}`}
                                >
                                  <td colSpan={4} className="px-10 py-3">
                                    <div className="flex items-center gap-3 pl-4">
                                      <span className="material-symbols-outlined text-glass-violet text-lg">
                                        {expandedGroups.has(`${pName}-${specName}`)
                                          ? 'expand_more'
                                          : 'chevron_right'}
                                      </span>
                                      <span className="font-bold uppercase tracking-wide text-xs text-glass-violet">
                                        {specName}
                                      </span>
                                    </div>
                                  </td>
                                </tr>
                                {expandedGroups.has(`${pName}-${specName}`) &&
                                  Object.entries(semesters)
                                    .sort()
                                    .map(([semName, semStudents]) => (
                                      <React.Fragment key={`${pName}-${specName}-${semName}`}>
                                        <tr
                                          onClick={() =>
                                            toggleGroup(`${pName}-${specName}-${semName}`)
                                          }
                                          className={`cursor-pointer transition-colors ${isDarkMode ? 'bg-white/[0.02] hover:bg-white/[0.05]' : 'bg-slate-50/30 hover:bg-slate-100/30'}`}
                                        >
                                          <td
                                            colSpan={4}
                                            className="px-14 py-2 border-b border-transparent"
                                          >
                                            <div className="flex items-center gap-3 pl-8">
                                              <span className="material-symbols-outlined text-glass-teal text-base">
                                                {expandedGroups.has(
                                                  `${pName}-${specName}-${semName}`,
                                                )
                                                  ? 'expand_more'
                                                  : 'chevron_right'}
                                              </span>
                                              <span className="font-bold text-[11px] uppercase tracking-wide text-glass-teal">
                                                {semName}
                                              </span>
                                            </div>
                                          </td>
                                        </tr>
                                        {expandedGroups.has(`${pName}-${specName}-${semName}`) &&
                                          semStudents
                                            .sort((a, b) => a.name.localeCompare(b.name))
                                            .map((s, idx) => (
                                              <tr
                                                key={s.id}
                                                className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}
                                              >
                                                <td className="px-6 py-6 font-bold text-slate-500 text-center w-20">
                                                  {idx + 1}
                                                </td>
                                                <td className="px-10 py-6">
                                                  <div className="flex items-center gap-4">
                                                    <div
                                                      className={`size-10 rounded-xl flex items-center justify-center font-bold text-sm ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}
                                                    >
                                                      {getInitials(s.name)}
                                                    </div>
                                                    <div className="font-bold">{s.name}</div>
                                                  </div>
                                                </td>
                                                <td className="px-10 py-6">
                                                  <div className="flex flex-col">
                                                    <span className="opacity-70 text-xs font-bold uppercase tracking-wide">
                                                      {s.prfId}
                                                    </span>
                                                    <span className="text-[9px] text-glass-teal font-semibold uppercase tracking-wide mt-1">
                                                      Session {s.year} • {pName}
                                                    </span>
                                                  </div>
                                                </td>
                                                <td className="px-10 py-6 text-right">
                                                  <div className="flex items-center justify-end gap-2">
                                                    <button
                                                      onClick={() => handleEditStudent(s)}
                                                      className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-teal/10 hover:bg-glass-teal/20 hover:shadow-glass-teal/20' : 'bg-teal-50 hover:bg-teal-100 hover:shadow-teal-200'}`}
                                                      title="Edit"
                                                    >
                                                      <span className="material-symbols-outlined text-lg text-glass-teal transition-transform duration-300 group-hover:rotate-12">
                                                        edit
                                                      </span>
                                                    </button>
                                                    <button
                                                      onClick={() => onDeleteStudent(s.id)}
                                                      className={`size-9 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 hover:shadow-lg group ${isDarkMode ? 'bg-glass-rose/10 hover:bg-glass-rose/20 hover:shadow-glass-rose/20' : 'bg-rose-50 hover:bg-rose-100 hover:shadow-rose-200'}`}
                                                      title="Remove"
                                                    >
                                                      <span className="material-symbols-outlined text-lg text-glass-rose transition-transform duration-300 group-hover:scale-110">
                                                        person_remove
                                                      </span>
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
                })()}
            </tbody>
          </table>

          {/* MOBILE/TABLET CARDS VIEW */}
          <div className="lg:hidden space-y-4 py-4 w-full px-4 overflow-hidden">
            {/* Programs */}
            {activeTab === 'Programs' &&
              programs.map((p, idx) => (
                <div
                  key={p.id}
                  className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <div className="flex justify-between items-start mb-4">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        #{idx + 1}
                      </span>
                      <h4
                        className={`font-black text-sm mt-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                      >
                        {p.name}
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold opacity-60 px-3 py-1 rounded-full bg-slate-500/10 whitespace-nowrap">
                      {p.totalSemesters} Sem
                    </span>
                  </div>
                  <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                    <button
                      onClick={() => handleEditProgram(p)}
                      className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteProgram(p.id)}
                      className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">delete</span> Delete
                    </button>
                  </div>
                </div>
              ))}

            {/* Faculty Roster */}
            {activeTab === 'Faculty Roster' &&
              faculty.map((f) => (
                <div
                  key={f.id}
                  className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <div className="flex gap-4 items-center mb-4">
                    {renderFacultyAvatar(f, 'size-10', 'text-lg')}
                    <div className="flex-1 min-w-0">
                      <h4
                        className={`font-black text-sm truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                      >
                        {f.name}
                      </h4>
                      <p className="text-[10px] opacity-60 truncate">{f.email}</p>
                      <p className="text-[9px] font-semibold uppercase tracking-wide text-glass-teal mt-1 truncate">
                        {f.dept || 'Faculty'}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                    <button
                      onClick={() => handleEditFaculty(f)}
                      className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteFaculty(f.id)}
                      className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">person_remove</span>{' '}
                      Remove
                    </button>
                  </div>
                </div>
              ))}

            {/* Course Mapping */}
            {activeTab === 'Course Mapping' &&
              viewCourses.map((c) => (
                <div
                  key={c.id}
                  className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <div className="flex justify-between items-start mb-4">
                    <div className="flex-1 min-w-0 pr-4">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-glass-teal">
                        {c.code}
                      </span>
                      <h4
                        className={`font-black text-sm mt-1 truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                      >
                        {c.title}
                      </h4>
                    </div>
                    <span className="text-[10px] font-bold opacity-60 px-3 py-1 rounded-full bg-slate-500/10 whitespace-nowrap">
                      Sem {c.semester}
                    </span>
                  </div>
                  <p className="text-[10px] font-bold opacity-60 mb-4 truncate">
                    {c.specialization}
                  </p>
                  <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                    <button
                      onClick={() => handleEditCourse(c)}
                      className="flex-1 py-3 rounded-xl bg-glass-teal/10 text-glass-teal font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span> Edit
                    </button>
                    <button
                      onClick={() => handleDeleteCourse(c.id)}
                      className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-sm">delete</span> Delete
                    </button>
                  </div>
                </div>
              ))}

            {/* Subject Assignment */}
            {activeTab === 'Subject Assignment' &&
              (filteredCourses.length > 0 ? (
                filteredCourses.map((c) => {
                  const fac = faculty.find((f) => f.id === c.facultyId);
                  return (
                    <div
                      key={c.id}
                      className={`p-5 rounded-[2rem] border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
                    >
                      <div className="mb-4 pr-10">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-glass-violet break-words">
                          {c.code} • Sem {c.semester}
                        </span>
                        <h4
                          className={`font-black text-xl mt-1 leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          {c.title}
                        </h4>
                      </div>
                      <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-500/5 mb-4 border border-slate-500/10">
                        <div className="size-8 rounded-lg min-w-8 bg-glass-violet/20 flex items-center justify-center text-glass-violet">
                          <span className="material-symbols-outlined text-sm">person</span>
                        </div>
                        <span
                          className={`font-bold text-xs truncate ${isDarkMode ? 'text-white' : 'text-slate-700'}`}
                        >
                          {fac ? fac.name : 'Unassigned'}
                        </span>
                      </div>
                      <div className="flex justify-end gap-2 pt-4 border-t border-slate-500/10">
                        <button
                          onClick={() => handleEditCourse(c)}
                          className="flex-1 py-3 rounded-xl bg-glass-violet/10 text-glass-violet font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-sm">swap_horiz</span>{' '}
                          Reassign
                        </button>
                        <button
                          onClick={() => handleDeleteCourse(c.id)}
                          className="flex-1 py-3 rounded-xl bg-glass-rose/10 text-glass-rose font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-2"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span> Remove
                        </button>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="p-8 text-center text-slate-500 font-bold italic border rounded-2xl border-dashed">
                  No subjects found matching your filters.
                </div>
              ))}

            {/* Students */}
            {activeTab === 'Students' &&
              (() => {
                const grouped: Record<string, Record<string, Record<string, Student[]>>> = {};
                filteredStudents.forEach((s) => {
                  const pName =
                    programs.find((p) => p.id === s.programId)?.name || 'Unassigned Program';
                  const spec = s.specialization || 'General';
                  const sem = `Semester ${s.semester}`;
                  if (!grouped[pName]) grouped[pName] = {};
                  if (!grouped[pName][spec]) grouped[pName][spec] = {};
                  if (!grouped[pName][spec][sem]) grouped[pName][spec][sem] = [];
                  grouped[pName][spec][sem].push(s);
                });

                return (
                  <div className="space-y-3">
                    {Object.entries(grouped)
                      .sort()
                      .map(([pName, specs]) => (
                        <div
                          key={pName}
                          className={`rounded-2xl border overflow-hidden ${isDarkMode ? 'border-white/10 bg-primary/5' : 'border-slate-200 bg-slate-100/50'}`}
                        >
                          {/* Program header */}
                          <button
                            onClick={() => toggleGroup(pName)}
                            className="w-full flex items-center gap-3 px-4 py-3 text-left"
                          >
                            <span className="material-symbols-outlined text-primary text-lg">
                              {expandedGroups.has(pName) ? 'expand_more' : 'chevron_right'}
                            </span>
                            <span className="font-semibold uppercase tracking-wide text-sm text-primary flex-1 truncate">
                              {pName}
                            </span>
                            <span className="text-[10px] font-bold opacity-50 shrink-0">
                              (
                              {Object.values(specs).reduce(
                                (acc, semObj) => acc + Object.values(semObj).flat().length,
                                0,
                              )}{' '}
                              Students)
                            </span>
                          </button>

                          {expandedGroups.has(pName) &&
                            Object.entries(specs)
                              .sort()
                              .map(([specName, semesters]) => (
                                <div
                                  key={specName}
                                  className={`mx-3 mb-2 rounded-xl border overflow-hidden ${isDarkMode ? 'border-white/5 bg-white/5' : 'border-slate-200 bg-white'}`}
                                >
                                  {/* Specialization header */}
                                  <button
                                    onClick={() => toggleGroup(`${pName}-${specName}`)}
                                    className="w-full flex items-center gap-2 px-3 py-2 text-left"
                                  >
                                    <span className="material-symbols-outlined text-glass-violet text-base">
                                      {expandedGroups.has(`${pName}-${specName}`)
                                        ? 'expand_more'
                                        : 'chevron_right'}
                                    </span>
                                    <span className="font-bold uppercase tracking-wide text-xs text-glass-violet flex-1 truncate">
                                      {specName}
                                    </span>
                                  </button>

                                  {expandedGroups.has(`${pName}-${specName}`) &&
                                    Object.entries(semesters)
                                      .sort()
                                      .map(([semName, semStudents]) => (
                                        <div key={semName} className="px-2 pb-2">
                                          {/* Semester header */}
                                          <button
                                            onClick={() =>
                                              toggleGroup(`${pName}-${specName}-${semName}`)
                                            }
                                            className="w-full flex items-center gap-2 px-2 py-1.5 text-left"
                                          >
                                            <span className="material-symbols-outlined text-glass-teal text-sm">
                                              {expandedGroups.has(`${pName}-${specName}-${semName}`)
                                                ? 'expand_more'
                                                : 'chevron_right'}
                                            </span>
                                            <span className="font-bold text-[11px] uppercase tracking-wide text-glass-teal">
                                              {semName}
                                            </span>
                                          </button>

                                          {expandedGroups.has(
                                            `${pName}-${specName}-${semName}`,
                                          ) && (
                                            <div className="space-y-2 pt-1">
                                              {semStudents
                                                .sort((a, b) => a.name.localeCompare(b.name))
                                                .map((s, idx) => (
                                                  <div
                                                    key={s.id}
                                                    className={`p-3 rounded-xl border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}
                                                  >
                                                    <div className="flex items-center gap-3 mb-3">
                                                      <div
                                                        className={`size-9 rounded-xl flex items-center justify-center font-bold text-sm shrink-0 ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}
                                                      >
                                                        {getInitials(s.name)}
                                                      </div>
                                                      <div className="flex-1 min-w-0">
                                                        <p
                                                          className={`font-black text-sm truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                                        >
                                                          {idx + 1}. {s.name}
                                                        </p>
                                                        <p className="text-[10px] opacity-60 font-bold uppercase tracking-wide truncate">
                                                          {s.prfId}
                                                        </p>
                                                      </div>
                                                    </div>
                                                    <div className="flex gap-2 pt-2 border-t border-slate-500/10">
                                                      <button
                                                        onClick={() => handleEditStudent(s)}
                                                        className="flex-1 py-2 rounded-lg bg-glass-teal/10 text-glass-teal font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-1.5"
                                                      >
                                                        <span className="material-symbols-outlined text-sm">
                                                          edit
                                                        </span>{' '}
                                                        Edit
                                                      </button>
                                                      <button
                                                        onClick={() => handleDeleteStudent(s.id)}
                                                        className="flex-1 py-2 rounded-lg bg-glass-rose/10 text-glass-rose font-semibold text-[10px] uppercase tracking-wide flex justify-center items-center gap-1.5"
                                                      >
                                                        <span className="material-symbols-outlined text-sm">
                                                          person_remove
                                                        </span>{' '}
                                                        Remove
                                                      </button>
                                                    </div>
                                                  </div>
                                                ))}
                                            </div>
                                          )}
                                        </div>
                                      ))}
                                </div>
                              ))}
                        </div>
                      ))}
                  </div>
                );
              })()}
          </div>
        </div>
      </div>

      {/* Modal Rendering Engine */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-slate-950/40 overflow-y-auto">
          <div
            className={`w-full max-w-lg rounded-[2.5rem] shadow-2xl p-10 border animate-in zoom-in-95 duration-200 my-auto ${isDarkMode ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-100'}`}
          >
            <div className="flex justify-between items-center mb-10">
              <h3 className="text-2xl font-black uppercase tracking-tight">
                {editId ? 'Modify' : 'Create'} Entry
              </h3>
              <button onClick={resetForms} className="material-symbols-outlined text-slate-400">
                close
              </button>
            </div>

            {showModal === 'program' && (
              <div className="space-y-6">
                <input
                  className={modalFieldClass}
                  placeholder="Program Name"
                  value={progForm.name}
                  onChange={(e) => setProgForm({ ...progForm, name: e.target.value })}
                  autoComplete="organization"
                />
                <input
                  className={modalFieldClass}
                  placeholder="Semesters (e.g. 8)"
                  type="number"
                  value={progForm.semesters}
                  onChange={(e) => setProgForm({ ...progForm, semesters: e.target.value })}
                  autoComplete="off"
                />
                <textarea
                  className={modalFieldClass}
                  placeholder="Specializations (Comma separated)"
                  value={progForm.specs}
                  onChange={(e) => setProgForm({ ...progForm, specs: e.target.value })}
                  autoComplete="off"
                />
                <button
                  onClick={handleSaveProgram}
                  className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl shadow-glass-teal/20 hover:scale-[1.02] hover:shadow-2xl transition-all"
                >
                  Finalize Program
                </button>
              </div>
            )}

            {showModal === 'faculty' && (
              <div className="space-y-6">
                <input
                  ref={facultyPhotoInputRef}
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp"
                  className="hidden"
                  onChange={handleFacultyPhotoChange}
                />
                <div className="flex items-center gap-4 rounded-2xl border border-white/10 p-4">
                  {facForm.photoUrl ? (
                    <img
                      src={facForm.photoUrl}
                      alt="Faculty preview"
                      className="size-20 rounded-2xl object-cover"
                    />
                  ) : (
                    <div
                      className={`size-20 rounded-2xl flex items-center justify-center font-black text-xl ${
                        isDarkMode
                          ? 'bg-glass-teal/20 text-glass-teal'
                          : 'bg-teal-100 text-teal-700'
                      }`}
                    >
                      {getInitials(facForm.name || 'Faculty')}
                    </div>
                  )}
                  <div className="flex-1 space-y-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                        Display Picture
                      </p>
                      <p className={`text-xs ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                        Admin-managed only. Accepted: PNG, JPG, JPEG, WEBP. Stored as a compressed
                        image.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => facultyPhotoInputRef.current?.click()}
                        disabled={isProcessingFacultyPhoto}
                        className="rounded-xl border border-glass-teal/30 bg-glass-teal/10 px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-glass-teal disabled:opacity-50"
                      >
                        {facForm.photoUrl ? 'Replace Photo' : 'Upload Photo'}
                      </button>
                      {facForm.photoUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            setFacForm((prev) => ({ ...prev, photoUrl: '' }));
                            setFacultyPhotoError('');
                          }}
                          className="rounded-xl border border-glass-rose/30 bg-glass-rose/10 px-4 py-2 text-[10px] font-bold uppercase tracking-wide text-glass-rose"
                        >
                          Remove Photo
                        </button>
                      )}
                    </div>
                    {facultyPhotoError && (
                      <p className="text-[10px] font-semibold text-glass-rose">
                        {facultyPhotoError}
                      </p>
                    )}
                  </div>
                </div>
                <input
                  className={modalFieldClass}
                  placeholder="Full Name"
                  value={facForm.name}
                  onChange={(e) => setFacForm({ ...facForm, name: e.target.value })}
                  autoComplete="name"
                />
                <input
                  className={modalFieldClass}
                  placeholder="Email Address"
                  type="email"
                  value={facForm.email}
                  onChange={(e) => setFacForm({ ...facForm, email: e.target.value })}
                  autoComplete="email"
                />
                <select
                  className={modalSelectClass}
                  value={facForm.dept}
                  onChange={(e) => setFacForm({ ...facForm, dept: e.target.value })}
                >
                  <option value="" className={modalOptionClass}>
                    Select Department
                  </option>
                  {facForm.dept && !facultyDepartmentOptions.includes(facForm.dept) && (
                    <option value={facForm.dept} className={modalOptionClass}>
                      {facForm.dept}
                    </option>
                  )}
                  {facultyDepartmentOptions.map((department) => (
                    <option key={department} value={department} className={modalOptionClass}>
                      {department}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleSaveFaculty}
                  className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl shadow-glass-teal/20 hover:scale-[1.02] hover:shadow-2xl transition-all"
                >
                  Finalize Faculty
                </button>
              </div>
            )}

            {showModal === 'course' && (
              <div className="space-y-6">
                {activeTab === 'Subject Assignment' ? (
                  <div className="space-y-4">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                      Select Course from Mapping
                    </label>
                    <select
                      className={modalSelectClass}
                      value={editId || ''}
                      onChange={(e) => {
                        const c = courses.find((item) => item.id === e.target.value);
                        if (c) {
                          setEditId(c.id);
                          setCourseForm({
                            title: c.title,
                            code: c.code,
                            programId: c.programId,
                            spec: c.specialization,
                            sem: c.semester,
                            facId: c.facultyId,
                            ciaMaxMarks: c.ciaMaxMarks ? c.ciaMaxMarks.toString() : '40',
                          });
                        }
                      }}
                    >
                      <option value="" className={modalOptionClass}>
                        Choose Course
                      </option>
                      {courses.map((c) => (
                        <option key={c.id} value={c.id} className={modalOptionClass}>
                          {c.code} - {c.title}
                        </option>
                      ))}
                    </select>

                    {editId && (
                      <div className="p-4 rounded-xl bg-glass-teal/5 border border-glass-teal/20">
                        <p className="text-[10px] font-semibold text-glass-teal uppercase tracking-wide mb-1">
                          Subject Info
                        </p>
                        <p className="font-bold text-sm text-slate-500">
                          {courseForm.code} • {courseForm.title}
                        </p>
                      </div>
                    )}

                    <select
                      className={modalSelectClass}
                      value={courseForm.facId}
                      onChange={(e) => setCourseForm({ ...courseForm, facId: e.target.value })}
                    >
                      <option value="" className={modalOptionClass}>
                        Assign Faculty
                      </option>
                      {faculty.map((f) => (
                        <option key={f.id} value={f.id} className={modalOptionClass}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <>
                    <input
                      className={modalFieldClass}
                      placeholder="Course Title"
                      value={courseForm.title}
                      onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                    />
                    <input
                      className={modalFieldClass}
                      placeholder="Course Code"
                      value={courseForm.code}
                      onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })}
                    />
                    <select
                      className={modalSelectClass}
                      value={courseForm.programId}
                      onChange={(e) => {
                        const programId = e.target.value;
                        const program = programs.find((item) => item.id === programId);
                        const nextSemesterOptions = program
                          ? Array.from({ length: program.totalSemesters }, (_, index) =>
                              (index + 1).toString(),
                            )
                          : [];
                        setCourseForm((prev) => ({
                          ...prev,
                          programId,
                          spec:
                            prev.spec && program?.specializations.includes(prev.spec)
                              ? prev.spec
                              : '',
                          sem: nextSemesterOptions.includes(prev.sem) ? prev.sem : '1',
                        }));
                      }}
                    >
                      <option value="" className={modalOptionClass}>
                        Select Program
                      </option>
                      {programs.map((p) => (
                        <option key={p.id} value={p.id} className={modalOptionClass}>
                          {p.name}
                        </option>
                      ))}
                    </select>

                    {courseForm.programId && (
                      <select
                        className={modalSelectClass}
                        value={courseForm.spec}
                        onChange={(e) => setCourseForm({ ...courseForm, spec: e.target.value })}
                      >
                        <option value="" className={modalOptionClass}>
                          Select Specialization
                        </option>
                        {programs
                          .find((p) => p.id === courseForm.programId)
                          ?.specializations.map((s) => (
                            <option key={s} value={s} className={modalOptionClass}>
                              {s}
                            </option>
                          ))}
                      </select>
                    )}

                    <select
                      className={modalSelectClass}
                      value={courseForm.sem}
                      onChange={(e) => setCourseForm({ ...courseForm, sem: e.target.value })}
                      disabled={!selectedCourseProgram}
                    >
                      <option value="" className={modalOptionClass}>
                        {selectedCourseProgram ? 'Select Semester' : 'Select Program First'}
                      </option>
                      {courseSemesterOptions.map((semester) => (
                        <option key={semester} value={semester} className={modalOptionClass}>
                          Semester {semester}
                        </option>
                      ))}
                    </select>
                    <div className="space-y-2">
                      <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                        Subject CIA Max Marks
                      </label>
                      <input
                        className={modalFieldClass}
                        type="number"
                        value={courseForm.ciaMaxMarks}
                        onChange={(e) =>
                          setCourseForm({ ...courseForm, ciaMaxMarks: e.target.value })
                        }
                      />
                    </div>
                  </>
                )}

                <button
                  onClick={handleSaveCourse}
                  className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl shadow-glass-teal/20"
                >
                  {activeTab === 'Subject Assignment' ? 'Update Assignment' : 'Finalize Course'}
                </button>
              </div>
            )}

            {showModal === 'student' && (
              <div className="space-y-6">
                <input
                  className={modalFieldClass}
                  placeholder="Student Full Name"
                  value={studentForm.name}
                  onChange={(e) => setStudentForm({ ...studentForm, name: e.target.value })}
                  autoComplete="name"
                />
                <input
                  className={modalFieldClass}
                  placeholder="PRF ID (Enrollment No.)"
                  value={studentForm.prf}
                  onChange={(e) => setStudentForm({ ...studentForm, prf: e.target.value })}
                  autoComplete="off"
                />

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                      Year / Session
                    </label>
                    <select
                      className={modalSelectClass}
                      value={studentForm.year}
                      onChange={(e) => setStudentForm({ ...studentForm, year: e.target.value })}
                    >
                      <option value="" className={modalOptionClass}>
                        Select Session
                      </option>
                      {generateAcademicSessionRange(settings?.academicSession).map((label) => (
                        <option key={label} value={label} className={modalOptionClass}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                      Semester
                    </label>
                    <select
                      className={modalSelectClass}
                      value={studentForm.sem}
                      onChange={(e) => setStudentForm({ ...studentForm, sem: e.target.value })}
                      disabled={!selectedStudentProgram}
                    >
                      <option value="" className={modalOptionClass}>
                        {selectedStudentProgram ? 'Select Semester' : 'Select Program First'}
                      </option>
                      {studentSemesterOptions.map((semester) => (
                        <option key={semester} value={semester} className={modalOptionClass}>
                          Semester {semester}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <select
                  className={modalSelectClass}
                  value={studentForm.programId}
                  onChange={(e) => {
                    const programId = e.target.value;
                    const program = programs.find((item) => item.id === programId);
                    const nextSemesterOptions = program
                      ? Array.from({ length: program.totalSemesters }, (_, index) =>
                          (index + 1).toString(),
                        )
                      : [];
                    setStudentForm((prev) => ({
                      ...prev,
                      programId,
                      spec:
                        prev.spec && program?.specializations.includes(prev.spec) ? prev.spec : '',
                      sem: nextSemesterOptions.includes(prev.sem) ? prev.sem : '1',
                    }));
                  }}
                >
                  <option value="" className={modalOptionClass}>
                    Select Program
                  </option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id} className={modalOptionClass}>
                      {p.name}
                    </option>
                  ))}
                </select>

                {studentForm.programId && (
                  <select
                    className={modalSelectClass}
                    value={studentForm.spec}
                    onChange={(e) => setStudentForm({ ...studentForm, spec: e.target.value })}
                  >
                    <option value="" className={modalOptionClass}>
                      Select Specialization
                    </option>
                    {programs
                      .find((p) => p.id === studentForm.programId)
                      ?.specializations.map((s) => (
                        <option key={s} value={s} className={modalOptionClass}>
                          {s}
                        </option>
                      ))}
                  </select>
                )}

                <button
                  onClick={handleSaveStudent}
                  className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl shadow-glass-teal/20"
                >
                  Finalize Student
                </button>
              </div>
            )}

            {showModal === 'promote' && (
              <div className="space-y-6">
                <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20">
                  <div className="flex items-center gap-3 text-amber-500">
                    <span className="material-symbols-outlined">info</span>
                    <p className="text-xs font-bold">
                      Select a semester to promote all students to the next semester. You can
                      exclude specific students from promotion.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                    Select Current Semester
                  </label>
                  <select
                    className={modalSelectClass}
                    value={promotionSemester}
                    onChange={(e) => {
                      setPromotionSemester(e.target.value);
                      setPromotionExceptions([]);
                    }}
                  >
                    <option value="" className={modalOptionClass}>
                      Choose Semester
                    </option>
                    {[...new Set(filteredStudents.map((s) => s.semester))]
                      .sort((a: string, b: string) => parseInt(a) - parseInt(b))
                      .map((sem: string) => (
                        <option key={sem} value={sem} className={modalOptionClass}>
                          Semester {sem} ({getStudentsInSemester(sem).length} students)
                        </option>
                      ))}
                  </select>
                </div>

                {promotionSemester && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide">
                        Students in Semester {promotionSemester}
                      </label>
                      <span className="text-xs font-bold text-glass-teal">
                        {getStudentsInSemester(promotionSemester).length -
                          promotionExceptions.length}{' '}
                        will be promoted
                      </span>
                    </div>
                    <div className="max-h-60 overflow-y-auto space-y-2 p-4 rounded-xl bg-slate-500/5 border border-white/10">
                      {getStudentsInSemester(promotionSemester).map((s) => (
                        <div
                          key={s.id}
                          onClick={() => togglePromotionException(s.id)}
                          className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${
                            promotionExceptions.includes(s.id)
                              ? 'bg-glass-rose/10 border border-glass-rose/30'
                              : 'bg-glass-teal/5 border border-glass-teal/20 hover:bg-glass-teal/10'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div
                              className={`size-8 rounded-lg flex items-center justify-center font-bold text-xs ${isDarkMode ? 'bg-glass-violet/20 text-glass-violet' : 'bg-violet-100 text-violet-600'}`}
                            >
                              {getInitials(s.name)}
                            </div>
                            <div>
                              <p className="text-sm font-bold">{s.name}</p>
                              <p className="text-[10px] text-slate-500 font-bold">{s.prfId}</p>
                            </div>
                          </div>
                          {promotionExceptions.includes(s.id) ? (
                            <span className="text-glass-rose text-[10px] font-black uppercase flex items-center gap-1">
                              <span className="material-symbols-outlined text-sm">block</span>{' '}
                              Excluded
                            </span>
                          ) : (
                            <span className="text-glass-teal text-[10px] font-black uppercase flex items-center gap-1">
                              <span className="material-symbols-outlined text-sm">
                                check_circle
                              </span>{' '}
                              Will Promote
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                    <p className="text-[10px] text-slate-500 font-bold text-center">
                      Click on a student to toggle their promotion status
                    </p>
                  </div>
                )}

                <button
                  onClick={handlePromoteStudents}
                  disabled={
                    !promotionSemester ||
                    getStudentsInSemester(promotionSemester).length === promotionExceptions.length
                  }
                  className="w-full bg-amber-500 text-slate-900 py-5 rounded-2xl font-semibold text-xs uppercase tracking-wide shadow-xl shadow-amber-500/20 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-amber-400 transition-all"
                >
                  Promote to Semester {promotionSemester ? parseInt(promotionSemester) + 1 : '...'}
                </button>

                <div className="pt-4 border-t border-white/10">
                  <p className="text-[10px] font-semibold uppercase text-slate-500 tracking-wide mb-3 text-center">
                    Individual Exceptions
                  </p>
                  <div className="relative">
                    <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">
                      person_search
                    </span>
                    <input
                      type="text"
                      placeholder="Search Student by Name / PRF to Exclude"
                      className="w-full bg-slate-500/5 border border-white/10 rounded-xl pl-10 pr-4 py-3 outline-none text-xs font-bold"
                      onChange={(e) => {
                        const term = e.target.value.toLowerCase();
                        if (term.length > 2) {
                          const match = students.find(
                            (s) =>
                              s.name.toLowerCase().includes(term) ||
                              s.prfId.toLowerCase().includes(term),
                          );
                          if (match && !promotionExceptions.includes(match.id)) {
                            // Add to exceptions with a visual cue if needed
                            // For now, we'll just allow clicking them in the list if they match the semester.
                            // If they don't match the semester, the user can search them here.
                          }
                        }
                      }}
                    />
                  </div>
                  <p className="text-[9px] text-slate-500 text-center mt-2 italic">
                    Students in the list above are automatically toggled. Search is for filtering
                    the list.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};

export default EntityManagementTab;
