import { Assessment, Mark } from '../types/types';

export const calculateWeightedScore = (
  score: number | undefined,
  maxScore: number | undefined,
  weightage: number | undefined,
): number => {
  if (!score || !maxScore || maxScore <= 0 || !weightage) return 0;
  return (score / maxScore) * weightage;
};

export const calculateStudentCieTotal = (
  assessments: Assessment[],
  studentId: string,
  marks: Record<string, Mark>,
  useWeighted = true,
): number => {
  return assessments.reduce((total, assessment) => {
    const mark = marks[`${assessment.id}_${studentId}`];
    if (!mark) return total;

    if (useWeighted) {
      const weighted = calculateWeightedScore(
        mark.score,
        assessment.maxScore,
        (assessment as Assessment & { weightage?: number }).weightage,
      );
      return total + weighted;
    }

    return total + (mark.score || 0);
  }, 0);
};
