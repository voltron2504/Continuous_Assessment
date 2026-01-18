
import React, { useState, useEffect } from 'react';
import { Role, UniversitySettings } from '../types';

interface GatewayProps {
  onLogin: (role: Role, data: any) => void;
  settings: UniversitySettings;
  onToggleTheme: () => void;
  isDarkMode: boolean;
}

const Gateway: React.FC<GatewayProps> = ({ onLogin, settings, onToggleTheme, isDarkMode }) => {
  const [activeTab, setActiveTab] = useState<Role>('faculty');
  const [inputValue, setInputValue] = useState('');
  const [passwordValue, setPasswordValue] = useState('');
  const [showMockGoogle, setShowMockGoogle] = useState(false);

  useEffect(() => {
    if (activeTab === 'admin') {
      setInputValue('0000');
    } else {
      setInputValue('');
      setPasswordValue('');
    }
  }, [activeTab]);

  const handleEnter = () => {
    if (activeTab === 'admin') onLogin('admin', { password: inputValue });
    if (activeTab === 'faculty') {
       setShowMockGoogle(true);
    }
    if (activeTab === 'student') onLogin('student', { prfId: inputValue, password: passwordValue });
  };

  const handleMockGoogleLogin = (mockEmail: string) => {
    onLogin('faculty', { email: mockEmail });
    setShowMockGoogle(false);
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
    <div className="min-h-screen flex items-center justify-center bg-slate-900 md:p-10 font-sans transition-colors duration-500">
      
      <div className="w-full max-w-6xl flex flex-col md:flex-row min-h-[700px] bg-white rounded-3xl shadow-2xl overflow-hidden relative">
        <div className="hidden md:flex md:w-5/12 geometric-bg relative items-center justify-center p-12 overflow-hidden">
          <div className="geo-shape shape-1"></div>
          <div className="geo-shape shape-2"></div>
          <div className="geo-shape shape-3"></div>
          
          <div className="absolute right-0 top-1/2 -translate-y-1/2 flex flex-col items-end">
            <div 
              onClick={() => setActiveTab('faculty')}
              className={`folder-tab ${activeTab === 'faculty' ? 'folder-tab-active' : 'folder-tab-inactive'}`}
            >
              <span className="tab-text">Faculty</span>
            </div>
            <div 
              onClick={() => setActiveTab('student')}
              className={`folder-tab ${activeTab === 'student' ? 'folder-tab-active' : 'folder-tab-inactive'}`}
            >
              <span className="tab-text">Student</span>
            </div>
            <div 
              onClick={() => setActiveTab('admin')}
              className={`folder-tab ${activeTab === 'admin' ? 'folder-tab-active' : 'folder-tab-inactive'}`}
            >
              <span className="tab-text">Admin</span>
            </div>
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

        <div className="w-full md:w-7/12 bg-white flex flex-col items-center justify-between p-8 md:p-16 lg:p-20 relative">
          <div className="w-full flex flex-col items-center mb-8">
            <div className="w-[68px] h-[68px] rounded-2xl flex items-center justify-center mb-4 overflow-hidden">
               {settings.logoUrl ? (
                 <img src={settings.logoUrl} alt="University Logo" className="w-full h-full object-contain" />
               ) : (
                 <div className="w-full h-full bg-teal-accent flex items-center justify-center">
                    <span className="material-symbols-outlined text-white text-3xl">analytics</span>
                 </div>
               )}
            </div>
            <h2 className="text-xl font-bold tracking-tight text-charcoal font-sans uppercase text-center max-w-[250px]">
              {settings.name}
            </h2>
            <div className="w-12 h-1 bg-teal-accent/20 mt-2 rounded-full"></div>
          </div>

          <div className="w-full max-sm px-4 md:max-w-sm space-y-10">
            <div className="text-center md:text-left">
              <h3 className="text-3xl font-serif font-bold text-slate-800">{getTabLabel()}</h3>
              <p className="text-slate-400 text-sm mt-2">Secure access for authorized institutional users</p>
            </div>

            <div className="space-y-6">
              {activeTab === 'faculty' ? (
                <button 
                  onClick={() => setShowMockGoogle(true)}
                  className="w-full flex items-center justify-center gap-4 bg-white border-2 border-slate-100 px-6 py-4 rounded-xl transition-all duration-300 shadow-sm hover:border-teal-accent hover:shadow-md hover:-translate-y-0.5 group"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"></path>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"></path>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"></path>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"></path>
                  </svg>
                  <span className="font-semibold text-slate-700">Continue with Google</span>
                </button>
              ) : (
                <div className="space-y-4">
                  <div className="relative">
                    <input 
                      className="w-full border-t-0 border-l-0 border-r-0 border-b border-gray-200 focus:border-teal-accent focus:ring-0 px-0 py-3 text-slate-700 placeholder:text-gray-400 transition-colors bg-transparent outline-none" 
                      placeholder={activeTab === 'student' ? 'PRF ID (e.g. 2025-PRF-101)' : 'Administrative PIN'} 
                      type="text"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                    />
                  </div>
                  {activeTab === 'student' && (
                    <div className="relative">
                      <input 
                        className="w-full border-t-0 border-l-0 border-r-0 border-b border-gray-200 focus:border-teal-accent focus:ring-0 px-0 py-3 text-slate-700 placeholder:text-gray-400 transition-colors bg-transparent outline-none" 
                        placeholder="Password" 
                        type="password"
                        value={passwordValue}
                        onChange={(e) => setPasswordValue(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleEnter()}
                      />
                    </div>
                  )}
                  <button 
                    onClick={handleEnter}
                    className="w-full bg-charcoal text-white px-6 py-4 rounded-xl font-semibold transition-all duration-300 shadow-lg hover:bg-slate-deep hover:shadow-xl hover:-translate-y-0.5"
                  >
                    Enter Portal
                  </button>
                </div>
              )}
            </div>

            <div className="pt-4 text-center">
              <div className="relative group cursor-pointer inline-flex items-center gap-2">
                <div className="text-teal-accent hover:text-teal-glow transition-colors flex items-center justify-center size-8 rounded-full hover:bg-teal-50">
                  <span className="material-symbols-outlined text-xl">info</span>
                </div>
                <span className="text-xs font-medium text-teal-accent">Need Support?</span>
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 px-4 py-2 bg-slate-900 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-all duration-200 pointer-events-none border border-slate-700 shadow-xl transform translate-y-2 group-hover:translate-y-0 z-30">
                  Contact: {settings.supportEmail || 'helpdesk@university.edu'}
                  <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 bg-slate-900 border-r border-b border-slate-700 rotate-45"></div>
                </div>
              </div>
            </div>
          </div>

          <div className="w-full mt-12 pt-8 border-t border-slate-50">
            <div className="text-center">
              <p className="text-[10px] font-bold tracking-[0.25em] uppercase text-gray-400">
                DEVELOPED BY NAMAN SONI
              </p>
            </div>
          </div>
        </div>
      </div>

      {showMockGoogle && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
           <div className="bg-white rounded-3xl w-full max-w-md p-10 shadow-2xl relative overflow-hidden">
              <div className="flex justify-between items-center mb-8">
                 <div className="flex items-center gap-2">
                   <svg className="w-6 h-6" viewBox="0 0 24 24">
                     <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"></path>
                     <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"></path>
                     <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" fill="#FBBC05"></path>
                     <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"></path>
                   </svg>
                   <span className="font-bold text-slate-700">Google Mock Login</span>
                 </div>
                 <button onClick={() => setShowMockGoogle(false)} className="text-slate-400 hover:text-slate-600"><span className="material-symbols-outlined">close</span></button>
              </div>
              <p className="text-sm text-slate-500 mb-6 font-medium">Please enter your institutional Gmail address to proceed with OAuth simulation.</p>
              <div className="space-y-6">
                <input 
                  type="email" 
                  id="mock-email"
                  className="w-full border-2 border-slate-100 rounded-xl px-5 py-4 focus:border-teal-accent outline-none text-slate-700 font-bold"
                  placeholder="name@niu.edu.in"
                  autoFocus
                />
                <button 
                  onClick={() => {
                    const email = (document.getElementById('mock-email') as HTMLInputElement).value;
                    handleMockGoogleLogin(email);
                  }}
                  className="w-full bg-[#4285F4] text-white py-4 rounded-xl font-bold hover:brightness-105 transition-all shadow-lg"
                >
                  Verify Identity
                </button>
              </div>
           </div>
        </div>
      )}
    </div>
  );
};

export default Gateway;
