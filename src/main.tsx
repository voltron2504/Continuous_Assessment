import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './shared/context/AppContext';
import { Toaster } from 'react-hot-toast';
import { initErrorLogging, captureError } from './shared/utils/errorLogger';
import ErrorBoundary from './shared/components/ErrorBoundary';
import OfflineBanner from './shared/components/OfflineBanner';

import './shared/styles/tailwind.generated.css';
import './shared/styles/mobile.css';
import './shared/styles/tablet.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Could not find root element to mount to');
}

void initErrorLogging();

window.addEventListener('error', (event) => {
  captureError(event.error || event.message, {
    source: 'window.onerror',
    filename: event.filename,
    line: event.lineno,
    column: event.colno,
  });
});

window.addEventListener('unhandledrejection', (event) => {
  captureError(event.reason, {
    source: 'window.unhandledrejection',
  });
});

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <ErrorBoundary boundaryName="Application" onRecover={() => window.location.replace('/')}>  
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <AppProvider>
          <OfflineBanner />
          <App />
          <Toaster
            position="top-right"
            toastOptions={{
              style: { fontSize: '0.85rem' },
              success: { duration: 2500 },
              error: { duration: 3500 },
            }}
          />
        </AppProvider>
      </HashRouter>
    </ErrorBoundary>
  </React.StrictMode>,
);
