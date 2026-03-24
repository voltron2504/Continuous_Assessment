import React, { useState, useEffect } from 'react';
import { useAppContext } from '../../../shared/context/AppContext';
import { getFileContent } from '../../../shared/services/googleDriveService';
import { toastError } from '../../../shared/utils/toast';
import { Question } from '../../../shared/types/types';

interface AssessmentDetailViewProps {
  isDarkMode: boolean;
  viewingResultId: string;
  setViewingResultId: (id: string | null) => void;
}

const AssessmentDetailView: React.FC<AssessmentDetailViewProps> = ({
  isDarkMode,
  viewingResultId,
  setViewingResultId,
}) => {
  const {
    user,
    courses,
    assessments,
    marksMap: marks,
    submissionsMap: submissions,
    questionsMap: questions,
    settings,
  } = useAppContext();

  const [localQuestions, setLocalQuestions] = useState<Question[]>([]);
  const [fetching, setFetching] = useState(false);

  const assessment = assessments.find((a) => a.id === viewingResultId);
  const course = courses.find((c) => c.id === assessment?.courseId);
  const sub = submissions[`${viewingResultId}_${user?.id}`];
  const mark = marks[`${viewingResultId}_${user?.id}`];

  useEffect(() => {
    if (
      viewingResultId &&
      (!questions[viewingResultId] || questions[viewingResultId].length === 0)
    ) {
      if (assessment?.driveFileId && settings?.googleAppsScriptUrl) {
        setFetching(true);
        getFileContent(assessment.driveFileId, settings.googleAppsScriptUrl)
          .then((fetched) => {
            if (fetched) setLocalQuestions(fetched);
          })
          .catch(() => toastError('Error loading question paper from Drive.'))
          .finally(() => setFetching(false));
      }
    } else if (questions[viewingResultId]) {
      setLocalQuestions(questions[viewingResultId]);
    }
  }, [viewingResultId, assessment, questions, settings]);

  const renderTextWithLinks = (text: string) => {
    if (!text) return null;
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.split(urlRegex).map((part, i) => {
      if (part.match(urlRegex)) {
        return (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary hover:underline underline-offset-4 decoration-2"
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };

  return (
    <div
      className={`fixed inset-0 z-[200] overflow-y-auto ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-slate-50 text-slate-800'}`}
    >
      <div
        className={`sticky top-0 z-50 px-6 py-4 flex flex-wrap justify-between items-center backdrop-blur-3xl border-b gap-4 ${isDarkMode ? 'bg-slate-900/80 border-slate-800' : 'bg-white/80 border-slate-200'}`}
      >
        <div className="flex items-center gap-4">
          <button
            onClick={() => setViewingResultId(null)}
            className={`size-10 rounded-full flex items-center justify-center transition-colors ${isDarkMode ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`}
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <div>
            <h2 className="font-black text-lg tracking-tight uppercase">
              {assessment?.title} Report
            </h2>
            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
              {course?.title} • SEM {user?.semester}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4 ml-auto">
          <div
            className={`px-5 py-2 rounded-2xl border flex flex-col items-center ${isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-100 text-emerald-600'}`}
          >
            <span className="text-[9px] font-semibold uppercase tracking-wide opacity-60">
              Obtained Score
            </span>
            <span className="text-xl font-black">
              {mark?.score} / {assessment?.maxScore}
            </span>
          </div>
          <button
            onClick={() => setViewingResultId(null)}
            className="hidden md:block bg-slate-900 dark:bg-primary text-white dark:text-slate-950 px-8 py-3 rounded-2xl font-semibold text-xs uppercase tracking-wide"
          >
            Close Report
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto py-12 px-6 space-y-8 pb-24">
        {fetching ? (
          <div className="py-20 flex flex-col items-center text-slate-400">
            <span className="animate-spin material-symbols-outlined text-4xl mb-4">sync</span>
            <p className="font-bold">Fetching report content...</p>
          </div>
        ) : localQuestions.length === 0 ? (
          <div className="py-20 flex flex-col items-center text-slate-400 text-center">
            <span className="material-symbols-outlined text-6xl mb-4 opacity-20">inventory_2</span>
            <p className="font-bold text-sm uppercase tracking-wide">
              Question paper details not cached.
            </p>
          </div>
        ) : (
          localQuestions.map((q, i) => {
            const awardedMark = sub?.questionMarks?.[q.id] || 0;
            const response = sub?.answers?.[q.id];
            const isCorrect = q.type === 'mcq' ? response === q.correctAnswer : null;

            return (
              <div
                key={q.id}
                className={`p-8 md:p-10 rounded-[2.5rem] border shadow-sm ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'}`}
              >
                <div className="flex flex-col md:flex-row justify-between items-start gap-6 mb-8">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-3">
                      <span
                        className={`size-7 rounded-lg flex items-center justify-center font-black text-xs ${isDarkMode ? 'bg-primary/20 text-primary' : 'bg-primary/10 text-primary'}`}
                      >
                        {i + 1}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                      >
                        Evaluation Task
                      </span>
                    </div>
                    <h4 className="text-xl font-black leading-snug">
                      {renderTextWithLinks(q.text)}
                    </h4>
                  </div>
                  <div
                    className={`px-6 py-3 rounded-2xl border-2 flex flex-col items-center min-w-[120px] ${isDarkMode ? 'bg-slate-950 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-100 text-slate-600'}`}
                  >
                    <span className="text-[9px] font-semibold uppercase tracking-wide opacity-60">
                      Assigned Marks
                    </span>
                    <span
                      className={`text-lg font-black ${awardedMark > 0 ? 'text-emerald-500' : ''}`}
                    >
                      {awardedMark} / {q.marks}
                    </span>
                  </div>
                </div>

                {q.imageUrl && (
                  <div className="mb-8 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800">
                    <img src={q.imageUrl} alt="" className="w-full h-auto max-h-[500px]" />
                  </div>
                )}

                <div className="space-y-6">
                  <div className="space-y-3">
                    <h5 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      Your Recorded Response
                    </h5>
                    <div
                      className={`p-6 rounded-2xl border text-sm ${isDarkMode ? 'bg-slate-950/50 border-slate-800' : 'bg-slate-50 border-slate-200 text-slate-700'} whitespace-pre-wrap font-medium`}
                    >
                      {response || <span className="italic opacity-50">No response provided.</span>}
                    </div>
                  </div>

                  {q.type === 'mcq' && q.correctAnswer && (
                    <div
                      className={`p-5 rounded-2xl border flex items-start gap-4 ${isCorrect ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-red-500/10 border-red-500/20'}`}
                    >
                      <span
                        className={`material-symbols-outlined ${isCorrect ? 'text-emerald-500' : 'text-red-500'}`}
                      >
                        {isCorrect ? 'check_circle' : 'cancel'}
                      </span>
                      <p className="text-xs font-bold leading-none">
                        {isCorrect
                          ? 'Correct response matched.'
                          : `Correct expected option: ${q.correctAnswer}`}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default AssessmentDetailView;
