
import { AssessmentTemplate, Program, Faculty, Course, Student, UniversitySettings } from './types';

export const INITIAL_ASSESSMENT_TEMPLATES: AssessmentTemplate[] = [
  { id: 'at1', name: "Class Test", defaultMaxScore: 20, defaultWeightage: 10 },
  { id: 'at2', name: "Viva Voce", defaultMaxScore: 10, defaultWeightage: 5 },
  { id: 'at3', name: "Open Book Test", defaultMaxScore: 30, defaultWeightage: 15 },
  { id: 'at4', name: "Home Written Assignment", defaultMaxScore: 15, defaultWeightage: 5 },
  { id: 'at5', name: "Quiz", defaultMaxScore: 10, defaultWeightage: 5 },
  { id: 'at6', name: "Literature Review", defaultMaxScore: 25, defaultWeightage: 10 },
  { id: 'at7', name: "Student Driven Activity", defaultMaxScore: 20, defaultWeightage: 10 },
  { id: 'at8', name: "Attendance", defaultMaxScore: 5, defaultWeightage: 5 },
  { id: 'at9', name: "Field Visit", defaultMaxScore: 20, defaultWeightage: 10 }
];

export const INITIAL_PROGRAMS: Program[] = [
  { id: 'p1', name: 'B.Tech Computer Science', totalSemesters: 8, specializations: ['AI & ML', 'Cybersecurity', 'Core'] },
  { id: 'p2', name: 'B.Sc Physics', totalSemesters: 6, specializations: ['Astrophysics', 'Core'] },
  { id: 'p3', name: 'M.A. English', totalSemesters: 4, specializations: ['Literature', 'Communication'] }
];

export const INITIAL_FACULTY: Faculty[] = [
  { id: 'f1', name: "Dr. Robert Chen", email: "robert@niu.edu.in", dept: "Computer Science" },
  { id: 'f2', name: "Dr. Elena Rodriguez", email: "elena@niu.edu.in", dept: "Physics" },
  { id: 'f3', name: "Naman Soni", email: "naman.soni@niu.edu.in", dept: "Design" },
];

export const INITIAL_COURSES: Course[] = [
  { 
    id: 'c1', 
    code: 'CS301', 
    title: 'Advanced Machine Learning', 
    semester: '3', 
    programId: 'p1', 
    specialization: 'AI & ML', 
    facultyId: 'f1', 
    studentCount: 45, 
    progress: 65,
    evaluationScheme: INITIAL_ASSESSMENT_TEMPLATES.map((t, idx) => ({
      id: `ec1_${idx}`,
      name: t.name,
      weightage: t.defaultWeightage,
      maxMarks: t.defaultMaxScore
    }))
  },
  { 
    id: 'c2', 
    code: 'CS302', 
    title: 'Neural Networks', 
    semester: '3', 
    programId: 'p1', 
    specialization: 'AI & ML', 
    facultyId: 'f1', 
    studentCount: 42, 
    progress: 40,
    evaluationScheme: INITIAL_ASSESSMENT_TEMPLATES.map((t, idx) => ({
      id: `ec2_${idx}`,
      name: t.name,
      weightage: t.defaultWeightage,
      maxMarks: t.defaultMaxScore
    }))
  },
];

export const INITIAL_STUDENTS: Student[] = [
  { id: 's1', name: "Alex Johnson", prfId: "2025-PRF-101", password: "2025-PRF-101", avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Alex", programId: 'p1', specialization: 'AI & ML', semester: '3', year: '2025' },
  { id: 's2', name: "Sarah Miller", prfId: "2025-PRF-102", password: "2025-PRF-102", avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah", programId: 'p1', specialization: 'AI & ML', semester: '3', year: '2025' },
];

export const INITIAL_SETTINGS: UniversitySettings = {
  name: "Noida International University",
  school: "School of Engineering & Technology",
  logoUrl: "https://api.dicebear.com/7.x/identicon/svg?seed=NIU",
  supportEmail: "support@niu.edu.in"
};
