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
import { escapeHtml, sanitizeUrl } from '../utils/sanitize';
import { useAppContext } from '../context/AppContext';
import OversightTab from '../components/admin/OversightTab';
import SettingsTab from '../components/admin/SettingsTab';
import DataDownloadsTab from '../components/admin/DataDownloadsTab';
import EntityManagementTab from '../components/admin/EntityManagementTab';

interface AdminPortalProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const AdminPortal: React.FC<AdminPortalProps> = ({
  isDarkMode, onToggleTheme
}) => {
  const {
    user, settings, programs, faculty, courses, students, 
    assessmentTemplates, assessments, submissionsMap: submissions, 
    questionsMap: questions, marksMap: marks,
    logout: onLogout, updateSettings: onUpdateSettings, 
    updateAdminPassword: onUpdateAdminPassword, addProgram: onAddProgram, 
    updateProgram: onUpdateProgram, deleteProgram: onDeleteProgram, 
    addFaculty: onAddFaculty, updateFaculty: onUpdateFaculty, 
    deleteFaculty: onDeleteFaculty, addCourse: onAddCourse, 
    updateCourse: onUpdateCourse, deleteCourse: onDeleteCourse, 
    addStudents: onAddStudents, updateStudent: onUpdateStudent, 
    deleteStudent: onDeleteStudent, addTemplate: onAddTemplate, 
    deleteTemplate: onDeleteTemplate,
    isLoading: isSettingsLoading,
    updateMarks: onUpdateMarks
  } = useAppContext();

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
            {/* Session-aware Semester Switch â€” hidden on mobile, shown on desktop */}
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
            {/* Mobile semester filter â€” compact icon button */}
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
            <OversightTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
          )}

          {activeTab === 'Settings' && (
            <SettingsTab isDarkMode={isDarkMode} />
          )}

          {activeTab === 'Data Downloads' && (
            <DataDownloadsTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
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
          {["Programs", "Faculty Roster", "Course Mapping", "Subject Assignment", "Students"].includes(activeTab) && (
            <EntityManagementTab activeTab={activeTab} isDarkMode={isDarkMode} />
          )}
export default AdminPortal;
