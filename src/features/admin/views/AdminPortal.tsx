import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAppContext } from '../../../shared/context/AppContext';
import OversightTab from '../components/OversightTab';
import SettingsTab from '../components/SettingsTab';
import DataDownloadsTab from '../components/DataDownloadsTab';
import EntityManagementTab from '../components/EntityManagementTab';
import FacultyProgressTab from '../components/FacultyProgressTab';
import MaintenanceTab from '../components/MaintenanceTab';

interface AdminPortalProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const AdminPortal: React.FC<AdminPortalProps> = ({ isDarkMode, onToggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const { user, settings, students, courses, logout: onLogout } = useAppContext();

  const [activeTab, setActiveTab] = useState('Oversight');
  const tabToSlug: Record<string, string> = {
    Oversight: 'oversight',
    Programs: 'programs',
    'Faculty Roster': 'faculty-roster',
    'Course Mapping': 'course-mapping',
    'Subject Assignment': 'subject-assignment',
    Students: 'students',
    'Data Downloads': 'data-downloads',
    'Faculty Progress': 'faculty-progress',
    Maintenance: 'maintenance',
    Settings: 'settings',
  };

  const slugToTab = (slug: string | undefined): string => {
    if (!slug) return 'Oversight';
    const found = Object.entries(tabToSlug).find(([, value]) => value === slug);
    return found?.[0] || 'Oversight';
  };

  useEffect(() => {
    const segments = location.pathname.split('/').filter(Boolean);
    const slug = segments[1];
    const resolvedTab = slugToTab(slug);
    setActiveTab(resolvedTab);

    if (!slug) {
      navigate(`/admin/${tabToSlug[resolvedTab]}`, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, navigate]);

  // Oversight Semester & Session Switch
  const [viewFilter, setViewFilter] = useState({
    type: 'Even' as 'All' | 'Odd' | 'Even',
    session: settings?.academicSession || '2025-26',
  });

  const viewCourses = courses.filter((c) => {
    if (viewFilter.session !== 'All' && c.year && c.year !== viewFilter.session) return false;
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(c.semester);
    if (isNaN(sem)) return true;
    return viewFilter.type === 'Odd' ? sem % 2 !== 0 : sem % 2 === 0;
  });

  const filteredStudents = students.filter((s) => {
    if (viewFilter.session !== 'All' && s.year !== viewFilter.session) return false;
    if (viewFilter.type === 'All') return true;
    const sem = parseInt(s.semester);
    if (isNaN(sem)) return true;
    return viewFilter.type === 'Odd' ? sem % 2 !== 0 : sem % 2 === 0;
  });

  const sidebarItems = [
    { id: 'Oversight', label: 'Oversight', icon: 'grid_view' },
    { id: 'Programs', label: 'Programs', icon: 'hub' },
    { id: 'Faculty Roster', label: 'Faculty Roster', icon: 'supervisor_account' },
    { id: 'Course Mapping', label: 'Course Mapping', icon: 'auto_stories' },
    { id: 'Subject Assignment', label: 'Subject Assignment', icon: 'assignment_turned_in' },
    { id: 'Students', label: 'Students', icon: 'groups' },
    { id: 'Data Downloads', label: 'Data Downloads', icon: 'download' },
    { id: 'Faculty Progress', label: 'Faculty Progress', icon: 'bar_chart_4_bars' },
    { id: 'Maintenance', label: 'Maintenance', icon: 'build' },
    { id: 'Settings', label: 'Settings', icon: 'settings' },
  ];

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    navigate(`/admin/${tabToSlug[tabId] || 'oversight'}`);
  };

  return (
    <div
      className={`min-h-screen font-plus transition-colors duration-500 ${isDarkMode ? 'bg-surface-dark text-white' : 'bg-slate-50 text-slate-900'} selection:bg-glass-teal/30`}
    >
      {/* App Header (Top Row) */}
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-3xl transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark/80 border-white/5' : 'bg-white/80 border-slate-200'}`}
      >
        <div className="max-w-[1700px] mx-auto w-full px-4 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="size-10 rounded-xl bg-gradient-to-br from-glass-teal to-glass-violet flex items-center justify-center text-slate-950 shadow-lg shadow-glass-teal/20 ring-1 ring-white/20">
              <span className="material-symbols-outlined text-2xl font-bold">blur_on</span>
            </div>
            <div className="hidden sm:block">
              <h1
                className={`text-base font-black tracking-tight leading-none ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              >
                Continuous
              </h1>
              <p className="text-[9px] uppercase tracking-[0.2em] text-glass-teal font-extrabold mt-0.5">
                Assessment
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex flex-col items-end mr-2">
                <span
                  className={`text-xs font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                >
                  {user?.name || 'System Admin'}
                </span>
                <span className="text-[9px] uppercase tracking-wider text-glass-violet font-bold">
                  Master Admin
                </span>
              </div>
              <div className="size-9 rounded-full bg-glass-violet/20 flex items-center justify-center text-glass-violet font-black text-sm ring-2 ring-glass-violet/30">
                {user?.name?.charAt(0) || 'S'}
              </div>
            </div>
            <div className={`w-px h-6 mx-1 ${isDarkMode ? 'bg-white/10' : 'bg-slate-200'}`}></div>
            <button
              onClick={onToggleTheme}
              className={`p-2 rounded-lg transition-colors ${isDarkMode ? 'hover:bg-white/10 text-slate-300' : 'hover:bg-slate-100 text-slate-600'}`}
            >
              <span className="material-symbols-outlined text-xl">
                {isDarkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              onClick={onLogout}
              className="p-2 rounded-lg transition-colors bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white"
              title="Sign Out"
            >
              <span className="material-symbols-outlined text-xl">logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-[1700px] mx-auto w-full px-4 lg:px-8 py-6 lg:py-8 space-y-6">
        {/* Context & Filters (Middle Row) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2
              className={`text-2xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              {activeTab}
            </h2>
            <div className="flex items-center gap-2 mt-1">
              <span className="size-2 rounded-full bg-glass-teal animate-pulse"></span>
              <p
                className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                {settings?.name || 'NOIDA INTERNATIONAL UNIVERSITY'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <select
              className={`w-full sm:w-auto px-4 py-2 rounded-xl text-sm font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/10 text-white focus:border-glass-teal' : 'bg-white border-slate-200 text-slate-900 shadow-sm focus:border-glass-teal'}`}
              value={`${viewFilter.type}|${viewFilter.session}`}
              onChange={(e) => {
                const [type, session] = e.target.value.split('|');
                setViewFilter({ type: type as 'All' | 'Odd' | 'Even', session });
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
                const allSessions = [
                  ...new Set([
                    ...sessions,
                    ...students.map((s) => {
                      if (s.year && /^\d{4}$/.test(s.year))
                        return `${s.year}-${(parseInt(s.year) + 1).toString().slice(-2)}`;
                      return s.year;
                    }),
                  ]),
                ].filter((s) => s && /^\d{4}-\d{2}$/.test(s) && s >= '2025-26');
                allSessions.sort();

                return allSessions.map((sess) => (
                  <React.Fragment key={sess}>
                    <option value={`Odd|${sess}`}>Odd Sem ({sess})</option>
                    <option value={`Even|${sess}`}>Even Sem ({sess})</option>
                  </React.Fragment>
                ));
              })()}
              <option value="All|All">Full History</option>
            </select>
            <img
              src={
                settings?.logoUrl || 'https://niu.edu.in/wp-content/uploads/2021/10/NIU-logo-1.png'
              }
              className={`size-10 object-contain rounded-lg p-1 hidden sm:block ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`}
              alt="Logo"
            />
          </div>
        </div>

        {/* Scrollable Tabs Navigation (Bottom Row) */}
        <div className="relative">
          <div className="flex items-center overflow-x-auto no-scrollbar pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 gap-2 snap-x">
            {sidebarItems.map((item) => (
              <button
                key={item.id}
                onClick={() => handleTabChange(item.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-full whitespace-nowrap font-bold text-sm transition-all duration-300 snap-start shrink-0 ${
                  activeTab === item.id
                    ? 'bg-glass-teal text-slate-950 shadow-md shadow-glass-teal/20'
                    : isDarkMode
                      ? 'bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                }`}
              >
                <span className="material-symbols-outlined text-base leading-none">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          {/* Scroll fade effect */}
          <div
            className={`absolute top-0 right-0 bottom-2 w-8 pointer-events-none bg-gradient-to-l sm:hidden ${isDarkMode ? 'from-surface-dark' : 'from-slate-50'}`}
          ></div>
        </div>

        {/* Render Active Tab */}
        <div className="pt-2">
          {activeTab === 'Oversight' && (
            <OversightTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
          )}

          {activeTab === 'Settings' && <SettingsTab isDarkMode={isDarkMode} />}

          {activeTab === 'Data Downloads' && (
            <DataDownloadsTab
              isDarkMode={isDarkMode}
              viewCourses={viewCourses}
              viewSession={viewFilter.session}
            />
          )}

          {activeTab === 'Faculty Progress' && (
            <FacultyProgressTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
          )}

          {activeTab === 'Maintenance' && <MaintenanceTab isDarkMode={isDarkMode} />}

          {[
            'Programs',
            'Faculty Roster',
            'Course Mapping',
            'Subject Assignment',
            'Students',
          ].includes(activeTab) && (
            <EntityManagementTab
              activeTab={activeTab}
              isDarkMode={isDarkMode}
              viewCourses={viewCourses}
              filteredStudents={filteredStudents}
            />
          )}
        </div>
      </main>
    </div>
  );
};

export default AdminPortal;
