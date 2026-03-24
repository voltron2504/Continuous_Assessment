type ErrorContext = Record<string, unknown>;

type SentryModule = {
  init: (options: Record<string, unknown>) => void;
  captureException: (error: unknown, context?: Record<string, unknown>) => void;
};

let sentryModule: SentryModule | null = null;
let sentryInitialized = false;

const getEnv = (): Record<string, string> => {
  return ((import.meta as any).env ?? {}) as Record<string, string>;
};

export const initErrorLogging = async () => {
  if (sentryInitialized) return;

  const env = getEnv();
  const dsn = env.VITE_SENTRY_DSN;
  if (!dsn) {
    console.info('[ErrorLogger] Sentry disabled: VITE_SENTRY_DSN missing.');
    return;
  }

  try {
    const mod = await import('@sentry/react');
    sentryModule = mod as unknown as SentryModule;
    sentryModule.init({
      dsn,
      environment: env.MODE || 'development',
      release: env.VITE_APP_RELEASE || undefined,
      tracesSampleRate: Number(env.VITE_SENTRY_TRACES_SAMPLE_RATE || 0.1),
      replaysSessionSampleRate: Number(env.VITE_SENTRY_REPLAY_SAMPLE_RATE || 0),
      replaysOnErrorSampleRate: Number(env.VITE_SENTRY_REPLAY_ON_ERROR_SAMPLE_RATE || 0.1),
    });
    sentryInitialized = true;
    console.info('[ErrorLogger] Sentry initialized.');
  } catch (error) {
    console.error('[ErrorLogger] Failed to initialize Sentry.', error);
  }
};

export const captureError = (error: unknown, context?: ErrorContext) => {
  if (sentryInitialized && sentryModule) {
    sentryModule.captureException(error, context ? { extra: context } : undefined);
  }

  console.error('[AppError]', error, context || {});
};
