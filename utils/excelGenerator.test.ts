import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { buildStudentEvaluationWorkbook } from './excelGenerator';
import { Assessment, Course, Mark, Program, Student, UniversitySettings } from '../types';

describe('excelGenerator workbook output', () => {
  it('builds workbook with expected sheet, headers, and total formula', () => {
    const course: Course = {
      id: 'c1',
      code: 'CS101',
      title: 'Foundations',
      semester: '1',
      programId: 'p1',
      specialization: 'Core',
      facultyId: 'f1',
      studentCount: 1,
      progress: 0,
    };

    const settings: UniversitySettings = {
      id: 'settings',
      name: 'Noida International University',
      school: 'School of Fine Arts',
      logoUrl: '',
    };

    const students: Student[] = [
      {
        id: 's1',
        name: 'Alice Doe',
        prfId: 'PRF001',
        avatar: '',
        programId: 'p1',
        specialization: 'Core',
        semester: '1',
        year: '2025-26',
      },
    ];

    const assessments: Assessment[] = [
      {
        id: 'a1',
        courseId: 'c1',
        title: 'Quiz 1',
        type: 'Quiz',
        date: '',
        maxScore: 4,
        status: 'completed',
      },
      {
        id: 'a2',
        courseId: 'c1',
        title: 'Attendance',
        type: 'Attendance',
        date: '',
        maxScore: 8,
        status: 'completed',
      },
    ];

    const marks: Record<string, Mark> = {
      a1_s1: { id: 'a1_s1', score: 3, status: 'present', remarks: '' },
      a2_s1: { id: 'a2_s1', score: 7, status: 'present', remarks: '' },
    };

    const programs: Program[] = [
      { id: 'p1', name: 'BTech', totalSemesters: 8, specializations: ['Core'] },
    ];

    const { workbook, worksheet, fileName } = buildStudentEvaluationWorkbook(
      course,
      'Dr Faculty',
      students,
      assessments,
      marks,
      programs,
      settings,
    );

    expect(fileName).toBe('CS101_Evaluation_Report.xlsx');
    expect(workbook.SheetNames).toContain('Evaluation Report');
    expect(worksheet.A1.v).toBe('NOIDA INTERNATIONAL UNIVERSITY');
    expect(worksheet.B4.v).toBe('Name of the Faculty :');

    const totalCell = worksheet.P10;
    expect(totalCell.f).toBe('SUM(G10: O10)');

    const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as unknown[][];
    expect(data[9][1]).toBe('PRF001');
    expect(data[9][2]).toBe('Alice Doe');
  });
});
