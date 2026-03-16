import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './context/AppContext';
import { Toaster } from 'react-hot-toast';
import { initErrorLogging, captureError } from './utils/errorLogger';

import './styles/tailwind.generated.css';
import './styles/mobile.css';
import './styles/tablet.css';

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
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AppProvider>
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
  </React.StrictMode>,
);
