import React, { useState, useEffect, Suspense } from 'react';
import { Role, User, APP_VERSION } from './shared/types/types';
import Gateway from './features/auth/views/Gateway';
const AdminPortal = React.lazy(() => import('./features/admin/views/AdminPortal'));
const FacultyPortal = React.lazy(() => import('./features/faculty/views/FacultyPortal'));
const StudentPortal = React.lazy(() => import('./features/student/views/StudentPortal'));
const StudentExamRoute = React.lazy(() => import('./features/student/views/StudentExamRoute'));
import SplashScreen from './shared/components/SplashScreen';
import ErrorBoundary from './shared/components/ErrorBoundary';
import NotFoundPage from './shared/components/NotFoundPage';
import bcrypt from 'bcryptjs';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { handleDevLogin } from './shared/utils/devMode';
import { useAppContext } from './shared/context/AppContext';
import ProtectedRoute from './shared/router/ProtectedRoute';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from './shared/services/firebase';

declare global {
  interface Window {
    __PRELOADED_DATA__?: {
      logoUrl: string | null;
      universityName: string | null;
      logoReady: boolean;
    };
  }
}

const getPreloadedData = () => {
  return window.__PRELOADED_DATA__ || { logoUrl: null, universityName: null, logoReady: false };
};

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    setView,
    user,
    setUser,
    isDarkMode,
    setIsDarkMode,
    settings,
    faculty,
    students,
    courses,
    assessments,
    marksMap,
    submissionsMap,
    questionsMap,
    attemptExam,
    changePassword,
    isLoading: isAppContextLoading,
    logout,
  } = useAppContext();

  const [showSplash, setShowSplash] = useState(true);
  const [showReloadNotice, setShowReloadNotice] = useState(false);
  const [pendingRoute, setPendingRoute] = useState<'admin' | 'faculty' | 'student' | null>(null);

  const preloadedData = getPreloadedData();
  const [adminPassword, setAdminPassword] = useState('0000');

  useEffect(() => {
    if (settings.adminPassword) {
      setAdminPassword(settings.adminPassword);
    }
  }, [settings.adminPassword]);

  useEffect(() => {
    if (settings.minAppVersion && APP_VERSION < settings.minAppVersion) {
      setShowReloadNotice(true);
      const timer = setTimeout(() => window.location.reload(), 3000);
      return () => clearTimeout(timer);
    }
  }, [settings.minAppVersion]);

  useEffect(() => {
    const storedSession = sessionStorage.getItem('session');
    if (storedSession) {
      try {
        const { user: storedUser, view: storedView } = JSON.parse(storedSession);
        if (storedUser && storedView) {
          setUser(storedUser);
          setView(storedView);
          if (location.pathname === '/') {
            navigate(`/${storedView}`, { replace: true });
          }
          setShowSplash(false);
        }
      } catch {
        sessionStorage.removeItem('session');
      }
    }
  }, [location.pathname, navigate, setUser, setView]);

  useEffect(() => {
    const path = location.pathname.toLowerCase();
    const portalParam = new URLSearchParams(location.search).get('portal')?.toLowerCase();
    const queryRole =
      portalParam === 'admin' || portalParam === 'faculty' || portalParam === 'student'
        ? portalParam
        : null;
    const routeRole = path.startsWith('/admin')
      ? 'admin'
      : path.startsWith('/faculty')
        ? 'faculty'
        : path.startsWith('/student')
          ? 'student'
          : queryRole;

    setPendingRoute(routeRole);

    if (routeRole && user) {
      setView(routeRole);
      return;
    }

    setView('gateway');
  }, [location.pathname, location.search, setView, user]);

  useEffect(() => {
    const logoUrl = settings.logoUrl || preloadedData.logoUrl;
    if (logoUrl) {
      const setFavicon = (rel: string) => {
        let link = document.querySelector(`link[rel*='${rel}']`) as HTMLLinkElement;
        if (!link) {
          link = document.createElement('link');
          link.rel = rel;
          document.head.appendChild(link);
        }
        link.href = logoUrl;
      };
      setFavicon('icon');
      setFavicon('shortcut icon');
      setFavicon('apple-touch-icon');
    }
  }, [settings.logoUrl, preloadedData.logoUrl]);

  useEffect(() => {
    const appName = settings.name || preloadedData.universityName || 'Continuous Assessment Portal';
    const path = location.pathname.toLowerCase();

    let pageLabel = appName;
    if (path.startsWith('/admin')) pageLabel = `Admin Portal | ${appName}`;
    else if (path.startsWith('/faculty')) pageLabel = `Faculty Portal | ${appName}`;
    else if (path.startsWith('/student/exam/')) pageLabel = `Student Exam | ${appName}`;
    else if (path.startsWith('/student')) pageLabel = `Student Portal | ${appName}`;
    else if (path === '/') pageLabel = appName;

    document.title = pageLabel;
  }, [location.pathname, preloadedData.universityName, settings.name]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  const toggleTheme = () => setIsDarkMode(!isDarkMode);

  const handleLogin = async (
    role: Role,
    data: any,
  ): Promise<{ success: boolean; errorType?: 'prf' | 'password' | 'unauthorized' | 'admin' }> => {
    const devRes = handleDevLogin(role, data, faculty, students);
    if (devRes) {
      setUser(devRes.user as User);
      setView(devRes.view);
      sessionStorage.setItem('session', JSON.stringify({ user: devRes.user, view: devRes.view }));
      navigate(`/${devRes.view}`);
      return { success: true };
    }

    if (role === 'admin') {
      const isHashed = adminPassword.startsWith('$2a$') || adminPassword.startsWith('$2b$');
      const isValid = isHashed
        ? await bcrypt.compare(data.password, adminPassword)
        : data.password === adminPassword;
      if (isValid) {
        const u: User = { name: 'System Admin', role: 'admin' };
        setUser(u);
        setView('admin');
        sessionStorage.setItem('session', JSON.stringify({ user: u, view: 'admin' }));
        navigate('/admin');
        return { success: true };
      }
      return { success: false, errorType: 'admin' };
    } else if (role === 'faculty') {
      // Direct Firestore query — no need for full faculty collection to be loaded
      const facQuery = query(
        collection(db, 'faculty'),
        where('email', '==', data.email.toLowerCase().trim()),
      );
      const facSnap = await getDocs(facQuery);
      if (!facSnap.empty) {
        const authFac: any = { id: facSnap.docs[0].id, ...facSnap.docs[0].data() };
        const u: User = { ...authFac, role: 'faculty' };
        setUser(u);
        setView('faculty');
        sessionStorage.setItem('session', JSON.stringify({ user: u, view: 'faculty' }));
        navigate('/faculty');
        return { success: true };
      }
      return { success: false, errorType: 'unauthorized' };
    } else if (role === 'student') {
      // Direct Firestore query — no need for full students collection to be loaded
      const stuQuery = query(
        collection(db, 'students'),
        where('prfId', '==', data.prfId.trim().toUpperCase()),
      );
      const stuSnap = await getDocs(stuQuery);
      if (!stuSnap.empty) {
        const s: any = { id: stuSnap.docs[0].id, ...stuSnap.docs[0].data() };
        if (s.password === data.password) {
          const u: User = { ...s, role: 'student' };
          setUser(u);
          setView('student');
          sessionStorage.setItem('session', JSON.stringify({ user: u, view: 'student' }));
          navigate('/student');
          return { success: true };
        }
        return { success: false, errorType: 'password' };
      }
      return { success: false, errorType: 'prf' };
    }
    return { success: false };
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (isAppContextLoading) {
    return (
      <SplashScreen
        onComplete={() => {}}
        universityName={settings.name || 'Continuous Assessment Portal'}
        logoUrl={settings.logoUrl}
        logoPreloaded={preloadedData.logoReady}
      />
    );
  }

  return (
    <div className={`min-h-screen ${isDarkMode ? 'dark bg-slate-900' : 'bg-slate-50'}`}>
      {showReloadNotice && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md text-white px-6 text-center">
          <div className="max-w-md animate-pulse">
            <span className="material-symbols-outlined text-6xl text-primary mb-4">cached</span>
            <h2 className="text-2xl font-bold mb-2">Updating Version...</h2>
            <p className="text-slate-400">A critical update has been deployed. Refreshing...</p>
          </div>
        </div>
      )}

      {showSplash && (
        <SplashScreen
          onComplete={() => setShowSplash(false)}
          universityName={settings.name || 'Continuous Assessment Portal'}
          logoUrl={settings.logoUrl}
          logoPreloaded={preloadedData.logoReady}
        />
      )}

      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center">
            <div className="w-12 h-12 border-[3px] border-teal-500/20 border-t-teal-500 rounded-full animate-spin" />
          </div>
        }
      >
        {!showSplash && (
          <Routes>
            <Route
              path="/"
              element={
                <Gateway
                  onLogin={handleLogin}
                  settings={settings}
                  onToggleTheme={toggleTheme}
                  isDarkMode={isDarkMode}
                  pendingRoute={pendingRoute}
                />
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute user={user} requiredRole="admin">
                  <ErrorBoundary boundaryName="Admin Portal" onRecover={() => navigate('/')}>
                    <AdminPortal isDarkMode={isDarkMode} onToggleTheme={toggleTheme} />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/faculty/*"
              element={
                <ProtectedRoute user={user} requiredRole="faculty">
                  <ErrorBoundary boundaryName="Faculty Portal" onRecover={() => navigate('/')}>
                    <FacultyPortal isDarkMode={isDarkMode} onToggleTheme={toggleTheme} />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/exam/:id"
              element={
                <ProtectedRoute user={user} requiredRole="student">
                  <ErrorBoundary boundaryName="Student Exam" onRecover={() => navigate('/student')}>
                    <StudentExamRoute isDarkMode={isDarkMode} onToggleTheme={toggleTheme} />
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route
              path="/student/*"
              element={
                <ProtectedRoute user={user} requiredRole="student">
                  <ErrorBoundary boundaryName="Student Portal" onRecover={() => navigate('/')}>
                    {user && (
                      <StudentPortal
                        user={user}
                        courses={courses}
                        assessments={assessments}
                        marks={marksMap}
                        submissions={submissionsMap}
                        questions={questionsMap}
                        faculty={faculty}
                        isDarkMode={isDarkMode}
                        onToggleTheme={toggleTheme}
                        onLogout={handleLogout}
                        onAttemptExam={attemptExam}
                        onChangePassword={changePassword}
                        settings={settings}
                      />
                    )}
                  </ErrorBoundary>
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        )}
      </Suspense>
    </div>
  );
}
