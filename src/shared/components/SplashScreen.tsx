import React, { useEffect, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
  duration?: number;
  universityName?: string;
  logoUrl?: string;
  logoPreloaded?: boolean; // If true, logo is already cached by index.html
}

const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  duration = 2000,
  universityName = 'Continuous Assessment Portal',
  logoUrl,
  logoPreloaded = false,
}) => {
  const [isExiting, setIsExiting] = useState(false);
  // If logo is pre-loaded or no logo URL, consider it ready immediately
  const [logoLoaded, setLogoLoaded] = useState(logoPreloaded || !logoUrl);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    // Only need to load logo if it wasn't pre-loaded by index.html
    if (logoUrl && !logoPreloaded) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => setLogoLoaded(true);
      img.onerror = () => {
        setLogoFailed(true);
        setLogoLoaded(true);
      }; // Continue even if logo fails to load
      img.src = logoUrl;

      // Fail-safe: if the request hangs, continue to the app anyway.
      const logoLoadTimeout = setTimeout(() => {
        setLogoLoaded(true);
      }, 1800);

      return () => {
        clearTimeout(logoLoadTimeout);
      };
    }
  }, [logoUrl, logoPreloaded]);

  useEffect(() => {
    // Only start timer after logo is loaded
    if (!logoLoaded) return;

    const effectiveDuration = Math.max(duration, 2300);

    const exitTimer = setTimeout(() => {
      setIsExiting(true);
    }, effectiveDuration - 500);

    const completeTimer = setTimeout(() => {
      onComplete();
    }, effectiveDuration);

    return () => {
      clearTimeout(exitTimer);
      clearTimeout(completeTimer);
    };
  }, [duration, onComplete, logoLoaded]);

  return (
    <div
      className={`fixed inset-0 z-[9999] flex items-center justify-center overflow-hidden transition-opacity duration-500 ${isExiting ? 'opacity-0' : 'opacity-100'}`}
    >
      {/* Animated Abstract Gradient Background */}
      <div className="absolute inset-0 bg-[#030712]">
        {/* Primary gradient orb */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] rounded-full bg-gradient-to-br from-teal-500/30 via-cyan-500/20 to-transparent blur-3xl animate-pulse-slow" />

        {/* Secondary floating orbs */}
        <div className="absolute top-[10%] left-[15%] w-[300px] h-[300px] rounded-full bg-gradient-to-br from-violet-600/40 to-purple-800/20 blur-2xl animate-float-1" />
        <div className="absolute bottom-[15%] right-[10%] w-[400px] h-[400px] rounded-full bg-gradient-to-br from-rose-500/30 to-pink-800/20 blur-2xl animate-float-2" />
        <div className="absolute top-[60%] left-[5%] w-[250px] h-[250px] rounded-full bg-gradient-to-br from-emerald-500/30 to-teal-700/20 blur-2xl animate-float-3" />
        <div className="absolute top-[20%] right-[20%] w-[200px] h-[200px] rounded-full bg-gradient-to-br from-amber-500/25 to-orange-700/15 blur-2xl animate-float-4" />

        {/* Mesh gradient overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#030712] via-transparent to-[#030712]/50" />

        {/* Animated grid lines */}
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
            backgroundSize: '50px 50px',
            animation: 'grid-move 20s linear infinite',
          }}
        />
      </div>

      {/* Content Container */}
      <div className="relative z-10 flex flex-col items-center">
        {/* Logo with glow effect */}
        <div
          className={`relative mb-10 transition-all duration-700 ${isExiting ? 'scale-110 opacity-0' : 'scale-100 opacity-100'}`}
        >
          {/* Glow ring */}
          <div className="absolute inset-0 w-40 h-40 md:w-48 md:h-48 rounded-3xl bg-gradient-to-br from-teal-400 to-cyan-500 blur-xl opacity-60 animate-pulse" />

          {/* Logo container */}
          <div className="relative w-40 h-40 md:w-48 md:h-48 rounded-3xl bg-gradient-to-br from-slate-800/90 to-slate-900/90 backdrop-blur-xl border border-white/10 shadow-2xl flex items-center justify-center overflow-hidden animate-logo-entrance">
            {logoUrl && !logoFailed ? (
              <img src={logoUrl} alt="Logo" className="w-28 h-28 md:w-36 md:h-36 object-contain" />
            ) : (
              <span className="material-symbols-outlined text-7xl md:text-8xl text-teal-400 animate-icon-float">
                school
              </span>
            )}
          </div>
        </div>

        {/* Welcome Text */}
        <div
          className={`text-center transition-all duration-700 delay-200 ${isExiting ? 'translate-y-4 opacity-0' : 'translate-y-0 opacity-100'}`}
        >
          <h1 className="text-4xl md:text-6xl font-bold text-white mb-4 tracking-tight animate-text-reveal">
            Welcome
          </h1>
          <p className="text-base md:text-xl text-white/70 font-semibold tracking-wide animate-text-reveal-delay max-w-sm md:max-w-lg px-4">
            {universityName}
          </p>
        </div>

        {/* Loading indicator */}
        <div
          className={`mt-10 transition-all duration-500 delay-300 ${isExiting ? 'opacity-0' : 'opacity-100'}`}
        >
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-teal-400 animate-bounce-1" />
            <div className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce-2" />
            <div className="w-2 h-2 rounded-full bg-teal-400 animate-bounce-3" />
          </div>
        </div>
      </div>

      {/* Inline Styles for Animations */}
      <style>{`
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.3; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.5; transform: translate(-50%, -50%) scale(1.1); }
        }
        
        @keyframes float-1 {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          25% { transform: translate(30px, -30px) rotate(5deg); }
          50% { transform: translate(-20px, 20px) rotate(-5deg); }
          75% { transform: translate(20px, 10px) rotate(3deg); }
        }
        
        @keyframes float-2 {
          0%, 100% { transform: translate(0, 0) rotate(0deg); }
          33% { transform: translate(-40px, 20px) rotate(-3deg); }
          66% { transform: translate(30px, -30px) rotate(3deg); }
        }
        
        @keyframes float-3 {
          0%, 100% { transform: translate(0, 0); }
          50% { transform: translate(50px, -40px); }
        }
        
        @keyframes float-4 {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(-30px, 30px) scale(1.1); }
        }
        
        @keyframes grid-move {
          0% { transform: translate(0, 0); }
          100% { transform: translate(50px, 50px); }
        }
        
        @keyframes logo-entrance {
          0% { transform: scale(0.5) rotate(-10deg); opacity: 0; }
          50% { transform: scale(1.1) rotate(3deg); }
          100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        
        @keyframes icon-float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-5px); }
        }
        
        @keyframes text-reveal {
          0% { opacity: 0; transform: translateY(20px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        
        @keyframes bounce-dot {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-8px); }
        }
        
        .animate-pulse-slow { animation: pulse-slow 4s ease-in-out infinite; }
        .animate-float-1 { animation: float-1 8s ease-in-out infinite; }
        .animate-float-2 { animation: float-2 10s ease-in-out infinite; }
        .animate-float-3 { animation: float-3 7s ease-in-out infinite; }
        .animate-float-4 { animation: float-4 9s ease-in-out infinite; }
        .animate-logo-entrance { animation: logo-entrance 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
        .animate-icon-float { animation: icon-float 2s ease-in-out infinite; }
        .animate-text-reveal { animation: text-reveal 0.3s ease-out 0s both; }
        .animate-text-reveal-delay { animation: text-reveal 0.3s ease-out 0.1s both; }
        .animate-bounce-1 { animation: bounce-dot 0.6s ease-in-out infinite; }
        .animate-bounce-2 { animation: bounce-dot 0.6s ease-in-out 0.1s infinite; }
        .animate-bounce-3 { animation: bounce-dot 0.6s ease-in-out 0.2s infinite; }
      `}</style>
    </div>
  );
};

export default SplashScreen;
