import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useDeviceType } from '../hooks/useDeviceType';
import { useAppContext } from '../context/AppContext';
import OversightTab from '../components/admin/OversightTab';
import SettingsTab from '../components/admin/SettingsTab';
import DataDownloadsTab from '../components/admin/DataDownloadsTab';
import EntityManagementTab from '../components/admin/EntityManagementTab';
import AnalyticsTab from '../components/admin/AnalyticsTab';
import ActivityAuditTab from '../components/admin/ActivityAuditTab';

interface AdminPortalProps {
  isDarkMode: boolean;
  onToggleTheme: () => void;
}

const AdminPortal: React.FC<AdminPortalProps> = ({ isDarkMode, onToggleTheme }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    user,
    settings,
    students,
    courses,
    assessments,
    marks,
    submissions,
    auditLogs,
    logout: onLogout,
  } = useAppContext();

  const [activeTab, setActiveTab] = useState('Oversight');
  const tabToSlug: Record<string, string> = {
    Oversight: 'oversight',
    Programs: 'programs',
    'Faculty Roster': 'faculty-roster',
    'Course Mapping': 'course-mapping',
    'Subject Assignment': 'subject-assignment',
    Students: 'students',
    'Data Downloads': 'data-downloads',
    Analytics: 'analytics',
    'Activity Audit': 'activity-audit',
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

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const deviceType = useDeviceType();
  const _isMobile = deviceType === 'mobile';
  const _isTablet = deviceType === 'tablet';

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
    { id: 'Analytics', label: 'Analytics', icon: 'bar_chart' },
    { id: 'Activity Audit', label: 'Activity Audit', icon: 'history' },
    { id: 'Settings', label: 'Settings', icon: 'settings' },
  ];

  const handleTabChange = (tabId: string) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
    navigate(`/admin/${tabToSlug[tabId] || 'oversight'}`);
  };

  return (
    <div
      className={`flex h-screen overflow-hidden font-plus transition-colors duration-500 ${isDarkMode ? 'bg-surface-dark text-white' : 'bg-slate-50 text-slate-900'} selection:bg-glass-teal/30`}
    >
      {/* Mobile Sidebar Overlay */}
      <div
        className={`fixed inset-0 z-[60] bg-black/50 backdrop-blur-sm lg:hidden transition-opacity duration-300 ${isMobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={() => setIsMobileMenuOpen(false)}
      />

      {/* Sidebar Navigation */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-[70] w-80 flex flex-col h-screen overflow-hidden border-r transition-all duration-300 transform ease-spring ${isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'} ${isDarkMode ? 'bg-slate-950/95 border-white/10 backdrop-blur-3xl' : 'bg-white border-slate-200 shadow-xl'}`}
      >
        <div className="p-10 flex items-center gap-4">
          <div className="size-12 rounded-2xl bg-gradient-to-br from-glass-teal to-glass-violet flex items-center justify-center text-slate-950 shadow-xl shadow-glass-teal/20 ring-1 ring-white/20">
            <span className="material-symbols-outlined text-3xl font-bold">blur_on</span>
          </div>
          <div>
            <h1
              className={`text-lg font-extrabold tracking-tight leading-none ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              Continuous
            </h1>
            <p className="text-[10px] uppercase tracking-[0.3em] text-glass-teal font-bold mt-1">
              Assessment
            </p>
          </div>
        </div>

        <div className="flex-1 px-4 space-y-1 overflow-y-auto">
          {sidebarItems.map((item) => (
            <div
              key={item.id}
              onClick={() => handleTabChange(item.id)}
              className={`flex items-center gap-4 px-6 py-4 rounded-xl cursor-pointer transition-all duration-300 mb-1 font-bold text-sm ${
                activeTab === item.id
                  ? 'bg-glass-teal text-slate-950 shadow-lg shadow-glass-teal/20'
                  : isDarkMode
                    ? 'text-slate-400 hover:bg-white/5 hover:text-white'
                    : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="material-symbols-outlined">{item.icon}</span>
              <span>{item.label}</span>
            </div>
          ))}
        </div>

        <div
          className={`p-6 border-t space-y-4 transition-colors ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
        >
          <div
            className={`p-4 rounded-2xl border transition-colors ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-slate-50 border-slate-200'}`}
          >
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-glass-violet/20 flex items-center justify-center text-glass-violet font-black text-lg">
                {user?.name?.charAt(0) || 'S'}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-xs font-bold truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                >
                  {user?.name || 'System Admin'}
                </p>
                <p className="text-[9px] text-glass-violet font-bold uppercase tracking-wide">
                  Master Admin
                </p>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={onToggleTheme}
              className={`flex items-center justify-center py-3 rounded-xl transition-colors ${isDarkMode ? 'bg-white/5 hover:bg-white/10 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-900'}`}
              title="Toggle Theme"
            >
              <span className="material-symbols-outlined text-sm">
                {isDarkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              onClick={onLogout}
              className="flex items-center justify-center py-3 rounded-xl transition-colors bg-red-500/10 hover:bg-red-500/20 text-red-500 border border-red-500/20"
              title="Logout"
            >
              <span className="material-symbols-outlined text-sm">logout</span>
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto relative pb-24 lg:pb-0">
        <header
          className={`h-16 lg:h-24 flex items-center justify-between px-4 lg:px-12 sticky top-0 z-40 backdrop-blur-3xl border-b transition-colors duration-300 ${isDarkMode ? 'bg-surface-dark/60 border-white/5' : 'bg-white/60 border-slate-200 shadow-sm'}`}
        >
          <div className="flex items-center gap-4 min-w-0">
            <button
              onClick={() => setIsMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-white/10 transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-xl">menu</span>
            </button>
            <div className="flex flex-col min-w-0">
              <h2
                className={`text-base lg:text-2xl font-bold tracking-tight truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              >
                {activeTab}
              </h2>
              <div className="hidden lg:flex items-center gap-2 mt-1">
                <span className="size-2 rounded-full bg-glass-teal animate-pulse"></span>
                <p
                  className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-300' : 'text-slate-500'}`}
                >
                  {settings?.name || 'NOIDA INTERNATIONAL UNIVERSITY'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              <select
                className={`px-3 py-1.5 rounded-xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-900 border-white/20 text-white' : 'bg-white border-slate-200 text-slate-900 shadow-sm'}`}
                value={`${viewFilter.type}|${viewFilter.session}`}
                onChange={(e) => {
                  const [type, session] = e.target.value.split('|');
                  setViewFilter({ type: type, session });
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
            </div>
            <div
              className={`hidden lg:block h-8 w-px ${isDarkMode ? 'bg-white/10' : 'bg-slate-200'}`}
            ></div>
            <img
              src={
                settings?.logoUrl || 'https://niu.edu.in/wp-content/uploads/2021/10/NIU-logo-1.png'
              }
              className={`size-8 lg:size-10 object-contain rounded-lg p-0.5 lg:p-1 ${isDarkMode ? 'bg-white/5' : 'bg-slate-100'}`}
              alt="Logo"
            />
          </div>
        </header>

        <div className="p-4 lg:p-12 space-y-8 lg:space-y-12 max-w-[1700px] mx-auto w-full">
          {activeTab === 'Oversight' && (
            <OversightTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
          )}

          {activeTab === 'Settings' && <SettingsTab isDarkMode={isDarkMode} />}

          {activeTab === 'Data Downloads' && (
            <DataDownloadsTab isDarkMode={isDarkMode} viewCourses={viewCourses} />
          )}

          {activeTab === 'Analytics' && (
            <AnalyticsTab
              isDarkMode={isDarkMode}
              viewCourses={viewCourses}
              filteredStudents={filteredStudents}
              assessments={assessments}
              marks={marks}
              submissions={submissions}
            />
          )}

          {activeTab === 'Activity Audit' && (
            <ActivityAuditTab isDarkMode={isDarkMode} auditLogs={auditLogs} />
          )}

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

      {/* Mobile Menu Overlay */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
        />
      )}
    </div>
  );
};

export default AdminPortal;
