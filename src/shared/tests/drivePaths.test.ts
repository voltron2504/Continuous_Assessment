import { describe, expect, it } from 'vitest';
import { buildCanonicalDrivePath } from '../utils/drivePaths';

describe('buildCanonicalDrivePath', () => {
  it('builds CourseName_CourseCode(Specialization) with sanitized segments', () => {
    const path = buildCanonicalDrivePath(
      'Dr. John / Faculty',
      {
        code: 'CS301',
        title: 'Advanced Machine Learning',
        specialization: 'AI & ML',
      },
      'Submissions_Quiz',
    );

    expect(path).toEqual([
      'University_Assessment_Data',
      'Dr. John _ Faculty',
      'Advanced Machine Learning_CS301(AI & ML)',
      'Submissions_Quiz',
      'General',
    ]);
  });

  it('uses General when specialization is missing', () => {
    const path = buildCanonicalDrivePath(
      'Faculty Name',
      {
        code: 'CS302',
        title: 'Neural Networks',
        specialization: '',
      },
      'QuestionPapers_Class Test',
    );

    expect(path).toEqual([
      'University_Assessment_Data',
      'Faculty Name',
      'Neural Networks_CS302(General)',
      'QuestionPapers_Class Test',
      'General',
    ]);
  });
});
