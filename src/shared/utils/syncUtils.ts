import * as XLSX from 'xlsx';
import html2pdf from 'html2pdf.js';
import { syncFileWithRetry } from '../services/googleDriveService';
import { getPdfHeaderHtml } from './pdfHeaderHtml';
import {
  Course,
  Assessment,
  Question,
  Submission,
  Student,
  UniversitySettings,
  Mark,
  Program,
} from '../types/types';
import { sanitizeHtml, escapeHtml } from './sanitize';
import { buildCanonicalDrivePath } from './drivePaths';
import { buildStudentEvaluationWorkbook } from './excelGenerator';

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

  // Config-driven header logic (removed unused vars)

  // Use unified header HTML for all PDFs
  const element = document.createElement('div');
  // Compose the header line as: {Component Type} - Question Paper
  const baseType = assessment.scheme || assessment.type;
  const headerLine = `${baseType} - Question Paper`;
  element.innerHTML = `
    <div style="font-family: 'Times New Roman', serif; padding: 40px; color: #000000 !important; background: white; -webkit-print-color-adjust: exact;">
      ${getPdfHeaderHtml(baseType, settings, { extraLines: [headerLine] })}
      <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px 60px; margin-bottom: 30px; font-size: 11pt; word-break: break-word;">
        <div><strong>Course:</strong> ${escapeHtml(course.title + (course.specialization ? ` (${course.specialization})` : ''))}</div>
        <div><strong>Code:</strong> ${escapeHtml(course.code)}</div>
        <div><strong>Semester:</strong> ${course.semester}</div>
        <div><strong>Component:</strong> ${escapeHtml(assessment.scheme || assessment.type)}</div>
        <div><strong>Max Marks:</strong> ${assessment.maxScore}</div>
        <div><strong>Time:</strong> ${assessment.timeLimit || 120} Minutes</div>
      </div>
      <div style="border-top: 2px solid #000000; padding-top: 20px;">
        ${questions
          .map((q, i) => {
            let optionsHtml = '';
            if (
              (assessment.type.toLowerCase().includes('quiz') || q.type === 'mcq') &&
              q.options &&
              Array.isArray(q.options)
            ) {
              optionsHtml =
                `<div style="margin-left: 32px; margin-top: 4px;">` +
                q.options
                  .map((opt, idx) => {
                    const optLabel = String.fromCharCode(65 + idx); // A, B, C, D
                    return `<div style="margin-bottom: 2px;">${optLabel}. ${sanitizeHtml(opt)}</div>`;
                  })
                  .join('') +
                `</div>`;
            }
            return `
              <div style="margin-bottom: 20px; page-break-inside: avoid;">
                <div style="display: flex; justify-content: space-between; align-items: flex-start;">
                  <div style="flex: 1; padding-right: 20px;"><strong>Q${i + 1}.</strong> ${sanitizeHtml(q.text)}</div>
                  <div style="font-weight: bold;">[${q.marks}]</div>
                </div>
                ${optionsHtml}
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
      filename: 'TEMP.pdf',
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2 },
      jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' },
    })
    .outputPdf('blob');

  const fileName = `${course.code}_${assessment.type}_QP.pdf`.replace(/[^a-z0-9.]/gi, '_');
  const category = 'QuestionPapers';
  const path = buildCanonicalDrivePath(facultyName, course, category, assessment.type);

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
  const category = 'QuestionPapers';
  const path = buildCanonicalDrivePath(facultyName, course, category, assessment.type);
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
  // Compose the header line as: {Component Type} - Student Submission
  const baseType = assessment.scheme || assessment.type;
  const headerLine = `${baseType} - Student Submission`;
  element.innerHTML = `
        <div style="font-family: 'Times New Roman', serif; padding: 40px; color: #000000 !important; background: white; -webkit-print-color-adjust: exact;">
            ${getPdfHeaderHtml(baseType, settings, { extraLines: [headerLine] })}
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 16px 60px; margin-bottom: 30px; font-size: 11pt; word-break: break-word;">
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
  const category = 'Submissions';
  const path = buildCanonicalDrivePath(facultyName, course, category, assessment.type);

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, submission.driveFileId);
};
/**
 * Generates and Syncs Marksheet to Drive (NIU Format) using standardized generator
 */
export const syncMarksheet = async (
  course: Course,
  courseAssessments: Assessment[],
  courseStudents: Student[],
  marks: Record<string, Mark>,
  programs: Program[],
  settings: UniversitySettings,
  scriptUrl: string,
  facultyName: string,
): Promise<string> => {
  const { workbook, fileName } = buildStudentEvaluationWorkbook(
    course,
    facultyName,
    courseStudents,
    courseAssessments,
    marks,
    programs,
    settings,
  );

  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const path = buildCanonicalDrivePath(facultyName, course, 'ScoreReports', 'Excel');

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, course.marksheetDriveId);
};

/**
 * Generic helper to sync an already built evaluation report workbook to Drive
 */
export const syncEvaluationReport = async (
  workbook: XLSX.WorkBook,
  fileName: string,
  course: Course,
  scriptUrl: string,
  facultyName: string,
): Promise<string> => {
  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const path = buildCanonicalDrivePath(facultyName, course, 'ScoreReports', 'Excel');

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, course.marksheetDriveId);
};
