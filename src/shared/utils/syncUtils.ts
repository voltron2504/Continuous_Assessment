import * as XLSX from 'xlsx';
import { syncFileWithRetry } from '../services/googleDriveService';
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
import { buildCanonicalDrivePath, resolveSemesterSession } from './drivePaths';
import { buildStudentEvaluationWorkbook } from './excelGenerator';
import {
  buildPdfDocumentHtml,
  buildPdfQuestionBlocksHtml,
  pdfDocumentVariants,
  renderPdfHtmlToBlob,
} from './pdfDocument';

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
  const element = document.createElement('div');
  const componentTitle = assessment.scheme || assessment.type;
  element.innerHTML = buildPdfDocumentHtml(settings, {
    componentTitle,
    subtitle: pdfDocumentVariants['question-paper'].subtitle,
    metadataRows: [
      {
        label: 'Course: ',
        value: `${course.title}${course.specialization ? ` (${course.specialization})` : ''}`,
      },
      { label: 'Code: ', value: course.code },
      { label: 'Semester: ', value: course.semester },
      { label: 'Component: ', value: componentTitle },
      { label: 'Max Marks: ', value: assessment.maxScore },
      { label: 'Time: ', value: `${assessment.timeLimit || 120} Minutes` },
    ],
    bodyHtml: buildPdfQuestionBlocksHtml({
      questions,
      assessmentType: assessment.type,
      highlightSelectedChoice: false,
    }),
  });

  const fileName = `${course.code}_${assessment.type}_QP.pdf`.replace(/[^a-z0-9.]/gi, '_');
  const blob = await renderPdfHtmlToBlob(element.innerHTML, {
    filename: fileName,
    html2canvasScale: 2,
  });
  const category = 'QuestionPapers';
  const path = buildCanonicalDrivePath(
    facultyName,
    course,
    category,
    assessment.type,
    resolveSemesterSession(course, settings),
  );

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
  settings?: UniversitySettings,
): Promise<string> => {
  const fileName = `${course.code}_${assessment.type}_Questions.json`.replace(/[^a-z0-9.]/gi, '_');
  const category = 'QuestionPapers';
  const path = buildCanonicalDrivePath(
    facultyName,
    course,
    category,
    assessment.type,
    resolveSemesterSession(course, settings),
  );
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
  const componentTitle = assessment.scheme || assessment.type;
  const orderedQuestions = questions.length > 0 ? questions : [];
  element.innerHTML = buildPdfDocumentHtml(settings, {
    componentTitle,
    subtitle: pdfDocumentVariants['typed-submission'].subtitle,
    metadataRows: [
      { label: 'Student Name: ', value: student.name },
      { label: 'PRF No: ', value: student.prfId },
      { label: 'Subject: ', value: course.title },
      { label: 'Code: ', value: course.code },
      { label: 'Semester: ', value: course.semester },
      {
        label: 'Submitted At: ',
        value: submission.submittedAt
          ? new Date(submission.submittedAt).toLocaleString()
          : new Date().toLocaleString(),
      },
    ],
    bodyHtml: buildPdfQuestionBlocksHtml({
      questions: orderedQuestions,
      answers: submission.answers || {},
      assessmentType: assessment.type,
      showAnswers: true,
      highlightSelectedChoice: true,
      showAutoGradedScore: true,
    }),
  });

  const fileName = `${student.name}_${student.prfId}_${assessment.type}_${course.code}.pdf`.replace(
    /[^a-z0-9._-]/gi,
    '_',
  );
  const blob = await renderPdfHtmlToBlob(element.innerHTML, {
    filename: fileName,
    html2canvasScale: 1.5,
  });
  const category = 'Submissions';
  const path = buildCanonicalDrivePath(
    facultyName,
    course,
    category,
    assessment.type,
    resolveSemesterSession(course, settings),
  );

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

  const path = buildCanonicalDrivePath(
    facultyName,
    course,
    'ScoreReports',
    'Excel',
    resolveSemesterSession(course, settings),
  );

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
  settings?: UniversitySettings,
): Promise<string> => {
  const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([excelBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const path = buildCanonicalDrivePath(
    facultyName,
    course,
    'ScoreReports',
    'Excel',
    resolveSemesterSession(course, settings),
  );

  return await syncFileWithRetry(blob, fileName, path, scriptUrl, course.marksheetDriveId);
};
