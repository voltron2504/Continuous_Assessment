import React, { useState, useEffect } from 'react';
import { Role, UniversitySettings } from '../../../shared/types/types';
import { APP_VERSION } from '../../../shared/types/types';
import { CHANGELOG } from '../../../shared/constants/changelog';
import { DevGatewayUI } from '../../../shared/components/DevUI';
import { googleSignIn } from '../services/authService';
import { toastError } from '../../../shared/utils/toast';

interface GatewayProps {
  onLogin: (role: Role, data: any) => Promise<{ success: boolean; errorType?: string }>;
  settings: UniversitySettings;
  onToggleTheme: () => void;
  isDarkMode: boolean;
  pendingRoute?: 'admin' | 'faculty' | 'student' | null;
}

const Gateway: React.FC<GatewayProps> = ({
  onLogin,
  settings,
  onToggleTheme: _onToggleTheme,
  isDarkMode: _isDarkMode,
  pendingRoute,
}) => {
  const [activeTab, setActiveTab] = useState<Role>(pendingRoute || 'faculty');
  const showAllPortals = !pendingRoute || pendingRoute === 'admin';
  const visibleRoles: Role[] = showAllPortals ? ['faculty', 'student', 'admin'] : [pendingRoute];
  const [inputValue, setInputValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorType, setErrorType] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [showInfoTooltip, setShowInfoTooltip] = useState(false);
  const [showChangelogModal, setShowChangelogModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Auto-select tab based on pending route from URL
  useEffect(() => {
    if (pendingRoute) {
      setActiveTab(pendingRoute);
    }
  }, [pendingRoute]);

  useEffect(() => {
    // Trigger entrance animation
    setTimeout(() => setIsVisible(true), 100);
  }, []);

  useEffect(() => {
    setInputValue('');
    setPasswordValue('');
    setErrorType(null);
  }, [activeTab]);

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      const email = await googleSignIn();
      const res = await onLogin('faculty', { email });
      if (!res.success) {
        setErrorType(res.errorType || 'unauthorized');
        toastError('Institutional access denied for this account.');
      }
    } catch (error: any) {
      console.error('Auth Error:', error);
      if (error.code === 'auth/popup-closed-by-user') {
        // User cancelled intentionally; avoid noisy errors.
      } else if (error.code === 'auth/network-request-failed') {
        toastError(
          `Firebase Auth network check failed. Verify internet/VPN and add this domain to Firebase Authorized Domains: ${window.location.hostname}`,
        );
      } else if (error.code === 'auth/unauthorized-domain') {
        toastError(
          `This domain is not authorized for Google Sign-In. Add ${window.location.hostname} in Firebase Console -> Authentication -> Settings -> Authorized domains.`,
        );
      } else {
        toastError('Authentication failed. Please try again.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnter = async () => {
    setErrorType(null);
    let res;
    if (activeTab === 'admin') res = await onLogin('admin', { password: inputValue });
    else if (activeTab === 'faculty') {
      handleGoogleLogin();
      return;
    } else if (activeTab === 'student')
      res = await onLogin('student', { prfId: inputValue, password: passwordValue });

    if (res && !res.success) {
      setErrorType(res.errorType || 'unknown');
    }
  };

  const getTabLabel = () => {
    switch (activeTab) {
      case 'faculty':
        return 'Faculty Portal';
      case 'student':
        return 'Student Portal';
      case 'admin':
        return 'Admin Portal';
      default:
        return 'Portal Access';
    }
  };

  return (
    <div className="h-[100dvh] flex items-center justify-center bg-[#030712] md:p-10 font-sans overflow-hidden relative">
      {/* Static Gradient Background - No animations for maximum performance */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        {/* Primary gradient mesh - fully static */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1200px] h-[1200px] rounded-full bg-gradient-to-br from-teal-600/15 via-cyan-500/10 to-transparent blur-2xl" />
        {/* Static accent gradients - no blur for better performance */}
        <div className="absolute top-[10%] left-[10%] w-[300px] h-[300px] rounded-full bg-gradient-to-br from-violet-600/10 to-transparent" />
        <div className="absolute bottom-[10%] right-[10%] w-[300px] h-[300px] rounded-full bg-gradient-to-br from-rose-500/10 to-transparent" />
        {/* Subtle gradient overlay - static */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#030712] via-transparent to-[#030712]/70" />
      </div>

      {/* Main Card Container */}
      <div
        className={`w-full max-w-6xl flex flex-col md:flex-row h-full md:h-auto md:min-h-[700px] overflow-hidden relative z-10 transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        {/* Card Wrapper - reduced blur for performance */}
        <div className="w-full h-full md:h-auto flex flex-col md:flex-row md:rounded-[2.5rem] overflow-hidden backdrop-blur-md bg-white/[0.03] border border-white/[0.08] shadow-[0_25px_80px_-12px_rgba(0,0,0,0.7)]">
          {/* Desktop Sidebar - static shapes, no animations */}
          <div className="hidden md:flex md:w-5/12 relative items-center justify-center p-12 overflow-hidden bg-gradient-to-br from-slate-900/90 via-slate-800/70 to-slate-900/90 border-r border-white/[0.05]">
            {/* Static geometric shapes - no animations */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div className="geo-shape shape-1" />
              <div className="geo-shape shape-2" />
              <div className="geo-shape shape-3" />
            </div>

            {/* Glassmorphism inner glow */}
            <div className="absolute inset-0 bg-gradient-to-br from-teal-500/10 via-transparent to-cyan-500/5" />

            {/* Tab Navigation */}
            {showAllPortals && (
              <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-end z-20">
                {visibleRoles.map((role) => (
                  <div
                    key={role}
                    onClick={() => setActiveTab(role as Role)}
                    className={`folder-tab cursor-pointer transition-all duration-200 ${
                      activeTab === role
                        ? 'folder-tab-active bg-white/95 text-teal-600 shadow-[-8px_0_20px_rgba(20,184,166,0.2)]'
                        : 'folder-tab-inactive bg-white/[0.08] text-white/50 hover:bg-white/[0.15] hover:text-white/80 border-l border-white/10'
                    }`}
                  >
                    <span className="tab-text uppercase">{role}</span>
                  </div>
                ))}
              </div>
            )}
            {/* Single portal indicator for locked portal links */}
            {!showAllPortals && (
              <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-end z-20">
                <div className="folder-tab folder-tab-active bg-white/95 text-teal-600 shadow-[-8px_0_20px_rgba(20,184,166,0.2)]">
                  <span className="tab-text uppercase">{pendingRoute}</span>
                </div>
              </div>
            )}

            {/* Sidebar Content */}
            <div className="relative z-10 text-white space-y-6">
              <h1 className="text-5xl font-serif font-bold leading-tight animate-text-glow">
                Empowering <br />
                Institutional <br />
                Growth.
              </h1>
              <p className="text-teal-100/60 text-lg max-w-xs font-light leading-relaxed">
                Streamlining internal assessments with precision and ease.
              </p>
            </div>
          </div>

          {/* Login Form Area - reduced blur */}
          <div className="w-full md:w-7/12 bg-gradient-to-br from-white/[0.95] via-white/[0.9] to-slate-50/[0.95] md:bg-gradient-to-br md:from-white/95 md:via-white/90 md:to-slate-50/95 flex flex-col items-center justify-center gap-8 py-10 px-6 md:p-16 lg:p-20 relative h-full overflow-y-auto">
            {/* Header with Logo - simplified animation */}
            <div
              className={`w-full flex flex-col items-center mb-0 md:mb-12 relative z-10 transition-opacity duration-300 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
            >
              <div className="w-14 h-14 md:w-[72px] md:h-[72px] rounded-2xl flex items-center justify-center mb-3 md:mb-4 overflow-hidden bg-gradient-to-br from-white to-slate-50 shadow-lg shadow-teal-500/10 p-1 border border-slate-100/80">
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    alt="University Logo"
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-teal-500 to-teal-600 rounded-xl flex items-center justify-center">
                    <span className="material-symbols-outlined text-white text-2xl md:text-3xl">
                      analytics
                    </span>
                  </div>
                )}
              </div>
              <h2 className="text-xs md:text-lg font-bold tracking-[0.15em] text-slate-800 font-sans uppercase text-center max-w-[280px] leading-snug">
                {settings.name}
              </h2>
              <div className="w-10 h-1 bg-gradient-to-r from-teal-400 to-cyan-400 mt-2 rounded-full" />
            </div>

            {/* Mobile Tab Switcher */}
            {showAllPortals && (
              <div
                className={`md:hidden w-full max-w-xs bg-slate-900/5 p-1.5 rounded-2xl flex mb-6 border border-slate-200/50 shadow-md shrink-0 transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
              >
                {visibleRoles.map((role) => (
                  <button
                    key={role}
                    onClick={() => setActiveTab(role as Role)}
                    className={`flex-1 py-3 rounded-xl text-[9px] font-semibold uppercase tracking-wide transition-all duration-150 ${
                      activeTab === role
                        ? 'bg-white text-teal-600 shadow-md'
                        : 'text-slate-400 hover:text-slate-600 hover:bg-white/50'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            )}
            {/* Single portal badge for locked portal links (mobile) */}
            {!showAllPortals && (
              <div
                className={`md:hidden w-full max-w-xs mb-6 transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
              >
                <div className="bg-gradient-to-r from-teal-500 to-cyan-500 text-white py-3 px-6 rounded-2xl text-center">
                  <span className="text-[10px] font-semibold uppercase tracking-wide">
                    {getTabLabel()}
                  </span>
                </div>
              </div>
            )}

            {/* Form Container */}
            <div
              className={`w-full max-w-sm px-0 space-y-6 md:space-y-12 flex-1 flex flex-col justify-center relative z-10 transition-opacity duration-200 ${isVisible ? 'opacity-100' : 'opacity-0'}`}
            >
              <div className="text-center md:text-left">
                <h3 className="text-xl md:text-3xl font-serif font-bold text-slate-900 leading-tight">
                  {getTabLabel()}
                </h3>
                <p className="text-slate-400 text-[10px] md:text-sm mt-1 font-medium">
                  Authorized Institutional Access
                </p>
              </div>

              <div className="space-y-4 md:space-y-8">
                {activeTab === 'faculty' ? (
                  <button
                    onClick={handleGoogleLogin}
                    disabled={isLoading}
                    className={`w-full flex items-center justify-center gap-3 md:gap-4 bg-white/80 backdrop-blur-sm border-2 border-slate-100 px-4 py-4 md:px-6 md:py-5 rounded-xl md:rounded-2xl transition-all duration-300 shadow-lg shadow-slate-200/50 hover:border-teal-400 hover:shadow-xl hover:shadow-teal-500/20 hover:-translate-y-1 group ${isLoading ? 'opacity-50' : ''}`}
                  >
                    <img
                      src="https://www.svgrepo.com/show/475656/google-color.svg"
                      className="w-5 h-5 md:w-6 md:h-6 group-hover:scale-110 transition-transform"
                      alt="Google"
                    />
                    <span className="font-bold text-slate-700 tracking-tight text-xs md:text-base">
                      {isLoading ? 'Authenticating...' : 'Sign in with Google'}
                    </span>
                  </button>
                ) : (
                  <div className="space-y-4 md:space-y-6">
                    <div className="relative group">
                      <input
                        className={`w-full border-t-0 border-l-0 border-r-0 border-b-2 bg-transparent px-0 py-3 md:py-4 text-sm md:text-lg text-slate-800 font-bold placeholder:text-slate-300 placeholder:font-medium transition-all outline-none focus:ring-0 ${
                          activeTab === 'student' && errorType === 'prf'
                            ? 'border-red-500'
                            : 'border-slate-200 focus:border-teal-500'
                        }`}
                        placeholder={
                          activeTab === 'student'
                            ? 'PRF ID (Institutional ID)'
                            : 'Administrative PIN'
                        }
                        type={activeTab === 'admin' ? 'password' : 'text'}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleEnter()}
                      />
                      {activeTab === 'student' && errorType === 'prf' && (
                        <span className="material-symbols-outlined absolute right-0 top-1/2 -translate-y-1/2 text-red-500 text-lg animate-bounce">
                          error
                        </span>
                      )}
                    </div>
                    {activeTab === 'student' && (
                      <div className="relative group">
                        <input
                          className={`w-full border-t-0 border-l-0 border-r-0 border-b-2 bg-transparent px-0 py-3 md:py-4 text-sm md:text-lg text-slate-800 font-bold placeholder:text-slate-300 placeholder:font-medium transition-all outline-none focus:ring-0 ${
                            errorType === 'password'
                              ? 'border-red-500'
                              : 'border-slate-200 focus:border-teal-500'
                          }`}
                          placeholder="Security Password"
                          type={showPassword ? 'text' : 'password'}
                          value={passwordValue}
                          onChange={(e) => setPasswordValue(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && handleEnter()}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 hover:text-teal-500 transition-colors"
                        >
                          <span className="material-symbols-outlined text-lg">
                            {showPassword ? 'visibility' : 'visibility_off'}
                          </span>
                        </button>
                        {errorType === 'password' && (
                          <span className="material-symbols-outlined absolute right-8 top-1/2 -translate-y-1/2 text-red-500 text-lg animate-bounce">
                            lock_reset
                          </span>
                        )}
                      </div>
                    )}
                    {activeTab === 'admin' && errorType === 'admin' && (
                      <p className="text-[9px] text-red-500 font-bold uppercase tracking-wide text-center">
                        Invalid Administrative Credentials
                      </p>
                    )}
                    <button
                      onClick={handleEnter}
                      className="w-full bg-gradient-to-r from-slate-900 to-slate-800 text-white px-6 py-4 md:py-5 rounded-xl md:rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all duration-300 shadow-2xl shadow-slate-900/30 hover:shadow-teal-500/20 hover:-translate-y-1 active:scale-[0.98] mt-2 relative overflow-hidden group"
                    >
                      <span className="relative z-10">Enter Portal</span>
                      <div className="absolute inset-0 bg-gradient-to-r from-teal-600 to-cyan-600 opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    </button>

                    <DevGatewayUI settings={settings} onLogin={onLogin} />
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Bar: Version & Info Icon */}
            <div className="absolute bottom-4 left-0 right-0 flex justify-center items-center gap-2">
              <span className="text-[10px] font-bold text-black tracking-widest uppercase">
                {CHANGELOG[0]?.version || 'v1.0'}
                {APP_VERSION > 0 && (
                  <span className="ml-1 opacity-70">· build {APP_VERSION}</span>
                )}
              </span>

              {/* Info Icon with Tooltip */}
              <div className="relative">
                <button
                  onClick={() => setShowInfoTooltip(!showInfoTooltip)}
                  onBlur={() => setTimeout(() => setShowInfoTooltip(false), 200)}
                  className={`size-5 rounded-full flex items-center justify-center transition-all duration-300 ${showInfoTooltip ? 'bg-teal-500 text-white' : 'bg-slate-200 text-slate-500 hover:bg-slate-300'}`}
                >
                  <span className="material-symbols-outlined text-[12px]">info</span>
                </button>
                {showInfoTooltip && (
                  <div className="absolute bottom-8 left-1/2 -translate-x-1/2 w-64 p-4 rounded-xl bg-white shadow-2xl border border-slate-100 animate-fade-in z-50 text-left">
                    <p className="text-[10px] text-slate-400 font-medium mb-2">Need Technical Assistance?</p>
                    <a
                      href={`mailto:${settings.supportEmail || 'admin@niu.edu'}`}
                      className="text-teal-500 font-bold text-xs hover:underline block mb-4"
                    >
                      {settings.supportEmail || 'admin@niu.edu'}
                    </a>
                    
                    <button
                      onMouseDown={(e) => {
                        // use onMouseDown instead of onClick so it fires before onBlur of the info button
                        e.stopPropagation();
                        setShowInfoTooltip(false);
                        setShowChangelogModal(true);
                      }}
                      className="block text-[11px] font-bold text-black hover:underline mt-1 text-left w-full"
                    >
                      Bug fixes {CHANGELOG[0]?.version || 'v1.0'}
                    </button>

                    <div className="pt-3 mt-4 border-t border-slate-100">
                      <p className="text-[9px] font-black tracking-[0.2em] uppercase text-slate-300">
                        Developed by Naman Soni
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Changelog Modal */}
      {showChangelogModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-6">
          <div 
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm animate-fade-in" 
            onClick={() => setShowChangelogModal(false)}
          />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl animate-fade-in overflow-hidden flex flex-col max-h-[85vh]">
            <div className="relative flex items-center p-4 border-b border-slate-100 bg-slate-50/80 backdrop-blur-md">
              <button 
                onClick={() => setShowChangelogModal(false)}
                className="size-8 flex items-center justify-center rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 hover:text-slate-800 transition-colors z-10"
                aria-label="Close"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
              <h3 className="text-sm font-bold text-slate-700 uppercase tracking-widest absolute left-1/2 -translate-x-1/2">
                Release Notes
              </h3>
            </div>
            
            <div className="p-6 overflow-y-auto bg-white/50">
                {CHANGELOG.map((entry, i) => (
                  <div key={entry.version}>
                    {i === 0 && (
                      <div className="flex items-center gap-3 mb-4">
                        <span className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest bg-teal-500 text-white rounded-full shadow-sm shadow-teal-500/20">
                          Latest — {entry.version}
                        </span>
                        <span className="text-xs text-slate-400 font-medium">{entry.date}</span>
                      </div>
                    )}
                    {i > 0 && (
                      <div className="flex items-center gap-3 mb-3 mt-8">
                        <span className="text-sm font-bold text-slate-700 tracking-wide">{entry.version}</span>
                        <span className="text-[10px] uppercase tracking-widest font-black text-slate-300">{entry.date}</span>
                      </div>
                    )}
                    <ul className="space-y-2">
                      {entry.fixes.map((fix, j) => (
                        <li key={j} className="flex items-start gap-3 bg-slate-50 text-slate-600 p-3 rounded-xl border border-slate-100">
                          <span className="material-symbols-outlined text-teal-500 text-[16px] mt-0.5 flex-shrink-0">task_alt</span>
                          <span className="text-[13px] leading-relaxed font-medium">{fix}</span>
                        </li>
                      ))}
                    </ul>
                    {i < CHANGELOG.length - 1 && <div className="mt-8 border-t-2 border-dashed border-slate-100" />}
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Inline Styles - Simplified for performance */}
      <style>{`
        /* Simple fade-in animation */
        @keyframes fade-in {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        .animate-fade-in { animation: fade-in 0.15s ease-out forwards; }
        
        .geo-shape {
          position: absolute;
          transform: rotate(-45deg);
        }
        
        .shape-1 {
          width: 150%;
          height: 100%;
          background: linear-gradient(135deg, rgba(13, 148, 136, 0.6) 0%, rgba(30, 41, 59, 0.3) 100%);
          top: -20%;
          left: -50%;
          border-radius: 80px;
        }
        
        .shape-2 {
          width: 120%;
          height: 80%;
          background: linear-gradient(135deg, rgba(20, 184, 166, 0.4) 0%, rgba(13, 148, 136, 0.2) 100%);
          top: 10%;
          left: -40%;
          border-radius: 60px;
        }
        
        .shape-3 {
          width: 100%;
          height: 60%;
          background: rgba(3, 7, 18, 0.4);
          top: 40%;
          left: -30%;
          border-radius: 40px;
        }
        
        .folder-tab {
          display: flex;
          align-items: center;
          justify-content: center;
          width: 3rem;
          height: 8rem;
          border-radius: 1rem 0 0 1rem;
          margin-bottom: 0.25rem;
          position: relative;
          transition: all 0.4s cubic-bezier(0.4, 0, 0.2, 1);
        }
        
        .folder-tab-active {
          width: 3.5rem;
          margin-right: -1px;
          z-index: 20;
        }
        
        .folder-tab-inactive {
          z-index: 10;
        }
        
        .tab-text {
          font-size: 10px;
          font-weight: 900;
          letter-spacing: 0.2em;
          writing-mode: vertical-lr;
          transform: rotate(180deg);
          white-space: nowrap;
        }
      `}</style>
    </div>
  );
};

export default Gateway;
