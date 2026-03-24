import React from 'react';
import { captureError } from '../utils/errorLogger';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  boundaryName: string;
  onRecover?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    const props = (this as any).props as ErrorBoundaryProps;
    captureError(error, {
      source: 'react-error-boundary',
      boundaryName: props.boundaryName,
      componentStack: errorInfo.componentStack,
    });
  }

  private handleRecover = () => {
    (this as any).setState({ hasError: false });
    const props = (this as any).props as ErrorBoundaryProps;
    props.onRecover?.();
  };

  render() {
    const props = (this as any).props as ErrorBoundaryProps;
    if (!this.state.hasError) {
      return props.children;
    }

    return (
      <div className="min-h-screen flex items-center justify-center px-6 bg-slate-950 text-white">
        <div className="max-w-xl w-full rounded-3xl border border-slate-800 bg-slate-900/90 p-8 text-center shadow-2xl">
          <div className="mx-auto mb-5 size-14 rounded-full bg-red-500/20 text-red-300 flex items-center justify-center">
            <span className="material-symbols-outlined">warning</span>
          </div>
          <h2 className="text-xl font-black tracking-tight">{props.boundaryName} crashed</h2>
          <p className="mt-3 text-sm text-slate-300">
            A runtime error interrupted this portal. Your data has been preserved when possible.
          </p>
          <div className="mt-6 flex flex-wrap gap-3 justify-center">
            <button
              onClick={this.handleRecover}
              className="px-5 py-2 rounded-xl bg-primary text-slate-950 font-semibold text-xs uppercase tracking-wide"
            >
              Recover
            </button>
            <button
              onClick={() => window.location.reload()}
              className="px-5 py-2 rounded-xl border border-slate-700 text-slate-200 font-bold text-xs uppercase tracking-wide"
            >
              Reload App
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
