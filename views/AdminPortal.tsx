
import React, { useState, useRef, useEffect } from 'react';
import { Course, Faculty, Program, Student, UniversitySettings, User, AssessmentTemplate, EvaluationComponent } from '../types';

interface AdminPortalProps {
  user: User;
  settings: UniversitySettings;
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
}

const AdminPortal: React.FC<AdminPortalProps> = ({ 
  user, settings, programs, faculty, courses, students, assessmentTemplates, isDarkMode, onToggleTheme, onLogout, onUpdateSettings, onUpdateAdminPassword,
  onAddProgram, onUpdateProgram, onDeleteProgram, onAddFaculty, onUpdateFaculty, onDeleteFaculty, 
  onAddCourse, onUpdateCourse, onDeleteCourse, onAddStudents, onUpdateStudent, onDeleteStudent,
  onAddTemplate, onDeleteTemplate
}) => {
  const [activeTab, setActiveTab] = useState('Oversight');
  const [showModal, setShowModal] = useState<'program' | 'faculty' | 'course' | 'student' | 'template' | 'scheme' | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  
  // Filter States for Subject Assignment
  const [filterCode, setFilterCode] = useState('');
  const [filterSemester, setFilterSemester] = useState('');
  const [filterFaculty, setFilterFaculty] = useState('');

  const [localSettings, setLocalSettings] = useState<UniversitySettings>(settings);
  const [newAdminPin, setNewAdminPin] = useState('');
  
  const studentFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLocalSettings(settings);
  }, [settings]);

  const [progForm, setProgForm] = useState({ name: '', semesters: '8', specs: '' });
  const [facForm, setFacForm] = useState({ name: '', email: '', dept: '' });
  const [courseForm, setCourseForm] = useState({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '' });
  const [studentForm, setStudentForm] = useState({ name: '', prf: '', programId: '', spec: '', sem: '1', year: new Date().getFullYear().toString() });

  const resetForms = () => {
    setProgForm({ name: '', semesters: '8', specs: '' });
    setFacForm({ name: '', email: '', dept: '' });
    setCourseForm({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '' });
    setStudentForm({ name: '', prf: '', programId: '', spec: '', sem: '1', year: new Date().getFullYear().toString() });
    setShowModal(null);
    setEditId(null);
    setSelectedCourse(null);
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
    setCourseForm({ title: c.title, code: c.code, programId: c.programId, spec: c.specialization, sem: c.semester, facId: c.facultyId });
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
    
    const defaultScheme = assessmentTemplates.map((t, idx) => ({
      id: `ec_${Date.now()}_${idx}`,
      name: t.name,
      maxMarks: t.defaultMaxScore,
      weightage: t.defaultWeightage
    }));

    // If it's Subject Assignment, we update faculty. If it's Course Mapping, we DO NOT assign faculty (facId = '').
    // BUT if editing an existing course from Course Mapping, we preserve its facultyId if it exists.
    let finalFacId = activeTab === 'Subject Assignment' ? (courseForm.facId || '') : '';
    if (editId && activeTab === 'Course Mapping') {
        finalFacId = existing?.facultyId || '';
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
      evaluationScheme: existing ? existing.evaluationScheme : defaultScheme
    };
    
    if (editId) onUpdateCourse(data);
    else onAddCourse(data);
    resetForms();
  };

  const handleSaveStudent = () => {
    if (!studentForm.name || !studentForm.prf) return;
    const data: Student = {
      id: editId || `s_${Date.now()}`,
      name: studentForm.name,
      prfId: studentForm.prf,
      password: studentForm.prf,
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${studentForm.name}`,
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
      
      // Skip header: Name, PRF_ID, Program_ID, Specialization, Semester, Year
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const [name, prfId, programId, specialization, semester, year] = line.split(',');
        if (name && prfId) {
          newStudents.push({
            id: `s_bulk_${Date.now()}_${i}`,
            name: name.trim(),
            prfId: prfId.trim(),
            password: prfId.trim(),
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name.trim()}`,
            programId: programId?.trim() || '',
            specialization: specialization?.trim() || '',
            semester: semester?.trim() || '1',
            year: year?.trim() || new Date().getFullYear().toString()
          });
        }
      }
      if (newStudents.length > 0) {
        onAddStudents(newStudents);
        alert(`Successfully imported ${newStudents.length} students.`);
      }
    };
    reader.readAsText(file);
    if (studentFileRef.current) studentFileRef.current.value = '';
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLocalSettings({...localSettings, logoUrl: reader.result as string});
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
    { label: 'Settings', icon: 'settings' }
  ];

  const filteredCourses = courses.filter(c => {
    const matchesCode = c.code.toLowerCase().includes(filterCode.toLowerCase()) || 
                      c.title.toLowerCase().includes(filterCode.toLowerCase());
    const matchesSem = filterSemester === '' || c.semester === filterSemester;
    const matchesFac = filterFaculty === '' || c.facultyId === filterFaculty;
    return matchesCode && matchesSem && matchesFac;
  });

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
              className={`admin-nav-item flex items-center gap-4 px-6 py-4 rounded-xl cursor-pointer transition-all duration-300 mb-1 font-bold text-sm ${
                activeTab === item.label 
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
              <button onClick={onLogout} className="flex items-center justify-center py-3 rounded-xl bg-glass-rose/10 text-glass-rose hover:bg-glass-rose/20 transition-all border border-glass-rose/20">
                 <span className="material-symbols-outlined text-sm">logout</span>
              </button>
           </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto relative">
        <header className={`h-24 flex items-center justify-between px-6 lg:px-12 sticky top-0 z-40 backdrop-blur-3xl border-b transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark/60 border-white/5' : 'bg-white/60 border-slate-200 shadow-sm'}`}>
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors"
            >
              <span className="material-symbols-outlined">menu</span>
            </button>
            <div className="flex flex-col">
              <h2 className={`text-xl lg:text-2xl font-bold tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeTab}</h2>
              <div className="flex items-center gap-2 mt-1">
                <span className="size-2 rounded-full bg-glass-teal animate-pulse"></span>
                <p className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>{settings.name}</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-4">
             <img src={settings.logoUrl} className={`size-10 object-contain rounded-lg p-1 ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`} />
          </div>
        </header>

        <div className="p-6 lg:p-12 space-y-12 max-w-[1700px] mx-auto w-full">
          {activeTab === 'Oversight' && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-8">
              {[
                { label: 'Enrolled Students', value: students.length, icon: 'school', color: 'glass-teal' },
                { label: 'Active Faculty', value: faculty.length, icon: 'work_history', color: 'glass-violet' },
                { label: 'Courses Mapped', value: courses.length, icon: 'hub', color: 'glass-rose' },
                { label: 'Departments', value: programs.length, icon: 'verified', color: 'primary' }
              ].map(stat => (
                <div key={stat.label} className={`p-8 rounded-glass-xl group transition-all duration-300 border ${isDarkMode ? 'bg-white/[0.08] border-white/[0.12] hover:bg-white/[0.12] hover:border-white/20' : 'bg-white border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300'} hover:-translate-y-1`}>
                  <div className={`flex items-center justify-center rounded-2xl bg-${stat.color}/20 size-14 text-${stat.color} border border-${stat.color}/20 mb-8`}>
                    <span className="material-symbols-outlined text-3xl">{stat.icon}</span>
                  </div>
                  <p className={`text-[10px] font-bold uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>{stat.label}</p>
                  <h3 className={`text-4xl font-extrabold mt-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{stat.value}</h3>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'Settings' && (
            <div className={`p-10 rounded-glass-xl space-y-12 border ${isDarkMode ? 'bg-white/[0.08] border-white/[0.12]' : 'bg-white border-slate-200 shadow-md'}`}>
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
                       <img src={localSettings.logoUrl} className={`w-20 h-20 rounded-xl p-2 border object-contain bg-transparent ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`} />
                       <div className="flex-1">
                          <input type="file" accept="image/*" onChange={handleLogoUpload} className={`w-full text-xs font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`} />
                          <p className="text-[10px] text-slate-500 mt-2 font-bold uppercase tracking-wider">Recommended: Transparent PNG/SVG</p>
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
                    <input className={`w-full border rounded-xl px-4 py-3 font-bold ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} value={localSettings.name} onChange={(e) => setLocalSettings({...localSettings, name: e.target.value})} />
                  </div>
                  <div className="space-y-4">
                    <label className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Support Contact</label>
                    <input className={`w-full border rounded-xl px-4 py-3 ${isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`} value={localSettings.supportEmail || ''} onChange={(e) => setLocalSettings({...localSettings, supportEmail: e.target.value})} />
                  </div>
               </div>
            </div>
          )}

          {['Programs', 'Faculty Roster', 'Course Mapping', 'Subject Assignment', 'Students'].includes(activeTab) && (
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
                           </>
                        )}
                        <button onClick={handleAddNewButtonClick} className="bg-glass-teal text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all hover:scale-105">+ Add New</button>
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
                <div className="overflow-x-auto">
                   <table className="w-full text-left">
                      <thead>
                         <tr className={`text-[10px] font-black uppercase tracking-[0.3em] transition-colors ${isDarkMode ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-100 text-slate-500'}`}>
                            <th className="px-10 py-6">Identity / Title</th>
                            <th className="px-10 py-6">Details</th>
                            <th className="px-10 py-6 text-right">Actions</th>
                         </tr>
                      </thead>
                      <tbody className={`divide-y transition-colors ${isDarkMode ? 'divide-white/[0.05]' : 'divide-slate-100'}`}>
                         {activeTab === 'Programs' && programs.map(p => (
                            <tr key={p.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                               <td className="px-10 py-6 font-bold">{p.name}</td>
                               <td className="px-10 py-6 opacity-70">{p.totalSemesters} Semesters</td>
                               <td className="px-10 py-6 text-right">
                                  <button onClick={() => handleEditProgram(p)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                  <button onClick={() => onDeleteProgram(p.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Delete</button>
                               </td>
                            </tr>
                         ))}
                         {activeTab === 'Faculty Roster' && faculty.map(f => (
                            <tr key={f.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                               <td className="px-10 py-6 font-bold">{f.name}</td>
                               <td className="px-10 py-6 opacity-70">{f.email}</td>
                               <td className="px-10 py-6 text-right">
                                  <button onClick={() => handleEditFaculty(f)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                  <button onClick={() => onDeleteFaculty(f.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Remove</button>
                               </td>
                            </tr>
                         ))}
                         {activeTab === 'Course Mapping' && courses.map(c => (
                            <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                               <td className="px-10 py-6">
                                  <div className="font-bold">{c.title}</div>
                                  <div className="text-[10px] opacity-60 uppercase tracking-widest">{c.code}</div>
                               </td>
                               <td className="px-10 py-6">
                                  <div className="text-glass-teal text-[10px] uppercase font-bold">Sem {c.semester} • {c.specialization}</div>
                               </td>
                               <td className="px-10 py-6 text-right">
                                  <button onClick={() => handleEditCourse(c)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                  <button onClick={() => onDeleteCourse(c.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Delete</button>
                               </td>
                            </tr>
                         ))}
                         {activeTab === 'Subject Assignment' && (filteredCourses.length > 0 ? filteredCourses.map(c => {
                            const fac = faculty.find(f => f.id === c.facultyId);
                            return (
                               <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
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
                                           Semester {c.semester} • {Math.ceil(parseInt(c.semester)/2)} Year
                                        </div>
                                     </div>
                                  </td>
                                  <td className="px-10 py-6 text-right">
                                     <button onClick={() => handleEditCourse(c)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Reassign</button>
                                     <button onClick={() => onDeleteCourse(c.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Remove</button>
                                  </td>
                               </tr>
                            );
                         }) : (
                            <tr>
                               <td colSpan={3} className="px-10 py-16 text-center text-slate-500 font-bold italic">No subjects found matching your filters.</td>
                            </tr>
                         ))}
                         {activeTab === 'Students' && students.map(s => (
                            <tr key={s.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                               <td className="px-10 py-6">
                                  <div className="flex items-center gap-4">
                                     <div className="size-10 rounded-xl bg-cover" style={{backgroundImage: `url('${s.avatar}')`}}></div>
                                     <div className="font-bold">{s.name}</div>
                                  </div>
                               </td>
                               <td className="px-10 py-6">
                                  <div className="flex flex-col">
                                     <span className="opacity-70 text-xs font-bold uppercase tracking-widest">{s.prfId}</span>
                                     <span className="text-[9px] text-glass-teal font-black uppercase tracking-widest mt-1">Session {s.year} • Sem {s.semester}</span>
                                  </div>
                               </td>
                               <td className="px-10 py-6 text-right">
                                  <button onClick={() => handleEditStudent(s)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                  <button onClick={() => onDeleteStudent(s.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Remove</button>
                               </td>
                            </tr>
                         ))}
                      </tbody>
                   </table>
                </div>
            </div>
          )}
        </div>

        {/* Modal Rendering Engine */}
        {showModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-slate-950/40 overflow-y-auto">
            <div className={`w-full max-w-lg rounded-[2.5rem] shadow-2xl p-10 border animate-in zoom-in-95 duration-200 my-auto ${isDarkMode ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-100'}`}>
              <div className="flex justify-between items-center mb-10">
                 <h3 className="text-2xl font-black uppercase tracking-tight">{editId ? 'Modify' : 'Create'} Entry</h3>
                 <button onClick={resetForms} className="material-symbols-outlined text-slate-400">close</button>
              </div>

              {showModal === 'program' && (
                <div className="space-y-6">
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Program Name" value={progForm.name} onChange={e => setProgForm({...progForm, name: e.target.value})} />
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Semesters (e.g. 8)" type="number" value={progForm.semesters} onChange={e => setProgForm({...progForm, semesters: e.target.value})} />
                  <textarea className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Specializations (Comma separated)" value={progForm.specs} onChange={e => setProgForm({...progForm, specs: e.target.value})} />
                  <button onClick={handleSaveProgram} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">Finalize Program</button>
                </div>
              )}

              {showModal === 'faculty' && (
                <div className="space-y-6">
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Full Name" value={facForm.name} onChange={e => setFacForm({...facForm, name: e.target.value})} />
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Email Address" value={facForm.email} onChange={e => setFacForm({...facForm, email: e.target.value})} />
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Department" value={facForm.dept} onChange={e => setFacForm({...facForm, dept: e.target.value})} />
                  <button onClick={handleSaveFaculty} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">Finalize Faculty</button>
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
                            setCourseForm({ title: c.title, code: c.code, programId: c.programId, spec: c.specialization, sem: c.semester, facId: c.facultyId });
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
                      
                      <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.facId} onChange={e => setCourseForm({...courseForm, facId: e.target.value})}>
                        <option value="">Assign Faculty</option>
                        {faculty.map(f => <option key={f.id} value={f.id} className="text-slate-900">{f.name}</option>)}
                      </select>
                    </div>
                  ) : (
                    <>
                      <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Course Title" value={courseForm.title} onChange={e => setCourseForm({...courseForm, title: e.target.value})} />
                      <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Course Code" value={courseForm.code} onChange={e => setCourseForm({...courseForm, code: e.target.value})} />
                      <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.programId} onChange={e => setCourseForm({...courseForm, programId: e.target.value})}>
                         <option value="">Select Program</option>
                         {programs.map(p => <option key={p.id} value={p.id} className="text-slate-900">{p.name}</option>)}
                      </select>
                      
                      {courseForm.programId && (
                         <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={courseForm.spec} onChange={e => setCourseForm({...courseForm, spec: e.target.value})}>
                            <option value="">Select Specialization</option>
                            {programs.find(p => p.id === courseForm.programId)?.specializations.map(s => <option key={s} value={s} className="text-slate-900">{s}</option>)}
                         </select>
                      )}

                      <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Semester (1, 2, 3...)" type="number" value={courseForm.sem} onChange={e => setCourseForm({...courseForm, sem: e.target.value})} />
                    </>
                  )}
                  
                  <button onClick={handleSaveCourse} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">
                    {activeTab === 'Subject Assignment' ? 'Update Assignment' : 'Finalize Course'}
                  </button>
                </div>
              )}

              {showModal === 'student' && (
                <div className="space-y-6">
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="Student Full Name" value={studentForm.name} onChange={e => setStudentForm({...studentForm, name: e.target.value})} />
                  <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="PRF ID (Enrollment No.)" value={studentForm.prf} onChange={e => setStudentForm({...studentForm, prf: e.target.value})} />
                  
                  <div className="grid grid-cols-2 gap-4">
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Year / Session</label>
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="e.g. 2025" value={studentForm.year} onChange={e => setStudentForm({...studentForm, year: e.target.value})} />
                     </div>
                     <div className="space-y-2">
                        <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Semester</label>
                        <input className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" placeholder="1, 2..." type="number" value={studentForm.sem} onChange={e => setStudentForm({...studentForm, sem: e.target.value})} />
                     </div>
                  </div>

                  <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={studentForm.programId} onChange={e => setStudentForm({...studentForm, programId: e.target.value})}>
                     <option value="">Select Program</option>
                     {programs.map(p => <option key={p.id} value={p.id} className="text-slate-900">{p.name}</option>)}
                  </select>

                  {studentForm.programId && (
                     <select className="w-full bg-slate-500/5 border border-white/10 rounded-xl px-5 py-4 outline-none font-bold text-slate-700 dark:text-white" value={studentForm.spec} onChange={e => setStudentForm({...studentForm, spec: e.target.value})}>
                        <option value="">Select Specialization</option>
                        {programs.find(p => p.id === studentForm.programId)?.specializations.map(s => <option key={s} value={s} className="text-slate-900">{s}</option>)}
                     </select>
                  )}

                  <button onClick={handleSaveStudent} className="w-full bg-glass-teal text-slate-900 py-5 rounded-2xl font-black text-xs uppercase tracking-widest shadow-xl shadow-glass-teal/20">Finalize Student</button>
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default AdminPortal;
