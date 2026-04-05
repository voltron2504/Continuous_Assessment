export type Role = 'admin' | 'faculty' | 'student';

export interface User {
  name: string;
  role: Role;
  id?: string;
  email?: string;
  programId?: string;
  specialization?: string;
  semester?: string;
  prfId?: string;
  password?: string;
}

export interface UniversitySettings {
  id?: string; // For persistence
  name: string;
  school: string;
  logoUrl: string;
  logoScale?: number; // Scale factor for logo (0.5 to 2, default 1)
  headerImageUrl?: string; // University Header Image for documents
  headerImageScale?: number;
  supportEmail?: string;
  academicSession?: string; // Current session eg. "2025-26"
  googleDriveFolderId?: string;
  googleAppsScriptUrl?: string;
  adminPassword?: string; // Stored admin PIN
  minAppVersion?: number; // Minimum required version to force refresh
  devModeEnabled?: boolean; // Enable bypass logic
}

const parseAppVersion = (rawValue?: string): number => {
  const normalized = String(rawValue || '').trim();
  const parsed = Number(normalized);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return 0;
};

export const APP_VERSION = parseAppVersion(import.meta.env.VITE_APP_VERSION); // Build timestamp (YYYYMMDDHHmm)

export interface Program {
  id: string;
  name: string;
  totalSemesters: number;
  specializations: string[];
}

export interface Faculty {
  id: string;
  name: string;
  email: string;
  dept: string;
  photoUrl?: string;
}

export interface EvaluationComponent {
  id: string;
  name: string;
  maxMarks: number;
}

export interface Course {
  id: string;
  code: string;
  title: string;
  semester: string;
  programId: string;
  specialization: string;
  facultyId: string;
  studentCount: number;
  progress: number;
  year?: string; // Academic Session/Year
  evaluationScheme?: EvaluationComponent[];
  ciaMaxMarks?: number; // Subject-level Max Marks (default 40)
  marksheetDriveId?: string; // ID of the Excel marksheet on Google Drive
  sessionFaculty?: Record<string, string>; // session → facultyId map for historical tracking
  facultyHistory?: string[]; // all faculty IDs ever assigned (for querying)
}

export interface Student {
  id: string;
  name: string;
  prfId: string;
  password?: string;
  programId: string;
  specialization: string;
  semester: string;
  year: string; // Academic Session/Year
}

export type AssessmentType = 'Short Answer' | 'Direct Entry' | 'MCQ' | 'Report Upload';

export interface AssessmentTemplate {
  id: string;
  name: string;
  defaultMaxScore: number;
}

export interface Assessment {
  id: string;
  courseId: string;
  title: string;
  type: AssessmentType | string; // Allow string for legacy compatibility but prefer enum
  date: string;
  maxScore: number;
  status: 'draft' | 'completed';
  timeLimit?: number; // Time limit in minutes
  deadline?: string; // ISO date string for submission deadline
  driveFileId?: string; // ID of the JSON file on Google Drive containing the assessment questions
  pdfFileId?: string; // ID of the PDF Question Paper on Google Drive
  allowNotesUpload?: boolean; // Faculty can allow students to upload a handwritten PDF
  published?: boolean; // Students can only see components once published by faculty
  session?: string; // Academic session this assessment belongs to (e.g. '2025-26')
  scheme?: string; // Optional evaluation component name (e.g. 'Class Test 1')
}

export interface Question {
  id: string | number;
  text: string;
  type: 'short' | 'long' | 'mcq' | 'file_upload';
  marks: number;
  options?: string[];
  correctAnswer?: string; // For MCQ auto-grading
  imageUrl?: string;
}

export interface Submission {
  assessmentId: string;
  studentId: string;
  answers: Record<string, any>;
  questionMarks: Record<string, number>;
  status: 'in_progress' | 'submitted' | 'graded';
  attempts: number; // Number of submission attempts by the student
  driveLinks?: Record<string, string>; // Maps Question ID to Drive File URL
  driveFolderId?: string; // Folder where student's files are stored for this submission
  id: string; // Composite Key: assessmentId_studentId
  startedAt?: number; // Timestamp when the attempt started
  driveFileId?: string; // ID of the PDF containing the student's typed answers (generated on submit)
  notesDriveFileId?: string; // ID of the uploaded handwritten notes PDF
  answersJsonDriveId?: string; // ID of the JSON answers file on Drive (preserves answers after Firestore strip)
  submissionMethod?: 'typed' | 'handwritten';
  remainingTime?: number; // Seconds remaining when the submission was saved
  submittedAt?: string;
  violations?: { timestamp: number; type: 'blur' | 'paste'; detail?: string }[];
}

export interface ActiveAttempt {
  id: string; // Composite Key: assessmentId_studentId
  assessmentId: string;
  studentId: string;
  status: 'active';
  startedAt: number;
  lastSavedAt: number;
  remainingTime?: number;
  draftAnswers?: Record<string, any>;
  submissionMethod?: 'typed' | 'handwritten';
  notesDriveFileId?: string;
}

export interface Mark {
  id: string; // Composite Key: assessmentId_studentId
  assessmentId?: string;
  studentId?: string;
  score: number;
  total?: number; // Backward-compatible alias for older records
  status: 'present' | 'absent';
  remarks: string;
  questionMarks?: Record<string, number>;
  isFinalized?: boolean;
  evaluatedBy?: string;
  evaluatedAt?: string;
  updatedAt?: string;
  notesScore?: number; // Direct score given for handwritten notes (mutually exclusive with question marks)
  useNotesScore?: boolean; // If true, use notesScore instead of question-based score
}

export type AuditActorRole = 'admin' | 'faculty' | 'student' | 'system';

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'submit'
  | 'grade_save'
  | 'grade_finalize'
  | 'unlock_marks'
  | 'unlock_attempt'
  | 'login'
  | 'password_change';

export interface AuditLog {
  id: string;
  actorId: string;
  actorRole: AuditActorRole;
  action: AuditAction;
  entity: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, any>;
  before?: Record<string, any> | null;
  after?: Record<string, any> | null;
  createdAt: string;
}
