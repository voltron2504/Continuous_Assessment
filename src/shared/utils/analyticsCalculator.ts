import { Assessment, Course, Mark, Student, Submission } from '../types/types';

export interface GradeBucket {
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  count: number;
}

export interface AnalyticsMetrics {
  passRate: number;
  averageScorePercent: number;
  totalEvaluated: number;
  completionRate: number;
  gradeDistribution: GradeBucket[];
  componentDistribution: Array<{ component: string; averagePercent: number; count: number }>;
  courseAverages: Array<{ courseCode: string; courseTitle: string; averagePercent: number }>;
  trendByMonth: Array<{ month: string; averagePercent: number; count: number }>;
}

interface AnalyticsInput {
  viewCourses: Course[];
  filteredStudents: Student[];
  assessments: Assessment[];
  marks: Mark[];
  submissions: Submission[];
}

const getMarkScore = (mark: Mark): number => {
  if (typeof mark.score === 'number') return mark.score;
  return typeof mark.total === 'number' ? mark.total : 0;
};

const toPercent = (score: number, max: number): number => {
  if (!max || max <= 0) return 0;
  return (score / max) * 100;
};

const gradeFromPercent = (percent: number): 'A' | 'B' | 'C' | 'D' | 'F' => {
  if (percent >= 80) return 'A';
  if (percent >= 70) return 'B';
  if (percent >= 60) return 'C';
  if (percent >= 40) return 'D';
  return 'F';
};

export const calculateAnalyticsMetrics = ({
  viewCourses,
  filteredStudents,
  assessments,
  marks,
  submissions,
}: AnalyticsInput): AnalyticsMetrics => {
  const courseIds = new Set(viewCourses.map((c) => c.id));
  const studentIds = new Set(filteredStudents.map((s) => s.id));
  const relevantAssessments = assessments.filter((a) => courseIds.has(a.courseId));
  const assessmentMap = new Map(relevantAssessments.map((a) => [a.id, a]));

  const relevantMarks = marks.filter((m) => {
    const assessment = assessmentMap.get(m.assessmentId || m.id.split('_')[0]);
    const studentId = m.studentId || m.id.split('_')[1];
    return !!assessment && studentIds.has(studentId);
  });

  const scoresWithContext = relevantMarks
    .map((mark) => {
      const assessmentId = mark.assessmentId || mark.id.split('_')[0];
      const studentId = mark.studentId || mark.id.split('_')[1];
      const assessment = assessmentMap.get(assessmentId);
      if (!assessment || !studentIds.has(studentId)) return null;
      const score = getMarkScore(mark);
      return {
        assessment,
        score,
        percent: toPercent(score, assessment.maxScore),
        studentId,
      };
    })
    .filter(Boolean) as Array<{
    assessment: Assessment;
    score: number;
    percent: number;
    studentId: string;
  }>;

  const passed = scoresWithContext.filter((item) => item.percent >= 40).length;
  const averageScorePercent = scoresWithContext.length
    ? scoresWithContext.reduce((sum, item) => sum + item.percent, 0) / scoresWithContext.length
    : 0;

  const gradeCounter: Record<'A' | 'B' | 'C' | 'D' | 'F', number> = {
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    F: 0,
  };
  scoresWithContext.forEach((item) => {
    gradeCounter[gradeFromPercent(item.percent)] += 1;
  });

  const componentMap = new Map<string, { sum: number; count: number }>();
  scoresWithContext.forEach((item) => {
    const key = item.assessment.type || 'Unknown';
    const current = componentMap.get(key) || { sum: 0, count: 0 };
    componentMap.set(key, { sum: current.sum + item.percent, count: current.count + 1 });
  });

  const courseMap = new Map<string, { code: string; title: string; sum: number; count: number }>();
  scoresWithContext.forEach((item) => {
    const course = viewCourses.find((c) => c.id === item.assessment.courseId);
    if (!course) return;
    const current = courseMap.get(course.id) || {
      code: course.code,
      title: course.title,
      sum: 0,
      count: 0,
    };
    courseMap.set(course.id, {
      ...current,
      sum: current.sum + item.percent,
      count: current.count + 1,
    });
  });

  const trendMap = new Map<string, { sum: number; count: number }>();
  scoresWithContext.forEach((item) => {
    const month = (item.assessment.date || '').slice(0, 7) || 'Unknown';
    const current = trendMap.get(month) || { sum: 0, count: 0 };
    trendMap.set(month, { sum: current.sum + item.percent, count: current.count + 1 });
  });

  const relevantSubmissions = submissions.filter((s) => {
    return (
      courseIds.has(assessmentMap.get(s.assessmentId)?.courseId || '') &&
      studentIds.has(s.studentId)
    );
  });

  const expectedSubmissionCount = relevantAssessments.reduce((sum, assessment) => {
    const courseStudents = filteredStudents.filter((student) => {
      const course = viewCourses.find((c) => c.id === assessment.courseId);
      return (
        !!course && student.programId === course.programId && student.semester === course.semester
      );
    }).length;
    return sum + courseStudents;
  }, 0);

  const submittedCount = relevantSubmissions.filter(
    (s) => s.status === 'submitted' || s.status === 'graded',
  ).length;

  return {
    passRate: scoresWithContext.length ? (passed / scoresWithContext.length) * 100 : 0,
    averageScorePercent,
    totalEvaluated: scoresWithContext.length,
    completionRate: expectedSubmissionCount ? (submittedCount / expectedSubmissionCount) * 100 : 0,
    gradeDistribution: [
      { grade: 'A', count: gradeCounter.A },
      { grade: 'B', count: gradeCounter.B },
      { grade: 'C', count: gradeCounter.C },
      { grade: 'D', count: gradeCounter.D },
      { grade: 'F', count: gradeCounter.F },
    ],
    componentDistribution: Array.from(componentMap.entries()).map(([component, value]) => ({
      component,
      averagePercent: value.count ? value.sum / value.count : 0,
      count: value.count,
    })),
    courseAverages: Array.from(courseMap.values()).map((item) => ({
      courseCode: item.code,
      courseTitle: item.title,
      averagePercent: item.count ? item.sum / item.count : 0,
    })),
    trendByMonth: Array.from(trendMap.entries())
      .map(([month, value]) => ({
        month,
        averagePercent: value.count ? value.sum / value.count : 0,
        count: value.count,
      }))
      .sort((a, b) => a.month.localeCompare(b.month)),
  };
};
