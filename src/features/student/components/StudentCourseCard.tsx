import React from 'react';
import { Course, Assessment, Mark, Submission } from '../../../shared/types/types';
import { getAssessmentTypeDisplayName } from '../../../shared/utils/assessmentType';

interface StudentCourseCardProps {
  isDarkMode: boolean;
  assessment: Assessment;
  course: Course;
  submission?: Submission;
  mark?: Mark;
  onAttempt?: () => void;
  onViewResult?: () => void;
}

const StudentCourseCard: React.FC<StudentCourseCardProps> = ({
  isDarkMode,
  assessment,
  course,
  submission,
  mark,
  onAttempt,
  onViewResult,
}) => {
  const assessmentLabel = getAssessmentTypeDisplayName(assessment.title || assessment.type);
  const isPastDeadline = assessment.deadline ? new Date(assessment.deadline) < new Date() : false;
  const isCompleted = !!(mark || (submission && submission.attempts >= 1));
  const missedDeadline = isPastDeadline && !isCompleted && !submission;

  return (
    <div
      className={`rounded-[2rem] border flex flex-col overflow-hidden transition-all hover:shadow-lg ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-sm'}`}
    >
      {/* Card Header */}
      <div className={`px-7 pt-7 pb-5 flex-1`}>
        <div className="flex items-start justify-between gap-3 mb-4">
          <div
            className={`px-2.5 py-1 rounded-lg text-[9px] font-black uppercase tracking-[0.15em] ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
          >
            {course.code}
          </div>
          {isCompleted ? (
            <div
              className={`size-7 rounded-full flex items-center justify-center shrink-0 ${isDarkMode ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}
            >
              <span className="material-symbols-outlined text-[16px]">check</span>
            </div>
          ) : missedDeadline ? (
            <span
              className={`text-[9px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-lg ${isDarkMode ? 'bg-red-500/10 text-red-400' : 'bg-red-50 text-red-500'}`}
            >
              Deadline Passed
            </span>
          ) : assessment.deadline ? (
            <span
              className={`text-[9px] font-bold px-2.5 py-1 rounded-lg ${isPastDeadline ? (isDarkMode ? 'bg-red-500/10 text-red-400' : 'bg-red-50 text-red-600') : isDarkMode ? 'bg-amber-500/10 text-amber-400' : 'bg-amber-50 text-amber-600'}`}
            >
              Due {new Date(assessment.deadline).toLocaleDateString()}
            </span>
          ) : null}
        </div>

        <h3
          className={`text-base font-black leading-snug tracking-tight mb-1 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
        >
          {assessmentLabel}
        </h3>
        <p
          className={`text-[10px] font-bold uppercase tracking-wide mb-4 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
        >
          {course.title}
        </p>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`text-[9px] font-semibold uppercase tracking-wide px-2.5 py-1 rounded-full ${isDarkMode ? 'bg-primary/10 text-primary border border-primary/20' : 'bg-primary/10 text-primary border border-primary/10'}`}
          >
            {getAssessmentTypeDisplayName(assessment.type)}
          </span>
          {assessment.maxScore && (
            <span
              className={`text-[9px] font-bold uppercase tracking-wide px-2.5 py-1 rounded-full ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
            >
              {assessment.maxScore} marks
            </span>
          )}
        </div>

        {/* Score display for completed */}
        {isCompleted && mark && (
          <div
            className={`mt-5 p-4 rounded-2xl border flex items-center justify-between ${isDarkMode ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-emerald-50 border-emerald-100'}`}
          >
            <div>
              <p
                className={`text-[9px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-emerald-500/60' : 'text-emerald-600/60'}`}
              >
                Score Obtained
              </p>
              <p
                className={`text-2xl font-black ${isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}
              >
                {mark.total ?? mark.score ?? '—'}
                <span
                  className={`text-sm font-bold ml-1 ${isDarkMode ? 'text-emerald-500/50' : 'text-emerald-500/70'}`}
                >
                  / {assessment.maxScore}
                </span>
              </p>
            </div>
            <span
              className={`material-symbols-outlined text-3xl ${isDarkMode ? 'text-emerald-500/30' : 'text-emerald-300'}`}
            >
              verified
            </span>
          </div>
        )}

        {isCompleted && !mark && submission && (
          <div
            className={`mt-5 p-4 rounded-2xl border flex items-center gap-3 ${isDarkMode ? 'bg-slate-800/50 border-slate-700' : 'bg-slate-50 border-slate-200'}`}
          >
            <span
              className={`material-symbols-outlined text-xl ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
            >
              pending
            </span>
            <div>
              <p
                className={`text-[9px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
              >
                Submitted
              </p>
              <p
                className={`text-xs font-bold ${isDarkMode ? 'text-slate-400' : 'text-slate-600'}`}
              >
                Awaiting evaluation
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Card Footer */}
      <div
        className={`px-7 pb-7 pt-4 border-t ${isDarkMode ? 'border-slate-800' : 'border-slate-100'}`}
      >
        {isCompleted ? (
          <button
            onClick={onViewResult}
            className={`w-full py-3 rounded-2xl font-semibold text-[10px] uppercase tracking-wide transition-all flex items-center justify-center gap-2 ${isDarkMode ? 'bg-slate-800 hover:bg-slate-700 text-white' : 'bg-slate-100 hover:bg-slate-200 text-slate-800'}`}
          >
            <span className="material-symbols-outlined text-[16px]">open_in_new</span>
            View Report
          </button>
        ) : (
          <button
            onClick={!missedDeadline ? onAttempt : undefined}
            disabled={missedDeadline}
            className={`w-full py-3 rounded-2xl font-semibold text-[10px] uppercase tracking-wide transition-all flex items-center justify-center gap-2 ${
              missedDeadline
                ? 'bg-red-500/10 text-red-500 border border-red-500/20 cursor-not-allowed'
                : 'bg-primary text-slate-950 hover:brightness-110 shadow-lg shadow-primary/20'
            }`}
          >
            {missedDeadline ? (
              <>
                <span className="material-symbols-outlined text-[16px]">block</span> Missed Deadline
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-[16px]">play_arrow</span> Attempt
                Assessment
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

export default StudentCourseCard;
