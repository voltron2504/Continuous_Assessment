const SESSION_FALLBACK = '2025-26';
const SESSION_PATTERN = /^(\d{4})(?:-(\d{2}))?$/;

export interface AcademicSessionParts {
  label: string;
  startYear: number;
  endYear: number;
}

export const formatAcademicSession = (startYear: number): string => {
  const endYear = String(startYear + 1).slice(-2);
  return `${startYear}-${endYear}`;
};

export const normalizeAcademicSession = (rawValue?: string | null): string | undefined => {
  const normalized = String(rawValue || '').trim();
  if (!normalized) return undefined;

  const match = normalized.match(SESSION_PATTERN);
  if (!match) return undefined;

  const startYear = Number(match[1]);
  if (!Number.isFinite(startYear)) return undefined;

  return formatAcademicSession(startYear);
};

export const parseAcademicSession = (rawValue?: string | null): AcademicSessionParts | null => {
  const label = normalizeAcademicSession(rawValue);
  if (!label) return null;

  const startYear = Number(label.slice(0, 4));
  return {
    label,
    startYear,
    endYear: startYear + 1,
  };
};

export const getConfiguredAcademicSession = (rawValue?: string | null): string =>
  normalizeAcademicSession(rawValue) || SESSION_FALLBACK;

export const getAcademicSessionStartYear = (rawValue?: string | null): number =>
  parseAcademicSession(getConfiguredAcademicSession(rawValue))?.startYear || 2025;

export const generateAcademicSessionRange = (
  runningSession?: string | null,
  olderSessions = 2,
  forwardSessions = 2,
): string[] => {
  const anchor = getAcademicSessionStartYear(runningSession);
  const sessions: string[] = [];

  for (let startYear = anchor - olderSessions; startYear <= anchor + forwardSessions; startYear++) {
    sessions.push(formatAcademicSession(startYear));
  }

  return sessions;
};

export const buildSemesterSessionLabel = (
  semesterNumber: string | null | undefined,
  academicSession: string | null | undefined,
): string | undefined => {
  const num = parseInt(String(semesterNumber || ''), 10);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const session = normalizeAcademicSession(academicSession);
  if (!session) return undefined;
  const parity = num % 2 === 0 ? 'Even' : 'Odd';
  return `${parity} Sem ${session}`;
};

export const isSameAcademicSession = (left?: string | null, right?: string | null): boolean => {
  const normalizedLeft = normalizeAcademicSession(left);
  const normalizedRight = normalizeAcademicSession(right);
  return Boolean(normalizedLeft && normalizedRight && normalizedLeft === normalizedRight);
};
