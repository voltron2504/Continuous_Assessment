export interface TimerTickResult {
  nextTimeLeft: number | null;
  shouldFinish: boolean;
  shouldShowOneMinuteWarning: boolean;
}

export const evaluateTimerTick = (timeLeft: number | null): TimerTickResult => {
  if (timeLeft === null) {
    return {
      nextTimeLeft: null,
      shouldFinish: false,
      shouldShowOneMinuteWarning: false,
    };
  }

  if (timeLeft <= 1) {
    return {
      nextTimeLeft: 0,
      shouldFinish: true,
      shouldShowOneMinuteWarning: false,
    };
  }

  return {
    nextTimeLeft: timeLeft - 1,
    shouldFinish: false,
    shouldShowOneMinuteWarning: timeLeft === 61,
  };
};
