import * as XLSX from 'xlsx';
import { Course, Assessment, Student, Mark, Program, UniversitySettings } from '../types/types';

export interface StudentEvaluationWorkbook {
  workbook: XLSX.WorkBook;
  worksheet: XLSX.WorkSheet;
  wsData: any[][];
  fileName: string;
}

export const buildStudentEvaluationWorkbook = (
  course: Course,
  facultyName: string,
  students: Student[],
  assessments: Assessment[],
  marks: Record<string, Mark>,
  programs: Program[],
  settings: UniversitySettings,
) => {
  // --- 1. SETUP & STYLES ---
  const wb = XLSX.utils.book_new();

  // Base Styles
  const thinBorder = {
    top: { style: 'thin', color: { rgb: '000000' } },
    bottom: { style: 'thin', color: { rgb: '000000' } },
    left: { style: 'thin', color: { rgb: '000000' } },
    right: { style: 'thin', color: { rgb: '000000' } },
  };

  const styleUniversity = {
    font: { name: 'Calibri', sz: 16, bold: true },
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  const styleSchool = {
    font: { name: 'Calibri', sz: 14, bold: true },
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  const styleReportTitle = {
    font: { name: 'Calibri', sz: 12, bold: true, underline: true },
    alignment: { horizontal: 'center', vertical: 'center' },
  };

  const styleLabelBold = {
    font: { name: 'Calibri', sz: 11, bold: true },
    alignment: { horizontal: 'left', vertical: 'center' },
  };

  const styleInputField = {
    font: { name: 'Calibri', sz: 11 },
    alignment: { horizontal: 'left', vertical: 'center' },
    border: { bottom: { style: 'thin', color: { rgb: '000000' } } },
  };

  const styleHeaderMain = {
    font: { name: 'Calibri', sz: 10, bold: true },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    fill: { fgColor: { rgb: 'D9D9D9' } },
    border: thinBorder,
  };

  const styleHeaderComponent = {
    font: { name: 'Calibri', sz: 9, bold: true },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true, textRotation: 90 },
    fill: { fgColor: { rgb: 'D9D9D9' } },
    border: thinBorder,
  };

  const styleWeightage = {
    font: { name: 'Calibri', sz: 9, italic: true },
    alignment: { horizontal: 'center', vertical: 'center' },
    fill: { fgColor: { rgb: 'F2F2F2' } },
    border: thinBorder,
  };

  const styleDataCenter = {
    font: { name: 'Calibri', sz: 10 },
    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
    border: thinBorder,
  };

  // --- 2. DATA PREPARATION ---

  // Fixed Component Definition based on strict requirements
  // We map the active assessment data to these fixed slots.
  // Ideally, the University creates these types. We will try to map by type/name.

  const componentMap = [
    { label: 'Quiz\n(4 Marks)', keywords: ['quiz'], colIndex: 6 },
    { label: 'Open Book Test\n(4 Marks)', keywords: ['open book'], colIndex: 7 },
    { label: 'Internal Viva Voice\n(4 Marks)', keywords: ['viva'], colIndex: 8 },
    { label: 'Class Test\n(4 Marks)', keywords: ['class test'], colIndex: 9 },
    {
      label: 'Written Home Assignment\n(4 Marks)',
      keywords: ['assignment', 'home assignment'],
      colIndex: 10,
    },
    {
      label: 'Field Visit Study Tour/ Group Activity\n(4 Marks)',
      keywords: ['field visit', 'study tour', 'group activity'],
      colIndex: 11,
    },
    { label: 'Student Driven Activities\n(4 Marks)', keywords: ['student driven'], colIndex: 12 },
    {
      label: 'Literature/ Book Review\n(4 Marks)',
      keywords: ['literature review', 'book review'],
      colIndex: 13,
    },
    { label: 'Attendance\n(8 Marks)', keywords: ['attendance'], colIndex: 14 },
  ];

  // --- 3. SHEET CONSTRUCTION (Row by Row) ---
  const wsData: any[][] = [];

  // Row 1-3: Headers
  wsData.push([settings.name?.toUpperCase() || 'NOIDA INTERNATIONAL UNIVERSITY']); // R1
  wsData.push([settings.school?.toUpperCase() || 'SCHOOL OF FINE ARTS']); // R2
  wsData.push(['STUDENT EVALUATION REPORT']); // R3

  // Row 4-6: Info
  wsData.push(['', 'Name of the Faculty :', facultyName, '', '', '', '']); // R4
  // Escape commas and newlines for Excel/CSV safety
  const escapeCell = (val: string | undefined | null) => {
    if (!val) return '—';
    return String(val).replace(/,/g, ';').replace(/\r?\n/g, ' ');
  };

  const safeTitle = escapeCell(course.title);
  const safeCode = escapeCell(course.code);
  wsData.push([
    '',
    'Course :',
    `${safeTitle}${course.code ? ` (${safeCode})` : ''}`,
    '',
    '',
    '',
    '',
  ]); // R5
  wsData.push(['', 'Semester :', course.semester, '', '', '', '']); // R6

  // Row 7-9: Table Headers
  // R7
  wsData.push([
    'S.No.',
    'Student Enrollment No',
    'Name of the Student',
    'Programme Name',
    'Course Code',
    'Course Name',
    'Continuous Internal Assessment (Theory)', // Starts at G, spans to O
    '',
    '',
    '',
    '',
    '',
    '',
    '',
    '', // G-O spacers
    'Total',
    'Remarks',
  ]);

  // R8 - Component Headers
  const r8 = ['', '', '', '', '', ''];
  componentMap.forEach((c) => r8.push(c.label));
  r8.push('', ''); // Spacers for Total/Remarks vertical merge
  wsData.push(r8);

  // R9 - Weightage
  const r9 = ['', '', '', '', '', ''];
  // G-J: 40% of IA
  r9.push('40% of IA', '', '', '', '40% of IA', '', '', '', '20% of IA', '', '');
  wsData.push(r9);

  // --- 4. STUDENT DATA ROWS ---

  // --- Merge Programme Name, Course Code, Course Name for all students ---
  const sortedStudents = students.sort((a, b) => a.prfId.localeCompare(b.prfId));
  sortedStudents.forEach((student, idx) => {
    const row: any[] = [];
    row.push(idx + 1); // S.No.
    row.push(student.prfId); // Enrollment
    row.push(student.name); // Name
    if (idx === 0) {
      // Only first row gets the values, rest are empty for merged cells
      const prog = programs.find((p) => p.id === student.programId);
      const programDisplayName = `${prog?.name || student.programId} (${student.specialization})`;
      row.push(programDisplayName);
      row.push(course.code);
      row.push(course.title);
    } else {
      row.push('', '', '');
    }
    // Fill Scores based on mapping
    componentMap.forEach((comp) => {
      const assessment = assessments.find((a) => {
        const t = (a.title + ' ' + a.type).toLowerCase();
        return comp.keywords.some((kw) => t.includes(kw));
      });
      let score = 0;
      if (assessment) {
        const mark = marks[`${assessment.id}_${student.id}`];
        if (mark && typeof mark.score === 'number') {
          score = mark.score;
        }
      }
      row.push(score);
    });
    row.push(0); // Total
    row.push(''); // Remarks
    wsData.push(row);
  });

  // Create Sheet
  const ws = XLSX.utils.aoa_to_sheet(wsData);

  // Add merges for Programme Name, Course Code, Course Name columns (after ws is initialized)
  const studentRowStart = 9;
  const studentRowEnd = 9 + sortedStudents.length - 1;
  if (!ws['!merges']) ws['!merges'] = [];
  ws['!merges'].push(
    { s: { r: studentRowStart, c: 3 }, e: { r: studentRowEnd, c: 3 } }, // Programme Name
    { s: { r: studentRowStart, c: 4 }, e: { r: studentRowEnd, c: 4 } }, // Course Code
    { s: { r: studentRowStart, c: 5 }, e: { r: studentRowEnd, c: 5 } }, // Course Name
  );

  // --- 5. APPLY STYLES & MERGES ---

  // Merges
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: 16 } }, // University
    { s: { r: 1, c: 0 }, e: { r: 1, c: 16 } }, // School
    { s: { r: 2, c: 0 }, e: { r: 2, c: 16 } }, // Title
    { s: { r: 3, c: 2 }, e: { r: 3, c: 5 } }, // Faculty Name
    { s: { r: 4, c: 2 }, e: { r: 4, c: 5 } }, // Course Name
    { s: { r: 5, c: 2 }, e: { r: 5, c: 5 } }, // Semester
    // Table Main Headers (Vertical)
    { s: { r: 6, c: 0 }, e: { r: 8, c: 0 } }, // S.No
    { s: { r: 6, c: 1 }, e: { r: 8, c: 1 } }, // Enrollment
    { s: { r: 6, c: 2 }, e: { r: 8, c: 2 } }, // Student Name
    { s: { r: 6, c: 3 }, e: { r: 8, c: 3 } }, // Prog Name
    { s: { r: 6, c: 4 }, e: { r: 8, c: 4 } }, // Course Code
    { s: { r: 6, c: 5 }, e: { r: 8, c: 5 } }, // Course Name
    // CIA Header (Horizontal)
    { s: { r: 6, c: 6 }, e: { r: 6, c: 14 } },
    // Total & Remarks (Vertical)
    { s: { r: 6, c: 15 }, e: { r: 8, c: 15 } },
    { s: { r: 6, c: 16 }, e: { r: 8, c: 16 } },
    // Weightage headers logic (G9:J9, K9:N9)
    { s: { r: 8, c: 6 }, e: { r: 8, c: 9 } }, // 40% IA
    { s: { r: 8, c: 10 }, e: { r: 8, c: 13 } }, // 40% IA
  ];

  // Column Widths
  ws['!cols'] = [
    { wch: 6 }, // S.No
    { wch: 20 }, // Enrollment
    { wch: 30 }, // Name
    { wch: 10 }, // Prog
    { wch: 15 }, // Code
    { wch: 25 }, // Course Name
    // Components
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 6 },
    { wch: 8 },
    { wch: 8 }, // Total
    { wch: 20 }, // Remarks
  ];

  // Row Heights
  ws['!rows'] = [];
  ws['!rows'][8] = { hpt: 120 }; // Tall header for rotated/wrapped text

  // CELL STYLING LOOP
  const range = XLSX.utils.decode_range(ws['!ref']!);

  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellRef = XLSX.utils.encode_cell({ r: R, c: C });
      if (!ws[cellRef]) ws[cellRef] = { v: '', t: 's' }; // Create if empty
      const cell = ws[cellRef];

      // 1. Headers (Rows 0-2)
      if (R === 0) cell.s = styleUniversity;
      else if (R === 1) cell.s = styleSchool;
      else if (R === 2) cell.s = styleReportTitle;
      // 2. Info Rows (Rows 3-5) - Partial
      else if (R >= 3 && R <= 5) {
        if (C === 1)
          cell.s = styleLabelBold; // Labels
        else if (C === 2) cell.s = styleInputField;
      }

      // 3. Table Headers (Rows 6-8)
      else if (R >= 6 && R <= 8) {
        if (R === 8 && C >= 6 && C <= 14) {
          // Weightage Row
          cell.s = styleWeightage;
        } else if (R === 7 && C >= 6 && C <= 14) {
          // Component Names
          cell.s = styleHeaderComponent;
        } else {
          // Main Headers
          cell.s = styleHeaderMain;
        }
      }

      // 4. Data Rows (R >= 9)
      else if (R >= 9) {
        // All data cells center aligned (styleDataCenter)
        cell.s = styleDataCenter;
        // Inject Formula for Total (Col 15 / P)
        if (C === 15) {
          const rowNum = R + 1;
          cell.f = `SUM(G${rowNum}: O${rowNum})`;
          cell.v = undefined;
          cell.t = 'n';
        }
      }
    }
  }

  XLSX.utils.book_append_sheet(wb, ws, 'Evaluation Report');
  const fileName = `${course.code}_Evaluation_Report.xlsx`;

  return {
    workbook: wb,
    worksheet: ws,
    wsData,
    fileName,
  };
};

export const generateStudentEvaluationReport = (
  course: Course,
  facultyName: string,
  students: Student[],
  assessments: Assessment[],
  marks: Record<string, Mark>,
  programs: Program[],
  settings: UniversitySettings,
) => {
  const { workbook, fileName } = buildStudentEvaluationWorkbook(
    course,
    facultyName,
    students,
    assessments,
    marks,
    programs,
    settings,
  );
  XLSX.writeFile(workbook, fileName);
};
