
import React, { useState, useEffect } from 'react';
import { Role, UniversitySettings } from '../types';

interface GatewayProps {
  onLogin: (role: Role, data: any) => { success: boolean; errorType?: string };
  settings: UniversitySettings;
  onToggleTheme: () => void;
  isDarkMode: boolean;
}

// Global Firebase access
declare var firebase: any;

const Gateway: React.FC<GatewayProps> = ({ onLogin, settings, onToggleTheme, isDarkMode }) => {
  const [activeTab, setActiveTab] = useState<Role>('faculty');
  const [inputValue, setInputValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorType, setErrorType] = useState<string | null>(null);

  useEffect(() => {
    setInputValue('');
    setPasswordValue('');
    setErrorType(null);
  }, [activeTab]);

  const handleGoogleLogin = async () => {
    if (typeof firebase === 'undefined' || !firebase.apps.length) {
      alert("Firebase is not initialized. Please configure your Firebase keys in index.html.");
      return;
    }

    setIsLoading(true);
    const provider = new firebase.auth.GoogleAuthProvider();
    
    try {
      const result = await firebase.auth().signInWithPopup(provider);
      const email = result.user.email;
      const res = onLogin('faculty', { email });
      if (!res.success) {
        setErrorType(res.errorType || 'unauthorized');
        alert("Institutional access denied for this account.");
      }
    } catch (error: any) {
      console.error("Auth Error:", error);
      if (error.code !== 'auth/popup-closed-by-user') {
        alert("Authentication failed: " + error.message);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnter = () => {
    setErrorType(null);
    let res;
    if (activeTab === 'admin') res = onLogin('admin', { password: inputValue });
    else if (activeTab === 'faculty') {
      handleGoogleLogin();
      return;
    }
    else if (activeTab === 'student') res = onLogin('student', { prfId: inputValue, password: passwordValue });

    if (res && !res.success) {
      setErrorType(res.errorType || 'unknown');
    }
  };

  const getTabLabel = () => {
    switch (activeTab) {
      case 'faculty': return 'Faculty Portal';
      case 'student': return 'Student Portal';
      case 'admin': return 'Admin Portal';
      default: return 'Portal Access';
    }
  };

  return (
    <div className="h-[100dvh] flex items-center justify-center bg-[#0f172a] md:p-10 font-sans transition-colors duration-500 overflow-hidden">
      <div className="w-full max-w-6xl flex flex-col md:flex-row h-full md:h-auto md:min-h-[700px] bg-white md:rounded-[2.5rem] shadow-2xl overflow-hidden relative">
        
        {/* Desktop Sidebar / Geometric Art */}
        <div className="hidden md:flex md:w-5/12 geometric-bg relative items-center justify-center p-12 overflow-hidden">
          <div className="geo-shape shape-1"></div>
          <div className="geo-shape shape-2"></div>
          <div className="geo-shape shape-3"></div>
          
          <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-end z-20">
            {['faculty', 'student', 'admin'].map((role) => (
              <div 
                key={role}
                onClick={() => setActiveTab(role as Role)}
                className={`folder-tab ${activeTab === role ? 'folder-tab-active' : 'folder-tab-inactive'}`}
              >
                <span className="tab-text uppercase">{role}</span>
              </div>
            ))}
          </div>

          <div className="relative z-10 text-white space-y-6">
            <h1 className="text-5xl font-serif font-bold leading-tight">
              Empowering <br/>Institutional <br/>Growth.
            </h1>
            <p className="text-teal-100/70 text-lg max-w-xs font-light leading-relaxed">
              Streamlining internal assessments with precision and ease.
            </p>
          </div>
        </div>

        {/* Login Form Area */}
        <div className="w-full md:w-7/12 bg-white flex flex-col items-center justify-between py-6 px-8 md:p-16 lg:p-20 relative h-full">
          
          <div className="w-full flex flex-col items-center mb-4 md:mb-12">
            <div className="w-14 h-14 md:w-[72px] md:h-[72px] rounded-2xl flex items-center justify-center mb-3 md:mb-4 overflow-hidden bg-white shadow-xl shadow-teal-500/10 p-1 border border-slate-100">
               {settings.logoUrl ? (
                 <img src={settings.logoUrl} alt="University Logo" className="w-full h-full object-contain" />
               ) : (
                 <div className="w-full h-full bg-teal-accent flex items-center justify-center">
                    <span className="material-symbols-outlined text-white text-2xl md:text-3xl">analytics</span>
                 </div>
               )}
            </div>
            <h2 className="text-xs md:text-lg font-bold tracking-[0.15em] text-slate-800 font-sans uppercase text-center max-w-[280px] leading-snug">
              {settings.name}
            </h2>
            <div className="w-10 h-1 bg-teal-accent/20 mt-2 rounded-full"></div>
          </div>

          {/* Improved Mobile Tab Switcher - Reduced Margin */}
          <div className="md:hidden w-full max-w-xs bg-slate-50 p-1 rounded-xl flex mb-6 border border-slate-200 shadow-sm shrink-0">
            {['faculty', 'student', 'admin'].map((role) => (
              <button
                key={role}
                onClick={() => setActiveTab(role as Role)}
                className={`flex-1 py-2.5 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all duration-300 ${
                  activeTab === role 
                    ? 'bg-white text-teal-accent shadow-md scale-105' 
                    : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                {role}
              </button>
            ))}
          </div>

          <div className="w-full max-w-sm px-0 space-y-6 md:space-y-12 flex-1 flex flex-col justify-center">
            <div className="text-center md:text-left">
              <h3 className="text-xl md:text-3xl font-serif font-bold text-slate-900 leading-tight">{getTabLabel()}</h3>
              <p className="text-slate-400 text-[10px] md:text-sm mt-1 font-medium">Authorized Institutional Access</p>
            </div>

            <div className="space-y-4 md:space-y-8">
              {activeTab === 'faculty' ? (
                <button 
                  onClick={handleGoogleLogin}
                  disabled={isLoading}
                  className={`w-full flex items-center justify-center gap-3 md:gap-4 bg-white border-2 border-slate-100 px-4 py-4 md:px-6 md:py-5 rounded-xl md:rounded-2xl transition-all duration-300 shadow-sm hover:border-teal-accent hover:shadow-xl hover:-translate-y-1 group ${isLoading ? 'opacity-50' : ''}`}
                >
                  <img src="https://www.svgrepo.com/show/475656/google-color.svg" className="w-5 h-5 md:w-6 md:h-6" alt="Google" />
                  <span className="font-bold text-slate-700 tracking-tight text-xs md:text-base">{isLoading ? 'Authenticating...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <div className="space-y-4 md:space-y-6">
                  <div className="relative group">
                    <input 
                      className={`w-full border-t-0 border-l-0 border-r-0 border-b-2 bg-transparent px-0 py-3 md:py-4 text-sm md:text-lg text-slate-800 font-bold placeholder:text-slate-300 placeholder:font-medium transition-all outline-none focus:ring-0 ${
                        activeTab === 'student' && errorType === 'prf' ? 'border-red-500' : 'border-slate-100 focus:border-teal-accent'
                      }`} 
                      placeholder={activeTab === 'student' ? 'PRF ID (Institutional ID)' : 'Administrative PIN'} 
                      type={activeTab === 'admin' ? 'password' : 'text'}
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleEnter()}
                    />
                    {activeTab === 'student' && errorType === 'prf' && (
                      <span className="material-symbols-outlined absolute right-0 top-1/2 -translate-y-1/2 text-red-500 text-lg animate-bounce">error</span>
                    )}
                  </div>
                  {activeTab === 'student' && (
                    <div className="relative group">
                      <input 
                        className={`w-full border-t-0 border-l-0 border-r-0 border-b-2 bg-transparent px-0 py-3 md:py-4 text-sm md:text-lg text-slate-800 font-bold placeholder:text-slate-300 placeholder:font-medium transition-all outline-none focus:ring-0 ${
                          errorType === 'password' ? 'border-red-500' : 'border-slate-100 focus:border-teal-accent'
                        }`} 
                        placeholder="Security Password" 
                        type="password"
                        value={passwordValue}
                        onChange={(e) => setPasswordValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleEnter()}
                      />
                      {errorType === 'password' && (
                        <span className="material-symbols-outlined absolute right-0 top-1/2 -translate-y-1/2 text-red-500 text-lg animate-bounce">lock_reset</span>
                      )}
                    </div>
                  )}
                  {activeTab === 'admin' && errorType === 'admin' && (
                    <p className="text-[9px] text-red-500 font-bold uppercase tracking-widest text-center">Invalid Administrative Credentials</p>
                  )}
                  <button 
                    onClick={handleEnter}
                    className="w-full bg-slate-900 text-white px-6 py-4 md:py-5 rounded-xl md:rounded-2xl font-black text-[10px] md:text-xs uppercase tracking-[0.2em] transition-all duration-300 shadow-2xl shadow-slate-900/20 hover:bg-slate-800 hover:shadow-teal-accent/20 hover:-translate-y-1 active:scale-95 mt-2"
                  >
                    Enter Portal
                  </button>
                </div>
              )}
            </div>

            <div className="pt-2 text-center shrink-0">
               <p className="text-[10px] text-slate-400 font-medium">Need Technical Assistance?</p>
               <button className="text-teal-accent font-bold text-[10px] uppercase tracking-widest mt-0.5 hover:underline">{settings.supportEmail || 'admin@niu.edu'}</button>
            </div>
          </div>

          <div className="w-full mt-4 pt-4 border-t border-slate-50 flex flex-col items-center shrink-0">
            <p className="text-[9px] font-black tracking-[0.3em] uppercase text-slate-300 hover:text-teal-accent transition-colors duration-500">
              Developed by Naman Soni
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Gateway;
