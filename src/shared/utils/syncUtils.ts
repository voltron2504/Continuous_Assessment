import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import { syncFileWithRetry } from '../services/googleDriveService';
import {
  Course,
  Assessment,
  Question,
  Submission,
  Student,
  UniversitySettings,
  Mark,
} from '../types/types';
import { sanitizeHtml, escapeHtml } from './sanitize';
import { buildCanonicalDrivePath, sanitizeDrivePathSegment } from './drivePaths';

/**
 * Generates and Syncs Question Paper to Drive
 */
export const syncQuestionPaper = async (
  course: Course,
  assessment: Assessment,
  questions: Question[],
  settings: UniversitySettings,
  scriptUrl: string,
  facultyName: string,
  existingFileId?: string, // Optional ID to update existing file
): Promise<string> => {
  // ... HTML generation ...
  const element = document.createElement('div');
  element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 40px; color: #000000 !important; background: white; -webkit-print-color-adjust: exact;">
            <div style="text-align: center; margin-bottom: 20px;">
                ${settings.headerImageUrl ? `<img src="${settings.headerImageUrl}" style="max-width: 100%; max-height: 80px; object-fit: contain; margin-bottom: 10px;" />` : ''}
                <h1 style="font-size: 18pt; margin: 0; font-weight: bold; text-transform: uppercase;">${escapeHtml(settings.name || 'UNIVERSITY NAME')}</h1>
                <h2 style="font-size: 14pt; margin: 5px 0; font-weight: bold;">${escapeHtml(settings.school || 'SCHOOL NAME')}</h2>
                <h3 style="font-size: 12pt; margin: 5px 0; font-weight: bold; text-transform: uppercase;">${escapeHtml(assessment.type)}</h3>
                <h4 style="font-size: 12pt; margin: 10px 0; font-weight: bold; text-decoration: underline;">CLASS TEST QUESTION PAPER</h4>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px 40px; margin-bottom: 30px; font-size: 11pt;">
                <div><strong>Course:</strong> ${escapeHtml(course.title)}</div>
                <div><strong>Code:</strong> ${escapeHtml(course.code)}</div>
                <div><strong>Semester:</strong> ${course.semester}</div>
                <div><strong>Scheme:</strong> ${escapeHtml(assessment.type)}</div>
                <div><strong>Max Marks:</strong> ${assessment.maxScore}</div>
                <div><strong>Time:</strong> ${assessment.timeLimit || 120} Minutes</div>
            </div>

            <div style="border-top: 2px solid #000000; padding-top: 20px;">
                ${questions
                  .map(
                    (q, i) => `
                    <div style="margin-bottom: 20px; page-break-inside: avoid;">
                        <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                            <div style="flex: 1; padding-right: 20px;"><strong>Q${i + 1}.</strong> ${sanitizeHtml(q.text)}</div>
                            <div style="font-weight: bold;">[${q.marks}]</div>
                        </div>
                    </div>
                `,
                  )
                  .join('')}
            </div>
        </div>
    `;

  const blob = await html2pdf()
    .from(element)
    .set({
      margin: 0.5,
      filename: 'TEMP.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
    })
    .outputPdf('blob');

  const fileName = `${course.code}_${assessment.type}_QP.pdf`.replace(/[^a-z0-9.]/gi, '_');
  const category = `QuestionPapers_${sanitizeDrivePathSegment(assessment.type)}`;
  const path = buildCanonicalDrivePath(facultyName, course, category);

  // Pass existingFileId to ensure update instead of duplicate
  return await syncFileWithRetry(blob, fileName, path, scriptUrl, existingFileId);
};

/**
 * Syncs raw Assessment Questions (JSON) to Drive
 */
export const syncQuestionPaperData = async (
  course: Course,
  assessment: Assessment,
  questions: Question[],
  scriptUrl: string,
  facultyName: string,
  existingFileId?: string, // Optional ID to update existing file
): Promise<string> => {
  const fileName = `${course.code}_${assessment.type}_Questions.json`.replace(/[^a-z0-9.]/gi, '_');
  const category = `QuestionData_${sanitizeDrivePathSegment(assessment.type)}`;
  const path = buildCanonicalDrivePath(facultyName, course, category);
  const blob = new Blob([JSON.stringify(questions, null, 2)], { type: 'application/json' });
  // Pass existingFileId
  return await syncFileWithRetry(blob, fileName, path, scriptUrl, existingFileId);
};

/**
 * Generates and Syncs Student Submission to Drive
 */
export const syncSubmission = async (
  course: Course,
  assessment: Assessment,
  student: Student,
  submission: Submission,
  settings: UniversitySettings,
  scriptUrl: string,
  facultyName: string,
  questions: Question[],
): Promise<string> => {
  const element = document.createElement('div');
  element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 40px; color: #000000 !important; background: white; -webkit-print-color-adjust: exact;">
            <div style="text-align: center; margin-bottom: 20px;">
                ${settings.headerImageUrl ? `<img src="${settings.headerImageUrl}" style="max-width: 100%; max-height: 80px; object-fit: contain; margin-bottom: 10px;" />` : ''}
                <h1 style="font-size: 18pt; margin: 0; font-weight: bold; text-transform: uppercase;">${escapeHtml(settings.name || 'UNIVERSITY NAME')}</h1>
                <h2 style="font-size: 14pt; margin: 5px 0; font-weight: bold;">${escapeHtml(settings.school || 'SCHOOL NAME')}</h2>
                <h3 style="font-size: 12pt; margin: 5px 0; font-weight: bold; text-transform: uppercase;">${escapeHtml(assessment.type)}</h3>
                <h4 style="font-size: 12pt; margin: 10px 0; font-weight: bold; text-decoration: underline;">STUDENT SUBMISSION REPORT</h4>
            </div>
            
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px 40px; margin-bottom: 30px; font-size: 11pt;">
                <div><strong>Student Name:</strong> ${escapeHtml(student.name)}</div>
                <div><strong>PRF No:</strong> ${escapeHtml(student.prfId)}</div>
                <div><strong>Subject:</strong> ${escapeHtml(course.title)}</div>
                <div><strong>Code:</strong> ${escapeHtml(course.code)}</div>
                <div><strong>Semester:</strong> ${course.semester}</div>
                <div><strong>Date:</strong> ${new Date().toLocaleDateString()}</div>
            </div>

            <div style="border-top: 1px solid #ccc; padding-top: 20px;">
                ${Object.entries(submission.answers)
                  .map(([qId, ans]) => {
                    const question = questions.find((q) => q.id.toString() === qId.toString());
                    const questionText = question ? question.text : `Question ID: ${qId}`;
                    return `
                    <div style="margin-bottom: 20px; page-break-inside: avoid;">
                        <div style="font-weight: bold; margin-bottom: 5px; color: #000000;">Q. ${sanitizeHtml(questionText)}</div>
                        <div style="padding-top: 5px; font-style: normal; white-space: pre-wrap; color: #000000; padding-left: 15px;">${sanitizeHtml(String(ans))}</div>
                    </div>
                    `;
                  })
                  .join('')}
            </div>
        </div>
    `;

  const blob = await html2pdf()
    .from(element)
    .set({
      margin: 0.5,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 1.5 },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
    })
    .outputPdf('blob');

  const fileName = `${student.name}_${student.prfId}_${assessment.type}_${course.code}.pdf`.replace(
    /[^a-z0-9._-]/gi,
    '_',
  );
  const category = `Submissions_${sanitizeDrivePathSegment(assessment.type)}`;
  const path = buildCanonicalDrivePath(facultyName, course, category);

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, submission.driveFileId);
};
/**
 * Generates and Syncs Marksheet to Drive (NIU Format)
 */
export const syncMarksheet = async (
  course: Course,
  courseAssessments: Assessment[],
  courseStudents: Student[],
  marks: Record<string, Mark>,
  scriptUrl: string,
  facultyName: string,
  universityName: string = 'NOIDA INTERNATIONAL UNIVERSITY',
  schoolName: string = 'SCHOOL OF ENGINEERING & TECHNOLOGY',
  semester: string = '',
): Promise<string> => {
  // Create workbook and worksheet
  const wb = XLSX.utils.book_new();

  // Header rows matching NIU template format
  const headerRows: any[][] = [
    ['', universityName, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', schoolName, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    ['', 'STUDENT EVALUATION REPORT', '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    [
      '',
      `Name of the Faculty: ${facultyName}`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ],
    ['', `Course: ${course.title}`, '', '', '', '', '', '', '', '', '', '', '', '', '', '', ''],
    [
      '',
      `Semester: ${semester || course.semester}`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ],
    [
      'S.No.',
      'Student Enrollment No',
      'Name of the Student',
      'Programme Name',
      'Course Code',
      'Course Name',
      'Continuous Internal Assessment (Theory)',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      'Remarks',
    ],
    [
      '',
      '',
      '',
      '',
      '',
      '',
      'Quiz (4Marks)',
      'Open Book Test (4Marks)',
      'Internal Viva-voce (4Marks)',
      'Class Test (4Marks)',
      'Written Home Assignment (4Marks)',
      'Field Visit / Study tour (4Marks)',
      'Student Driven Activities (4Marks)',
      'Literature Review (4Marks)',
      'Attendance (8Marks)',
      'Total',
      '',
    ],
    ['', '', '', '', '', '', '40% of IA', '', '', '', '40% of IA', '', '', '', '20% of IA', '', ''],
  ];

  // Standard components matching headers (order matters!)
  const componentOrder = [
    'Quiz',
    'Open Book Test',
    'Viva Voce',
    'Class Test',
    'Home Assignment',
    'Field Visit',
    'Student Driven',
    'Literature Review',
    'Attendance',
  ];

  // Data rows
  const dataRows = courseStudents.map((s, idx) => {
    let cieTotal = 0;
    const scores: (number | string)[] = [];

    componentOrder.forEach((compName) => {
      const assessment = courseAssessments.find(
        (a) =>
          a.title.toLowerCase().includes(compName.toLowerCase()) ||
          a.type.toLowerCase().includes(compName.toLowerCase()),
      );

      if (assessment) {
        const mark = marks[`${assessment.id}_${s.id}`];
        const score = mark ? mark.score : '';
        if (typeof score === 'number') cieTotal += score;
        scores.push(score);
      } else {
        scores.push('');
      }
    });

    const total = cieTotal || '';
    const remarks = cieTotal >= (course.ciaMaxMarks || 40) * 0.4 ? '' : cieTotal ? 'Fail' : '';

    return [
      idx + 1, // S.No
      s.prfId || '', // Enrollment No
      s.name, // Name
      '', // Programme (can be filled from program data)
      course.code, // Course Code
      course.title, // Course Name
      ...scores, // 9 component scores
      total, // Total
      remarks, // Remarks
    ];
  });

  // Combine all rows
  const allRows = [...headerRows, ...dataRows];

  const ws = XLSX.utils.aoa_to_sheet(allRows);

  // Set column widths
  ws['!cols'] = [
    { wch: 6 }, // S.No
    { wch: 22 }, // Enrollment
    { wch: 25 }, // Name
    { wch: 18 }, // Programme
    { wch: 12 }, // Course Code
    { wch: 25 }, // Course Name
    { wch: 14 }, // Quiz
    { wch: 18 }, // OBT
    { wch: 18 }, // Viva
    { wch: 14 }, // Class Test
    { wch: 22 }, // Assignment
    { wch: 22 }, // Field Visit
    { wch: 18 }, // Student Driven
    { wch: 18 }, // Literature
    { wch: 14 }, // Attendance
    { wch: 8 }, // Total
    { wch: 12 }, // Remarks
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const fileName = `${course.code}_Evaluation_Report.xlsx`.replace(/[^a-z0-9._-]/gi, '_');
  const path = buildCanonicalDrivePath(facultyName, course, 'ScoreReports');

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, course.marksheetDriveId);
};
