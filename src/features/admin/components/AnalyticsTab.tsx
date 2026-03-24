import React, { useMemo } from 'react';
import { Assessment, Course, Mark, Student, Submission } from '../../../shared/types/types';
import { calculateAnalyticsMetrics } from '../../../shared/utils/analyticsCalculator';

interface AnalyticsTabProps {
  isDarkMode: boolean;
  viewCourses: Course[];
  filteredStudents: Student[];
  assessments: Assessment[];
  marks: Mark[];
  submissions: Submission[];
}

const gradeColors: Record<string, string> = {
  A: '#16a34a',
  B: '#0284c7',
  C: '#f59e0b',
  D: '#ea580c',
  F: '#dc2626',
};

const cardClass = (isDarkMode: boolean) =>
  `p-4 lg:p-8 rounded-2xl lg:rounded-glass-xl border relative overflow-hidden transition-all duration-400 ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`;

const titleClass = (isDarkMode: boolean) =>
  `text-[9px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.2em] mb-4 lg:mb-6 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`;

const statLabelClass = (isDarkMode: boolean) =>
  `text-[9px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.2em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`;

const statValueClass = (isDarkMode: boolean) =>
  `text-2xl lg:text-4xl font-black mt-1 lg:mt-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`;

const gridLineClass = (isDarkMode: boolean) =>
  isDarkMode ? 'border-slate-700/40' : 'border-slate-200';

const axisLabelClass = (isDarkMode: boolean) =>
  `text-[9px] lg:text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`;

const valueLabelClass = (isDarkMode: boolean) =>
  `text-[10px] lg:text-xs font-bold ${isDarkMode ? 'text-slate-200' : 'text-slate-700'}`;

const AnalyticsTab: React.FC<AnalyticsTabProps> = ({
  isDarkMode,
  viewCourses,
  filteredStudents,
  assessments,
  marks,
  submissions,
}) => {
  const metrics = useMemo(
    () =>
      calculateAnalyticsMetrics({ viewCourses, filteredStudents, assessments, marks, submissions }),
    [viewCourses, filteredStudents, assessments, marks, submissions],
  );

  const maxGradeCount = Math.max(...metrics.gradeDistribution.map((item) => item.count), 1);
  const maxComponentPercent = Math.max(
    ...metrics.componentDistribution.map((item) => item.averagePercent),
    1,
  );
  const maxCoursePercent = Math.max(
    ...metrics.courseAverages.map((item) => item.averagePercent),
    1,
  );

  const trendPoints = useMemo(() => {
    const data = metrics.trendByMonth;
    if (data.length === 0) return '';
    if (data.length === 1) return '8,88';

    return data
      .map((item, index) => {
        const x = 8 + (index / (data.length - 1)) * 84;
        const y = 88 - Math.max(0, Math.min(item.averagePercent, 100)) * 0.8;
        return `${x},${y}`;
      })
      .join(' ');
  }, [metrics.trendByMonth]);

  const pieGradient = useMemo(() => {
    const total = metrics.gradeDistribution.reduce((sum, item) => sum + item.count, 0);
    if (total <= 0) return 'conic-gradient(#94a3b8 0deg 360deg)';

    let currentAngle = 0;
    const segments: string[] = [];

    metrics.gradeDistribution.forEach((item) => {
      const span = (item.count / total) * 360;
      const start = currentAngle;
      const end = currentAngle + span;
      segments.push(`${gradeColors[item.grade]} ${start}deg ${end}deg`);
      currentAngle = end;
    });

    return `conic-gradient(${segments.join(', ')})`;
  }, [metrics.gradeDistribution]);

  return (
    <div className="space-y-4 lg:space-y-8">
      <div className="grid grid-cols-2 md:grid-cols-2 xl:grid-cols-4 gap-3 lg:gap-8">
        <div className={cardClass(isDarkMode)}>
          <p className={statLabelClass(isDarkMode)}>Pass Rate</p>
          <h3 className={statValueClass(isDarkMode)}>{metrics.passRate.toFixed(1)}%</h3>
        </div>
        <div className={cardClass(isDarkMode)}>
          <p className={statLabelClass(isDarkMode)}>Average Score</p>
          <h3 className={statValueClass(isDarkMode)}>{metrics.averageScorePercent.toFixed(1)}%</h3>
        </div>
        <div className={cardClass(isDarkMode)}>
          <p className={statLabelClass(isDarkMode)}>Evaluations</p>
          <h3 className={statValueClass(isDarkMode)}>{metrics.totalEvaluated}</h3>
        </div>
        <div className={cardClass(isDarkMode)}>
          <p className={statLabelClass(isDarkMode)}>Completion Rate</p>
          <h3 className={statValueClass(isDarkMode)}>{metrics.completionRate.toFixed(1)}%</h3>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 lg:gap-6">
        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Grade Distribution</h4>
          <div className="h-64 lg:h-80 grid grid-cols-5 gap-3 items-end border-b border-l px-3 pb-3 pt-2 rounded-xl border-dashed border-slate-300/50 dark:border-slate-700/50">
            {metrics.gradeDistribution.map((item) => {
              const height = `${Math.max((item.count / maxGradeCount) * 100, item.count > 0 ? 8 : 2)}%`;
              return (
                <div
                  key={item.grade}
                  className="flex flex-col items-center justify-end h-full gap-2"
                >
                  <span className={valueLabelClass(isDarkMode)}>{item.count}</span>
                  <div
                    className="w-full max-w-10 rounded-t-lg transition-all"
                    style={{ height, backgroundColor: gradeColors[item.grade] }}
                  />
                  <span className={axisLabelClass(isDarkMode)}>{item.grade}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Component Performance</h4>
          <div className="h-64 lg:h-80 overflow-auto pr-1">
            <div className="space-y-3">
              {metrics.componentDistribution.map((item) => {
                const width = `${Math.max((item.averagePercent / maxComponentPercent) * 100, 2)}%`;
                return (
                  <div key={item.component} className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <p className={axisLabelClass(isDarkMode)}>{item.component}</p>
                      <p className={valueLabelClass(isDarkMode)}>
                        {item.averagePercent.toFixed(1)}%
                      </p>
                    </div>
                    <div
                      className={`w-full h-2.5 rounded-full ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`}
                    >
                      <div className="h-full rounded-full bg-cyan-500" style={{ width }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Course Averages</h4>
          <div className="h-64 lg:h-80 overflow-auto pr-1">
            <div className="space-y-3">
              {metrics.courseAverages.map((item) => {
                const width = `${Math.max((item.averagePercent / maxCoursePercent) * 100, 2)}%`;
                return (
                  <div key={item.courseCode} className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <p className={axisLabelClass(isDarkMode)} title={item.courseTitle}>
                        {item.courseCode}
                      </p>
                      <p className={valueLabelClass(isDarkMode)}>
                        {item.averagePercent.toFixed(1)}%
                      </p>
                    </div>
                    <div
                      className={`w-full h-2.5 rounded-full ${isDarkMode ? 'bg-slate-800' : 'bg-slate-200'}`}
                    >
                      <div className="h-full rounded-full bg-teal-500" style={{ width }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Performance Trend</h4>
          <div
            className={`h-64 lg:h-80 rounded-xl border ${gridLineClass(isDarkMode)} p-3 flex flex-col justify-between`}
          >
            <svg viewBox="0 0 100 100" className="w-full h-full">
              <line
                x1="8"
                y1="88"
                x2="96"
                y2="88"
                stroke={isDarkMode ? '#475569' : '#cbd5e1'}
                strokeWidth="0.7"
              />
              <line
                x1="8"
                y1="12"
                x2="8"
                y2="88"
                stroke={isDarkMode ? '#475569' : '#cbd5e1'}
                strokeWidth="0.7"
              />
              {trendPoints && (
                <polyline
                  fill="none"
                  stroke="#a855f7"
                  strokeWidth="2.5"
                  points={trendPoints}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {metrics.trendByMonth.map((item, index) => {
                const x =
                  metrics.trendByMonth.length > 1
                    ? 8 + (index / (metrics.trendByMonth.length - 1)) * 84
                    : 8;
                const y = 88 - Math.max(0, Math.min(item.averagePercent, 100)) * 0.8;
                return <circle key={item.month} cx={x} cy={y} r="1.8" fill="#a855f7" />;
              })}
            </svg>
            <div className="grid grid-cols-4 gap-1 mt-2">
              {metrics.trendByMonth.slice(0, 4).map((item) => (
                <div key={item.month} className="text-center">
                  <p className={axisLabelClass(isDarkMode)}>{item.month}</p>
                  <p className={valueLabelClass(isDarkMode)}>{item.averagePercent.toFixed(1)}%</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className={cardClass(isDarkMode)}>
        <h4 className={titleClass(isDarkMode)}>Grade Share</h4>
        <div className="h-64 lg:h-72 flex flex-col md:flex-row items-center justify-center gap-8">
          <div
            className="w-44 h-44 rounded-full relative"
            style={{ background: pieGradient }}
            aria-label="Grade share chart"
          >
            <div
              className={`absolute inset-[28%] rounded-full ${isDarkMode ? 'bg-slate-900' : 'bg-white'}`}
            />
          </div>
          <div className="space-y-2 w-full max-w-xs">
            {metrics.gradeDistribution.map((item) => {
              const total = metrics.gradeDistribution.reduce((sum, row) => sum + row.count, 0);
              const percent = total > 0 ? (item.count / total) * 100 : 0;
              return (
                <div key={item.grade} className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: gradeColors[item.grade] }}
                    />
                    <span className={axisLabelClass(isDarkMode)}>Grade {item.grade}</span>
                  </div>
                  <span className={valueLabelClass(isDarkMode)}>
                    {item.count} ({percent.toFixed(1)}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsTab;
