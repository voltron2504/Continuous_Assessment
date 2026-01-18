
import React, { useState, useRef } from 'react';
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
  user, settings, programs, faculty, courses, students, assessmentTemplates, isDarkMode, onToggleTheme, onLogout, onUpdateSettings, 
  onAddProgram, onUpdateProgram, onDeleteProgram, onAddFaculty, onUpdateFaculty, onDeleteFaculty, 
  onAddCourse, onUpdateCourse, onDeleteCourse, onAddStudents, onUpdateStudent, onDeleteStudent,
  onAddTemplate, onDeleteTemplate
}) => {
  const [activeTab, setActiveTab] = useState('Oversight');
  const [showModal, setShowModal] = useState<'program' | 'faculty' | 'course' | 'student' | 'template' | 'scheme' | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form States
  const [progForm, setProgForm] = useState({ name: '', semesters: '8', specs: '' });
  const [facForm, setFacForm] = useState({ name: '', email: '', dept: '' });
  const [courseForm, setCourseForm] = useState({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '' });
  const [studentForm, setStudentForm] = useState({ name: '', prf: '', programId: '', spec: '', sem: '1' });
  const [templateForm, setTemplateForm] = useState({ name: '', maxScore: '20', weightage: '10' });
  
  // Scheme Form State
  const [schemeComponentForm, setSchemeComponentForm] = useState({ name: '', weightage: '0', maxMarks: '0' });

  const resetForms = () => {
    setProgForm({ name: '', semesters: '8', specs: '' });
    setFacForm({ name: '', email: '', dept: '' });
    setCourseForm({ title: '', code: '', programId: '', spec: '', sem: '1', facId: '' });
    setStudentForm({ name: '', prf: '', programId: '', spec: '', sem: '1' });
    setTemplateForm({ name: '', maxScore: '20', weightage: '10' });
    setSchemeComponentForm({ name: '', weightage: '0', maxMarks: '0' });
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
  
  const handleConfigureScheme = (c: Course) => {
    setSelectedCourse(c);
    setShowModal('scheme');
  };

  const handleTemplateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const tId = e.target.value;
    const template = assessmentTemplates.find(t => t.id === tId);
    if (template) {
      setSchemeComponentForm({
        name: template.name,
        weightage: template.defaultWeightage.toString(),
        maxMarks: template.defaultMaxScore.toString()
      });
    } else {
      setSchemeComponentForm({ name: '', weightage: '0', maxMarks: '0' });
    }
  };

  const handleAddSchemeComponent = () => {
    if (!selectedCourse || !schemeComponentForm.name) return;
    const newComponent: EvaluationComponent = {
        id: `ec_${Date.now()}`,
        name: schemeComponentForm.name,
        weightage: parseFloat(schemeComponentForm.weightage),
        maxMarks: parseFloat(schemeComponentForm.maxMarks)
    };
    const updatedScheme = [...(selectedCourse.evaluationScheme || []), newComponent];
    onUpdateCourse({ ...selectedCourse, evaluationScheme: updatedScheme });
    setSchemeComponentForm({ name: '', weightage: '0', maxMarks: '0' });
  };
  
  const handleRemoveSchemeComponent = (compId: string) => {
    if (!selectedCourse) return;
    const updatedScheme = selectedCourse.evaluationScheme?.filter(c => c.id !== compId) || [];
    onUpdateCourse({ ...selectedCourse, evaluationScheme: updatedScheme });
  };

  const handleEditStudent = (s: Student) => {
    setStudentForm({ name: s.name, prf: s.prfId, programId: s.programId, spec: s.specialization, sem: s.semester });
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

    // Auto-populate default evaluation scheme for new courses
    let defaultScheme: EvaluationComponent[] = [];
    if (!editId) {
       defaultScheme = assessmentTemplates.map((t, idx) => ({
          id: `ec_${Date.now()}_${idx}`,
          name: t.name,
          maxMarks: t.defaultMaxScore,
          weightage: t.defaultWeightage
       }));
    }

    const data: Course = {
      id: editId || `c_${Date.now()}`,
      code: courseForm.code,
      title: courseForm.title,
      semester: courseForm.sem,
      programId: courseForm.programId,
      specialization: courseForm.spec,
      facultyId: courseForm.facId || '',
      studentCount: 0,
      progress: 0,
      evaluationScheme: editId ? (courses.find(c => c.id === editId)?.evaluationScheme || []) : defaultScheme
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
      semester: studentForm.sem
    };
    if (editId) onUpdateStudent(data);
    else onAddStudents([data]);
    resetForms();
  };
  
  const handleSaveTemplate = () => {
    if (!templateForm.name) return;
    const data: AssessmentTemplate = {
      id: `at_${Date.now()}`,
      name: templateForm.name,
      defaultMaxScore: parseInt(templateForm.maxScore) || 0,
      defaultWeightage: parseInt(templateForm.weightage) || 0
    };
    onAddTemplate(data);
    resetForms();
  };

  const handleAssignFaculty = (courseId: string, facultyId: string) => {
    const course = courses.find(c => c.id === courseId);
    if (course) {
      onUpdateCourse({ ...course, facultyId });
    }
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onUpdateSettings({...settings, logoUrl: reader.result as string});
      };
      reader.readAsDataURL(file);
    }
  };

  const handleBulkUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string;
        if (text) {
          const lines = text.split('\n');
          const newStudents: Student[] = [];
          for (let i = 1; i < lines.length; i++) {
            const line = lines[i].trim();
            if (line) {
               const [name, prfId, programId, spec, sem] = line.split(',').map(s => s.trim());
               if (name && prfId) {
                  newStudents.push({
                     id: `s_${Date.now()}_${i}`,
                     name: name.replace(/^"|"$/g, ''),
                     prfId: prfId.replace(/^"|"$/g, ''),
                     password: prfId.replace(/^"|"$/g, ''),
                     programId: programId?.replace(/^"|"$/g, '') || '',
                     specialization: spec?.replace(/^"|"$/g, '') || '',
                     semester: sem?.replace(/^"|"$/g, '') || '1',
                     avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`
                  });
               }
            }
          }
          if (newStudents.length > 0) {
            onAddStudents(newStudents);
            alert(`Successfully imported ${newStudents.length} students.`);
          } else {
            alert("No valid student data found in CSV.");
          }
        }
      };
      reader.readAsText(file);
    }
    if (event.target) event.target.value = '';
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

  const handleAddNew = () => {
    resetForms();
    const mapping: Record<string, 'program' | 'faculty' | 'course' | 'student' | 'template'> = {
      'Programs': 'program',
      'Faculty Roster': 'faculty',
      'Course Mapping': 'course',
      'Students': 'student'
    };
    const modalType = mapping[activeTab];
    if (modalType) setShowModal(modalType);
  };

  return (
    <div className={`min-h-screen flex font-plus transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark text-white' : 'bg-slate-50 text-slate-900'} selection:bg-glass-teal/30`}>
      <aside className={`w-80 flex flex-col h-screen sticky top-0 z-50 overflow-hidden border-r transition-colors duration-300 ${isDarkMode ? 'bg-slate-950/90 border-white/10 backdrop-blur-3xl' : 'bg-white border-slate-200 shadow-xl'}`}>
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
              onClick={() => setActiveTab(item.label)}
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
              <button 
                onClick={onToggleTheme}
                className={`flex items-center justify-center py-3 rounded-xl border transition-all ${
                  isDarkMode 
                    ? 'bg-white/5 text-white/70 hover:bg-white/10 border-white/5' 
                    : 'bg-white text-slate-500 hover:bg-slate-50 border-slate-200'
                }`}
              >
                 <span className="material-symbols-outlined text-sm">{isDarkMode ? 'light_mode' : 'dark_mode'}</span>
              </button>
              <button 
                onClick={onLogout} 
                className="flex items-center justify-center py-3 rounded-xl bg-glass-rose/10 text-glass-rose hover:bg-glass-rose/20 transition-all border border-glass-rose/20"
              >
                 <span className="material-symbols-outlined text-sm">logout</span>
              </button>
           </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        <header className={`h-24 flex items-center justify-between px-12 sticky top-0 z-40 backdrop-blur-3xl border-b transition-colors duration-300 ${
          isDarkMode 
            ? 'bg-surface-dark/60 border-white/5' 
            : 'bg-white/60 border-slate-200 shadow-sm'
        }`}>
          <div className="flex flex-col">
            <h2 className={`text-2xl font-bold tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeTab} Console</h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="size-2 rounded-full bg-glass-teal animate-pulse"></span>
              <p className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>{settings.name}</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
             <img src={settings.logoUrl} className={`size-10 object-contain rounded-lg p-1 ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`} />
          </div>
        </header>

        <div className="p-12 space-y-12 max-w-[1700px] mx-auto w-full">
          {activeTab === 'Oversight' && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
              {[
                { label: 'Enrolled Students', value: students.length, icon: 'school', color: 'glass-teal' },
                { label: 'Active Faculty', value: faculty.length, icon: 'work_history', color: 'glass-violet' },
                { label: 'Courses Mapped', value: courses.length, icon: 'hub', color: 'glass-rose' },
                { label: 'Departments', value: programs.length, icon: 'verified', color: 'primary' }
              ].map(stat => (
                <div key={stat.label} className={`p-8 rounded-glass-xl group transition-all duration-300 border ${
                  isDarkMode 
                    ? 'bg-white/[0.08] border-white/[0.12] hover:bg-white/[0.12] hover:border-white/20' 
                    : 'bg-white border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300'
                } hover:-translate-y-1`}>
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
            <div className={`p-10 rounded-glass-xl space-y-10 animate-in fade-in slide-in-from-bottom-4 border ${
              isDarkMode ? 'bg-white/[0.08] border-white/[0.12]' : 'bg-white border-slate-200 shadow-md'
            }`}>
               <div>
                  <h3 className={`text-2xl font-bold mb-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>Institutional Branding</h3>
                  <p className={`${isDarkMode ? 'text-slate-400' : 'text-slate-500'} text-sm`}>Configure headers for official university evaluation reports.</p>
               </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-4">
                    <label className={`text-xs font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>University Logo Upload</label>
                    <div className="flex gap-4 items-center">
                       <img src={settings.logoUrl} className={`w-[68px] h-[68px] rounded-xl p-2 border object-contain bg-transparent ${isDarkMode ? 'border-white/20' : 'border-slate-200'}`} />
                       <div className="flex-1">
                          <input 
                            type="file"
                            accept="image/*"
                            onChange={handleLogoUpload}
                            className={`w-full border rounded-xl px-4 py-3 text-sm cursor-pointer ${
                              isDarkMode 
                                ? 'bg-slate-950/80 border-white/10 text-white file:bg-glass-teal file:text-slate-950' 
                                : 'bg-slate-50 border-slate-200 text-slate-900 file:bg-slate-200 file:text-slate-900'
                            } file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold hover:file:opacity-80`} 
                          />
                          <p className="text-[10px] text-slate-500 mt-2 font-bold uppercase tracking-wider">Recommended: PNG or SVG (Transparent Background)</p>
                       </div>
                    </div>
                  </div>
                  <div className="space-y-4">
                    <label className={`text-xs font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>University Full Name</label>
                    <input 
                      className={`w-full border rounded-xl px-4 py-3 font-bold transition-colors ${
                        isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`} 
                      value={settings.name} 
                      onChange={(e) => onUpdateSettings({...settings, name: e.target.value})}
                    />
                  </div>
                  <div className="space-y-4">
                    <label className={`text-xs font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>School / Department Name</label>
                    <input 
                      className={`w-full border rounded-xl px-4 py-3 transition-colors ${
                        isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`} 
                      value={settings.school} 
                      onChange={(e) => onUpdateSettings({...settings, school: e.target.value})}
                    />
                  </div>
                  <div className="space-y-4">
                    <label className={`text-xs font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}>Support Email Contact</label>
                    <input 
                      className={`w-full border rounded-xl px-4 py-3 transition-colors ${
                        isDarkMode ? 'bg-slate-950/80 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'
                      }`} 
                      value={settings.supportEmail || ''} 
                      onChange={(e) => onUpdateSettings({...settings, supportEmail: e.target.value})}
                      placeholder="e.g. support@academicia.edu"
                    />
                  </div>
               </div>
            </div>
          )}
          
          {['Programs', 'Faculty Roster', 'Course Mapping', 'Subject Assignment', 'Students'].includes(activeTab) && (
            <div className={`rounded-glass-xl overflow-hidden border transition-colors ${
              isDarkMode ? 'bg-white/[0.08] border-white/10' : 'bg-white border-slate-200 shadow-md'
            }`}>
                <div className={`p-8 border-b flex justify-between items-center transition-colors ${
                  isDarkMode ? 'border-white/10 bg-slate-950/40' : 'border-slate-100 bg-slate-50/50'
                }`}>
                   <h3 className={`text-xl font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{activeTab}</h3>
                   <div className="flex gap-4">
                     {activeTab === 'Students' && (
                        <>
                          <input 
                            type="file" 
                            accept=".csv" 
                            ref={fileInputRef} 
                            onChange={handleFileChange} 
                            className="hidden" 
                          />
                          <button 
                            onClick={handleBulkUploadClick}
                            className="flex items-center gap-2 bg-slate-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all hover:bg-slate-600"
                          >
                            <span className="material-symbols-outlined text-sm">upload_file</span>
                            Bulk CSV
                          </button>
                        </>
                     )}
                     <button onClick={handleAddNew} className="bg-glass-teal text-slate-950 font-bold px-6 py-2.5 rounded-xl text-xs uppercase tracking-widest transition-all hover:scale-105">+ Add New</button>
                   </div>
                </div>
                <div className="overflow-x-auto">
                   <table className="w-full text-left">
                      <thead>
                         <tr className={`text-[10px] font-black uppercase tracking-[0.3em] transition-colors ${
                           isDarkMode ? 'bg-slate-950/60 text-slate-400' : 'bg-slate-100 text-slate-500'
                         }`}>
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
                         {activeTab === 'Course Mapping' && courses.map(c => {
                            const prog = programs.find(p => p.id === c.programId);
                            const schemeCount = c.evaluationScheme?.length || 0;
                            return (
                              <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                 <td className="px-10 py-6">
                                    <div className={`font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{c.title}</div>
                                    <div className="text-[10px] opacity-60 uppercase tracking-widest">{c.code}</div>
                                 </td>
                                 <td className="px-10 py-6">
                                    <div className="text-xs opacity-80">{prog?.name}</div>
                                    <div className="text-glass-teal text-[10px] uppercase font-bold">{c.specialization} • Sem {c.semester}</div>
                                 </td>
                                 <td className="px-10 py-6 text-right">
                                    <div className="flex justify-end gap-4 items-center">
                                      <button 
                                        onClick={() => handleConfigureScheme(c)}
                                        className="flex items-center gap-2 bg-primary/10 text-primary px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest border border-primary/20 hover:bg-primary/20 mr-4"
                                      >
                                        <span className="material-symbols-outlined text-sm">settings_suggest</span>
                                        Scheme ({schemeCount})
                                      </button>
                                      <button onClick={() => handleEditCourse(c)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                      <button onClick={() => onDeleteCourse(c.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Delete</button>
                                    </div>
                                 </td>
                              </tr>
                            );
                         })}
                         {activeTab === 'Subject Assignment' && courses.map(c => {
                            const prog = programs.find(p => p.id === c.programId);
                            return (
                              <tr key={c.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                 <td className="px-10 py-6">
                                    <div className="font-bold">{c.title}</div>
                                    <div className="text-[10px] opacity-60 uppercase tracking-widest">{c.code}</div>
                                 </td>
                                 <td className="px-10 py-6">
                                    <div className="text-xs opacity-70 truncate max-w-[200px]">{prog?.name}</div>
                                    <div className="text-glass-teal text-[9px] uppercase font-bold">{c.specialization}</div>
                                 </td>
                                 <td className="px-10 py-6 text-right">
                                    <select 
                                      value={c.facultyId || ''} 
                                      onChange={(e) => handleAssignFaculty(c.id, e.target.value)}
                                      className={`border rounded-lg text-xs font-bold px-3 py-2 outline-none min-w-[150px] ${
                                        isDarkMode ? 'bg-slate-950 border-white/10 text-white' : 'bg-white border-slate-200 text-slate-900'
                                      }`}
                                    >
                                      <option value="">(None)</option>
                                      {faculty.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                                    </select>
                                 </td>
                              </tr>
                            );
                         })}
                         {activeTab === 'Students' && students.map(s => {
                            const prog = programs.find(p => p.id === s.programId);
                            return (
                              <tr key={s.id} className={`${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50/50'}`}>
                                 <td className="px-10 py-6">
                                    <div className="flex items-center gap-4">
                                       <div className={`size-10 rounded-xl bg-cover ${isDarkMode ? 'bg-white/10' : 'bg-slate-200'}`} style={{backgroundImage: `url('${s.avatar}')`}}></div>
                                       <div>
                                          <div className="font-bold">{s.name}</div>
                                          <div className="text-[10px] text-primary font-bold tracking-widest uppercase">{s.prfId}</div>
                                       </div>
                                    </div>
                                 </td>
                                 <td className="px-10 py-6">
                                    <div className="text-xs opacity-70">{prog?.name}</div>
                                    <div className="opacity-50 text-[10px] uppercase font-bold">{s.specialization} • Semester {s.semester}</div>
                                 </td>
                                 <td className="px-10 py-6 text-right">
                                    <div className="flex justify-end gap-4">
                                      <button onClick={() => handleEditStudent(s)} className="text-glass-teal font-bold text-xs uppercase tracking-widest mr-4">Edit</button>
                                      <button onClick={() => onDeleteStudent(s.id)} className="text-glass-rose font-bold text-xs uppercase tracking-widest">Expel</button>
                                    </div>
                                 </td>
                              </tr>
                            );
                         })}
                      </tbody>
                   </table>
                </div>
            </div>
          )}
        </div>
      </main>

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-950/60 backdrop-blur-md">
          <div className={`w-full max-w-xl p-10 rounded-[2.5rem] border-2 animate-in zoom-in-95 duration-200 ${
            isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900'
          }`}>
             <div className="flex justify-between items-center mb-8">
                <div>
                   <h3 className="text-2xl font-bold capitalize">
                     {showModal === 'scheme' ? 'Component Scheme' : (editId ? 'Edit ' : 'Add ') + showModal}
                   </h3>
                   {showModal === 'scheme' && selectedCourse && (
                      <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-1">
                        {selectedCourse.title} ({selectedCourse.code})
                      </p>
                   )}
                </div>
                <button onClick={resetForms} className="material-symbols-outlined opacity-50 hover:opacity-100 transition-opacity">close</button>
             </div>

             <div className="space-y-6">
                {showModal === 'program' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Program Name</label>
                      <input 
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={progForm.name}
                        onChange={(e) => setProgForm({...progForm, name: e.target.value})}
                        placeholder="e.g. B.Tech Computer Science"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Total Semesters</label>
                      <select 
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={progForm.semesters}
                        onChange={(e) => setProgForm({...progForm, semesters: e.target.value})}
                      >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(n => <option key={n} value={n}>{n} Semesters</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Specializations (Comma Separated)</label>
                      <input 
                        placeholder="e.g. Core, AI & ML, Cyber Security"
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={progForm.specs}
                        onChange={(e) => setProgForm({...progForm, specs: e.target.value})}
                      />
                    </div>
                  </div>
                )}

                {showModal === 'faculty' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Full Name</label>
                      <input 
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={facForm.name}
                        onChange={(e) => setFacForm({...facForm, name: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Institutional Email</label>
                      <input 
                        type="email"
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={facForm.email}
                        onChange={(e) => setFacForm({...facForm, email: e.target.value})}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Department</label>
                      <input 
                        className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 transition-colors ${isDarkMode ? 'bg-slate-800 border-white/10 focus:border-glass-teal' : 'bg-slate-50 border-slate-200 focus:border-glass-teal'}`}
                        value={facForm.dept}
                        onChange={(e) => setFacForm({...facForm, dept: e.target.value})}
                      />
                    </div>
                  </div>
                )}

                {showModal === 'course' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Subject Title</label>
                        <input className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={courseForm.title} onChange={(e) => setCourseForm({...courseForm, title: e.target.value})} />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Subject Code</label>
                        <input className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={courseForm.code} onChange={(e) => setCourseForm({...courseForm, code: e.target.value})} />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Program</label>
                      <select className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={courseForm.programId} onChange={(e) => setCourseForm({...courseForm, programId: e.target.value})}>
                        <option value="">Select Program</option>
                        {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Specialization</label>
                        <input className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={courseForm.spec} onChange={(e) => setCourseForm({...courseForm, spec: e.target.value})} />
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Semester</label>
                        <select className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={courseForm.sem} onChange={(e) => setCourseForm({...courseForm, sem: e.target.value})}>
                          {[1,2,3,4,5,6,7,8].map(n => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {showModal === 'student' && (
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Student Name</label>
                      <input className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={studentForm.name} onChange={(e) => setStudentForm({...studentForm, name: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">PRF ID (Enrollment No)</label>
                      <input className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={studentForm.prf} onChange={(e) => setStudentForm({...studentForm, prf: e.target.value})} />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-widest opacity-60">Program</label>
                      <select className={`w-full border rounded-xl px-4 py-3 outline-none mt-1 ${isDarkMode ? 'bg-slate-800 border-white/10' : 'bg-slate-50 border-slate-200'}`} value={studentForm.programId} onChange={(e) => setStudentForm({...studentForm, programId: e.target.value})}>
                        <option value="">Select Program</option>
                        {programs.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                      </select>
                    </div>
                  </div>
                )}

                {showModal === 'scheme' && selectedCourse && (
                   <div className="space-y-8">
                      <div className="max-h-[300px] overflow-y-auto space-y-3 pr-2">
                         {selectedCourse.evaluationScheme && selectedCourse.evaluationScheme.length > 0 ? (
                           selectedCourse.evaluationScheme.map(comp => (
                                 <div key={comp.id} className={`flex justify-between items-center p-4 rounded-xl border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                                    <div>
                                       <p className="font-bold text-sm">{comp.name}</p>
                                       <p className="text-[10px] uppercase tracking-widest opacity-60">Max: {comp.maxMarks} • Weight: {comp.weightage}%</p>
                                    </div>
                                    <button onClick={() => handleRemoveSchemeComponent(comp.id)} className="text-glass-rose hover:text-red-400">
                                       <span className="material-symbols-outlined text-lg">delete</span>
                                    </button>
                                 </div>
                              ))
                         ) : (
                           <div className="text-center py-6 opacity-50 italic text-sm">No components defined yet.</div>
                         )}
                      </div>
                      <div className={`p-6 rounded-2xl border ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}>
                         <h4 className="text-xs font-bold uppercase tracking-widest mb-4 opacity-70">Add New Component</h4>
                         <div className="space-y-4">
                            <div>
                               <label className="text-[10px] font-bold uppercase tracking-widest opacity-50 mb-1 block">Select Template</label>
                               <select 
                                 className={`w-full border rounded-xl px-4 py-2 text-sm outline-none ${isDarkMode ? 'bg-slate-950 border-white/10' : 'bg-white border-slate-200'}`}
                                 onChange={handleTemplateSelect}
                                 defaultValue=""
                               >
                                  <option value="" disabled>-- Choose Standard Component --</option>
                                  {assessmentTemplates.map(t => (
                                    <option key={t.id} value={t.id}>{t.name}</option>
                                  ))}
                               </select>
                            </div>
                            <div className="grid grid-cols-2 gap-4">
                               <div>
                                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Weightage (%)</label>
                                  <input type="number" className={`w-full mt-1 border rounded-xl px-4 py-2 text-sm ${isDarkMode ? 'bg-slate-950 border-white/10' : 'bg-white border-slate-200'}`} value={schemeComponentForm.weightage} onChange={(e) => setSchemeComponentForm({...schemeComponentForm, weightage: e.target.value})} />
                               </div>
                               <div>
                                  <label className="text-[10px] font-bold uppercase tracking-widest opacity-50">Max Marks</label>
                                  <input type="number" className={`w-full mt-1 border rounded-xl px-4 py-2 text-sm ${isDarkMode ? 'bg-slate-950 border-white/10' : 'bg-white border-slate-200'}`} value={schemeComponentForm.maxMarks} onChange={(e) => setSchemeComponentForm({...schemeComponentForm, maxMarks: e.target.value})} />
                               </div>
                            </div>
                            <button onClick={handleAddSchemeComponent} className="w-full bg-glass-teal text-slate-950 font-bold py-3 rounded-xl uppercase tracking-widest text-[10px]">Append to Scheme</button>
                         </div>
                      </div>
                   </div>
                )}

                {showModal !== 'scheme' && (
                   <button onClick={() => {
                      if(showModal === 'program') handleSaveProgram();
                      else if(showModal === 'faculty') handleSaveFaculty();
                      else if(showModal === 'course') handleSaveCourse();
                      else if(showModal === 'student') handleSaveStudent();
                      else if(showModal === 'template') handleSaveTemplate();
                   }} className="w-full bg-glass-teal text-slate-950 font-bold py-4 rounded-xl shadow-xl hover:brightness-110 transition-all uppercase tracking-widest text-xs mt-4">
                     {editId ? 'Update Record' : 'Create Entry'}
                   </button>
                )}
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPortal;
