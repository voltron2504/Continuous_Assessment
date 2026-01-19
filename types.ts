
export type Role = 'admin' | 'faculty' | 'student';

export interface User {
  name: string;
  role: Role;
  id?: string;
  email?: string;
  avatar?: string;
  programId?: string;
  specialization?: string;
  semester?: string;
  prfId?: string;
  password?: string;
}

export interface UniversitySettings {
  name: string;
  school: string;
  logoUrl: string;
  supportEmail?: string;
}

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
}

export interface EvaluationComponent {
  id: string;
  name: string;
  weightage: number;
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
  evaluationScheme?: EvaluationComponent[];
}

export interface Student {
  id: string;
  name: string;
  prfId: string;
  password?: string;
  avatar: string;
  programId: string;
  specialization: string;
  semester: string;
  year: string; // Academic Session/Year
}

export type AssessmentType = string;

export interface AssessmentTemplate {
  id: string;
  name: string;
  defaultMaxScore: number;
  defaultWeightage: number;
}

export interface Assessment {
  id: string;
  courseId: string;
  title: string;
  type: AssessmentType;
  date: string;
  maxScore: number;
  weightage: number;
  status: 'draft' | 'completed';
}

export interface Question {
  id: string | number;
  text: string;
  type: 'short' | 'long' | 'mcq' | 'file_upload';
  marks: number;
  options?: string[];
}

export interface Submission {
  assessmentId: string;
  studentId: string;
  answers: Record<string, any>;
  questionMarks: Record<string, number>;
  status: 'submitted' | 'graded';
  editCount: number; // 0 = First attempt, 1 = Final edit, 2 = Locked
}

export interface Mark {
  score: number;
  status: 'present' | 'absent';
  remarks: string;
}
