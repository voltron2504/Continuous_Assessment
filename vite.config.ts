import path from 'path';
import { execSync } from 'child_process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');

  const parsePort = (value: string | undefined, fallback: number): number => {
    const parsed = Number.parseInt(String(value ?? ''), 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  };

  const getBuildMetadata = (): { appVersion: string; appRelease: string } => {
    const now = new Date();
    const appVersion = [
      now.getUTCFullYear(),
      String(now.getUTCMonth() + 1).padStart(2, '0'),
      String(now.getUTCDate()).padStart(2, '0'),
      String(now.getUTCHours()).padStart(2, '0'),
      String(now.getUTCMinutes()).padStart(2, '0'),
    ].join('');

    try {
      const shortHash = execSync('git rev-parse --short HEAD', {
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .toString()
        .trim();
      return { appVersion, appRelease: shortHash };
    } catch {
      return { appVersion, appRelease: 'local' };
    }
  };

  const buildMeta = getBuildMetadata();

  const getVendorChunkName = (id: string): string | undefined => {
    if (!id.includes('node_modules')) return undefined;

    if (id.includes('node_modules/firebase/')) {
      if (id.includes('firestore')) return 'firebase-firestore';
      if (id.includes('auth')) return 'firebase-auth';
      return 'firebase-core';
    }

    if (id.includes('node_modules/jspdf/')) return 'pdf-jspdf';
    if (id.includes('node_modules/html2pdf.js/')) return 'pdf-html2pdf';
    if (id.includes('node_modules/html2canvas/')) return 'pdf-html2canvas';
    if (id.includes('node_modules/pdf-lib/')) return 'pdf-lib';
    if (id.includes('node_modules/xlsx-js-style/')) return 'xlsx-style';
    if (id.includes('node_modules/xlsx/')) return 'xlsx-core';

    return undefined;
  };

  return {
    server: {
      port: parsePort(env.VITE_PORT, 3000),
      host: '0.0.0.0',
    },
    plugins: [react()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'import.meta.env.VITE_APP_VERSION': JSON.stringify(buildMeta.appVersion),
      'import.meta.env.VITE_APP_RELEASE': JSON.stringify(
        env.VITE_APP_RELEASE || buildMeta.appRelease,
      ),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      chunkSizeWarningLimit: 1200,
      rollupOptions: {
        output: {
          manualChunks: getVendorChunkName,
        },
      },
    },
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: './vitest.setup.ts',
      include: ['**/*.{test,spec}.{ts,tsx}'],
    },
  };
});
