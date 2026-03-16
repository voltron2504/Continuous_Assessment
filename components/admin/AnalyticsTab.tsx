import React, { useMemo } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { Assessment, Course, Mark, Student, Submission } from '../../types';
import { calculateAnalyticsMetrics } from '../../utils/analyticsCalculator';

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
          <div className="h-64 lg:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.gradeDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                <XAxis
                  dataKey="grade"
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <Tooltip
                  cursor={{ fill: isDarkMode ? '#334155' : '#f1f5f9' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontWeight: 'bold',
                  }}
                />
                <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                  {metrics.gradeDistribution.map((item) => (
                    <Cell key={item.grade} fill={gradeColors[item.grade]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Component Performance</h4>
          <div className="h-64 lg:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.componentDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                <XAxis
                  dataKey="component"
                  interval={0}
                  angle={-15}
                  height={60}
                  textAnchor="end"
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 700 }}
                />
                <YAxis
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <Tooltip
                  formatter={(value: number) => `${value.toFixed(1)}%`}
                  cursor={{ fill: isDarkMode ? '#334155' : '#f1f5f9' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontWeight: 'bold',
                  }}
                />
                <Bar dataKey="averagePercent" fill="#0ea5e9" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Course Averages</h4>
          <div className="h-64 lg:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={metrics.courseAverages}
                layout="vertical"
                margin={{ left: 8, right: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                <XAxis
                  type="number"
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <YAxis
                  type="category"
                  dataKey="courseCode"
                  width={90}
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 10, fontWeight: 700 }}
                />
                <Tooltip
                  formatter={(value: number, _name: any, props: any) =>
                    `${props.payload.courseTitle}: ${value.toFixed(1)}%`
                  }
                  cursor={{ fill: isDarkMode ? '#334155' : '#f1f5f9' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontWeight: 'bold',
                  }}
                />
                <Bar dataKey="averagePercent" fill="#14b8a6" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={cardClass(isDarkMode)}>
          <h4 className={titleClass(isDarkMode)}>Performance Trend</h4>
          <div className="h-64 lg:h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={metrics.trendByMonth}>
                <CartesianGrid strokeDasharray="3 3" stroke={isDarkMode ? '#334155' : '#e2e8f0'} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <YAxis
                  tick={{ fill: isDarkMode ? '#94a3b8' : '#64748b', fontSize: 12, fontWeight: 700 }}
                />
                <Tooltip
                  formatter={(value: number) => `${value.toFixed(1)}%`}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                    fontWeight: 'bold',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="averagePercent"
                  stroke="#a855f7"
                  strokeWidth={3}
                  dot={{
                    r: 4,
                    fill: '#a855f7',
                    strokeWidth: 2,
                    stroke: isDarkMode ? '#0f172a' : '#fff',
                  }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className={cardClass(isDarkMode)}>
        <h4 className={titleClass(isDarkMode)}>Grade Share</h4>
        <div className="h-64 lg:h-72">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={metrics.gradeDistribution}
                dataKey="count"
                nameKey="grade"
                outerRadius={100}
                innerRadius={60}
                paddingAngle={4}
              >
                {metrics.gradeDistribution.map((item) => (
                  <Cell key={item.grade} fill={gradeColors[item.grade]} stroke="none" />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{
                  borderRadius: '12px',
                  border: 'none',
                  boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  fontWeight: 'bold',
                }}
              />
              <Legend wrapperStyle={{ fontWeight: 700, fontSize: '12px', opacity: 0.8 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsTab;
