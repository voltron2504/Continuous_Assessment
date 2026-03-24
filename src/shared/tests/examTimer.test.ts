import { describe, expect, it } from 'vitest';
import { evaluateTimerTick } from '../utils/examTimer';

describe('exam timer logic', () => {
  it('keeps null timer unchanged', () => {
    expect(evaluateTimerTick(null)).toEqual({
      nextTimeLeft: null,
      shouldFinish: false,
      shouldShowOneMinuteWarning: false,
    });
  });

  it('decrements normal timer values by one second', () => {
    expect(evaluateTimerTick(120)).toEqual({
      nextTimeLeft: 119,
      shouldFinish: false,
      shouldShowOneMinuteWarning: false,
    });
  });

  it('triggers one-minute warning at 61 seconds', () => {
    expect(evaluateTimerTick(61)).toEqual({
      nextTimeLeft: 60,
      shouldFinish: false,
      shouldShowOneMinuteWarning: true,
    });
  });

  it('finishes at 1 second or lower', () => {
    expect(evaluateTimerTick(1)).toEqual({
      nextTimeLeft: 0,
      shouldFinish: true,
      shouldShowOneMinuteWarning: false,
    });
    expect(evaluateTimerTick(0)).toEqual({
      nextTimeLeft: 0,
      shouldFinish: true,
      shouldShowOneMinuteWarning: false,
    });
  });
});
