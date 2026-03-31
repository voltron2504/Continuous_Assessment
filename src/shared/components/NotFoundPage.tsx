import React from 'react';
import { useNavigate } from 'react-router-dom';

export default function NotFoundPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen flex items-center justify-center px-6 bg-slate-950 text-white">
      <div className="max-w-md w-full text-center space-y-6">
        <div className="mx-auto size-20 rounded-full bg-teal-500/10 flex items-center justify-center">
          <span className="material-symbols-outlined text-5xl text-teal-400">explore_off</span>
        </div>

        <div>
          <p className="text-6xl font-black text-teal-400 tracking-tight">404</p>
          <h1 className="mt-2 text-2xl font-bold text-white">Page Not Found</h1>
          <p className="mt-3 text-sm text-slate-400">
            The page you&apos;re looking for doesn&apos;t exist or you don&apos;t have permission to
            access it.
          </p>
        </div>

        <button
          onClick={() => navigate('/', { replace: true })}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-500 text-slate-950 font-bold text-sm uppercase tracking-wide hover:bg-teal-400 transition-all"
        >
          <span className="material-symbols-outlined text-sm">home</span>
          Back to Home
        </button>
      </div>
    </div>
  );
}
