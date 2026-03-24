import { describe, expect, it } from 'vitest';
import { calculateStudentCieTotal, calculateWeightedScore } from '../utils/markCalculations';
import { Assessment, Mark } from '../types/types';

describe('mark calculations', () => {
  it('calculates weighted score using score/maxScore*weightage', () => {
    expect(calculateWeightedScore(18, 20, 40)).toBe(36);
  });

  it('returns zero for missing or invalid inputs', () => {
    expect(calculateWeightedScore(undefined, 20, 40)).toBe(0);
    expect(calculateWeightedScore(10, 0, 40)).toBe(0);
    expect(calculateWeightedScore(10, 20, undefined)).toBe(0);
  });

  it('computes cumulative weighted and raw CIE totals', () => {
    const assessments = [
      { id: 'a1', maxScore: 20, weightage: 40 },
      { id: 'a2', maxScore: 10, weightage: 10 },
    ] as unknown as Assessment[];

    const marks: Record<string, Mark> = {
      a1_s1: { id: 'a1_s1', score: 18, status: 'present', remarks: '' },
      a2_s1: { id: 'a2_s1', score: 8, status: 'present', remarks: '' },
    };

    expect(calculateStudentCieTotal(assessments, 's1', marks, true)).toBeCloseTo(44, 5);
    expect(calculateStudentCieTotal(assessments, 's1', marks, false)).toBe(26);
  });
});
