import { Course, UniversitySettings } from '../types/types';
import { buildSemesterSessionLabel } from './academicSession';

const FALLBACK_SEGMENT = 'Unknown';

const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();

const stripUnsafeDriveChars = (value: string): string => {
  // Keep this conservative to avoid creating path separators or reserved characters in folders.
  return value.replace(/[<>:"/\\|?*]/g, '_');
};

export const sanitizeDrivePathSegment = (value: string | null | undefined): string => {
  const normalized = normalizeWhitespace(String(value || ''));
  const sanitized = stripUnsafeDriveChars(normalized);
  return sanitized || FALLBACK_SEGMENT;
};

export const resolveSemesterSession = (
  course: Pick<Course, 'semester'> | null | undefined,
  settings: Pick<UniversitySettings, 'academicSession'> | null | undefined,
): string | undefined => {
  return buildSemesterSessionLabel(course?.semester, settings?.academicSession);
};

export const buildCanonicalDrivePath = (
  facultyName: string | null | undefined,
  course: Pick<Course, 'code' | 'title' | 'specialization'> | null | undefined,
  category: string | null | undefined,
  component?: string | null | undefined,
  semesterSession?: string | null | undefined,
): string[] => {
  const facultySegment = sanitizeDrivePathSegment(facultyName || 'Unknown Faculty');
  const courseCode = sanitizeDrivePathSegment(course?.code || 'Course');
  const courseTitle = sanitizeDrivePathSegment(course?.title || 'Unknown');
  const specialization = sanitizeDrivePathSegment(course?.specialization || 'General');
  const courseSegment = `${courseTitle}_${courseCode}(${specialization})`;
  const categorySegment = sanitizeDrivePathSegment(category || 'General');
  const componentSegment = sanitizeDrivePathSegment(component || 'General');

  // NOTE: Do NOT include 'University_Assessment_Data' here.
  // The Apps Script backend getFolderByPathInfo_ already hardcodes navigation to that root.
  const base: string[] = [];

  // Insert semester-session as 2nd level when available
  const sessionLabel = semesterSession?.trim();
  if (sessionLabel) {
    base.push(sanitizeDrivePathSegment(sessionLabel));
  }

  // Canonical shape: Root -> [Semester-Session] -> Faculty -> Course -> Category -> Component
  base.push(facultySegment, courseSegment, categorySegment, componentSegment);
  return base;
};
