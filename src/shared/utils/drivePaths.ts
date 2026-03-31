import { Course } from '../types/types';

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

export const buildCanonicalDrivePath = (
  facultyName: string | null | undefined,
  course: Pick<Course, 'code' | 'title' | 'specialization'> | null | undefined,
  category: string | null | undefined,
  component?: string | null | undefined,
): string[] => {
  const facultySegment = sanitizeDrivePathSegment(facultyName || 'Unknown Faculty');
  const courseCode = sanitizeDrivePathSegment(course?.code || 'Course');
  const courseTitle = sanitizeDrivePathSegment(course?.title || 'Unknown');
  const specialization = sanitizeDrivePathSegment(course?.specialization || 'General');
  const courseSegment = `${courseTitle}_${courseCode}(${specialization})`;
  const categorySegment = sanitizeDrivePathSegment(category || 'General');
  const componentSegment = sanitizeDrivePathSegment(component || 'General');

  // Canonical shape: University_Assessment_Data -> Faculty -> CourseName_CourseCode(Specialization) -> Category -> Component
  return [
    'University_Assessment_Data',
    facultySegment,
    courseSegment,
    categorySegment,
    componentSegment,
  ];
};
