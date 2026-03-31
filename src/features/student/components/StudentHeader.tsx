import React from 'react';
import { useAppContext } from '../../../shared/context/AppContext';

interface StudentHeaderProps {
  isDarkMode: boolean;
  activeTab: 'tracks' | 'settings';
  setActiveTab: (tab: 'tracks' | 'settings') => void;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
  isMobile: boolean;
  isTablet: boolean;
}

const StudentHeader: React.FC<StudentHeaderProps> = ({
  isDarkMode,
  activeTab,
  setActiveTab,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
  isMobile,
  isTablet,
}) => {
  const { user, logout: onLogout } = useAppContext();

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase())
      .slice(0, 2)
      .join('');
  };

  return (
    <header
      className={`flex items-center justify-between border-b backdrop-blur-3xl px-5 md:px-12 py-5 sticky top-0 z-50 ${isDarkMode ? 'bg-slate-900/60 border-slate-800' : 'bg-white/60 border-slate-200'}`}
    >
      <div className="flex items-center gap-3 md:gap-4">
        <div className="size-10 bg-primary rounded-xl hidden md:flex items-center justify-center shadow-lg text-slate-950 font-bold text-sm">
          CA
        </div>
        <div className="flex items-center gap-3 md:gap-4">
          <h2 className="text-lg md:text-xl font-black tracking-tighter uppercase">
            Student Portal
          </h2>
          <div
            className={`h-8 w-px hidden sm:block ${isDarkMode ? 'bg-slate-700' : 'bg-slate-300'}`}
          ></div>
          <div className="flex flex-col">
            <h3 className="text-sm md:text-base font-bold tracking-tight">{user?.name}</h3>
            <p
              className={`text-[9px] md:text-[10px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              {user?.prfId} &bull; SEM {user?.semester}
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-6">
        <div
          className={`hidden lg:flex p-1 rounded-xl ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200/50'}`}
        >
          <button
            onClick={() => setActiveTab('tracks')}
            className={`px-4 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wide transition-all ${activeTab === 'tracks' ? (isDarkMode ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}
          >
            Academic Tracks
          </button>
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 rounded-lg text-[10px] font-semibold uppercase tracking-wide transition-all ${activeTab === 'settings' ? (isDarkMode ? 'bg-slate-700 text-white' : 'bg-white text-slate-900 shadow-sm') : 'text-slate-500'}`}
          >
            Profile & Security
          </button>
        </div>
        <button
          onClick={onLogout}
          className="hidden lg:flex items-center justify-center bg-red-500 text-white hover:bg-red-600 px-4 py-2 rounded-xl text-[10px] font-bold uppercase tracking-wide transition-colors shadow-sm"
        >
          Sign Out
        </button>
        {user?.avatar ? (
          <div
            className="aspect-square bg-cover rounded-[1rem] size-12 ring-4 ring-primary/20"
            style={{ backgroundImage: `url('${user.avatar}')` }}
          ></div>
        ) : (
          <div
            className={`aspect-square rounded-[1rem] size-12 ring-4 ring-primary/20 flex items-center justify-center font-bold text-lg ${isDarkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}
          >
            {user ? getInitials(user.name) : 'S'}
          </div>
        )}

        {!(isMobile || isTablet) && (
          <button
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="lg:hidden p-2 rounded-xl hover:bg-slate-200 transition-all flex items-center justify-center"
          >
            <span className="material-symbols-outlined text-3xl">
              {isMobileMenuOpen ? 'close' : 'menu'}
            </span>
          </button>
        )}
      </div>
    </header>
  );
};

export default StudentHeader;
