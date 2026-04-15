import React, { useMemo, useState } from 'react';
import { useAppContext } from '../../../shared/context/AppContext';
import { getConfiguredAcademicSession } from '../../../shared/utils/academicSession';
import { getAssessmentTypeDisplayName } from '../../../shared/utils/assessmentType';

interface FacultyProgressTabProps {
  isDarkMode: boolean;
  viewCourses: any[];
  viewSession?: string;
}

const FacultyProgressTab: React.FC<FacultyProgressTabProps> = ({
  isDarkMode,
  viewCourses,
  viewSession,
}) => {
  const { faculty, assessments, marksMap, students, programs, settings } = useAppContext();

  const isCurrentSession =
    !viewSession ||
    viewSession === 'All' ||
    viewSession === getConfiguredAcademicSession(settings?.academicSession);

  const [searchQuery, setSearchQuery] = useState('');
  const [expandedFaculty, setExpandedFaculty] = useState<Set<string>>(new Set());

  /** Toggle faculty accordion */
  const toggleFaculty = (fId: string) => {
    setExpandedFaculty((prev) => {
      const next = new Set(prev);
      if (next.has(fId)) next.delete(fId);
      else next.add(fId);
      return next;
    });
  };

  /** Expand all by default if search is active */
  const effectiveExpanded = searchQuery.trim()
    ? new Set(faculty.map((f) => f.id))
    : expandedFaculty;

  /**
   * For each course derive:
   *  - enrolled student count (same program + semester)
   *  - its assessments with per-component status
   */
  const courseProgressData = useMemo(() => {
    return viewCourses.map((course) => {
      const enrolledStudents = isCurrentSession
        ? students.filter((s) => s.programId === course.programId && s.semester === course.semester)
        : [];
      const courseAssessments = assessments.filter((a) => {
        if (a.courseId !== course.id) return false;
        if (viewSession && viewSession !== 'All') {
          const effectiveSession =
            a.session || getConfiguredAcademicSession(settings?.academicSession);
          if (effectiveSession !== viewSession) return false;
        }
        return true;
      });

      const componentStatuses = courseAssessments.map((a) => {
        const isPublished = !!a.published;
        const isFullyGraded =
          enrolledStudents.length > 0 &&
          enrolledStudents.every((s) => marksMap[`${a.id}_${s.id}`]?.isFinalized);

        let status: 'graded' | 'published' | 'draft';
        if (isFullyGraded) status = 'graded';
        else if (isPublished) status = 'published';
        else status = 'draft';

        return { assessment: a, status };
      });

      const program = programs.find((p) => p.id === course.programId);

      return {
        course,
        program,
        enrolledCount: enrolledStudents.length,
        componentStatuses,
      };
    });
  }, [
    viewCourses,
    assessments,
    marksMap,
    students,
    programs,
    viewSession,
    isCurrentSession,
    settings,
  ]);

  /**
   * Group course progress data by faculty
   */
  const facultyGroups = useMemo(() => {
    const filteredFaculty = faculty.filter((f) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return f.name.toLowerCase().includes(q) || f.dept.toLowerCase().includes(q);
    });

    return filteredFaculty
      .map((f) => {
        const courses = courseProgressData.filter((cpd) => cpd.course.facultyId === f.id);

        // Summary aggregates
        let totalComponents = 0;
        let publishedComponents = 0;
        let gradedComponents = 0;

        courses.forEach((cpd) => {
          cpd.componentStatuses.forEach((cs) => {
            totalComponents++;
            if (cs.status === 'published') publishedComponents++;
            if (cs.status === 'graded') gradedComponents++;
          });
        });

        const overallProgress =
          totalComponents > 0 ? Math.round((gradedComponents / totalComponents) * 100) : 0;

        return {
          faculty: f,
          courses,
          totalComponents,
          publishedComponents,
          gradedComponents,
          overallProgress,
        };
      })
      .sort((a, b) => b.overallProgress - a.overallProgress);
  }, [faculty, courseProgressData, searchQuery]);

  /**
   * Summary stats across all faculty (scoped to viewCourses)
   */
  const summaryStats = useMemo(() => {
    let totalC = 0,
      pub = 0,
      graded = 0;
    courseProgressData.forEach((cpd) =>
      cpd.componentStatuses.forEach((cs) => {
        totalC++;
        if (cs.status === 'published') pub++;
        if (cs.status === 'graded') graded++;
      }),
    );
    const draft = totalC - pub - graded;
    return { totalC, pub, graded, draft };
  }, [courseProgressData]);

  const statLabel = `text-[9px] lg:text-[10px] font-black uppercase tracking-[0.1em] lg:tracking-[0.15em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`;
  const statValue = `text-xl lg:text-2xl font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`;

  const pillClass = (status: 'draft' | 'published' | 'graded') => {
    if (status === 'graded') return 'bg-emerald-500 text-white';
    if (status === 'published') return 'bg-glass-violet text-white';
    return isDarkMode ? 'bg-slate-700 text-slate-300' : 'bg-slate-200 text-slate-700';
  };

  const statusIcon = (status: 'draft' | 'published' | 'graded') => {
    if (status === 'graded') return 'check_circle';
    if (status === 'published') return 'published_with_changes';
    return 'edit_note';
  };

  const statusLabel = (status: 'draft' | 'published' | 'graded') => {
    if (status === 'graded') return 'Evaluated';
    if (status === 'published') return 'Published';
    return 'Added';
  };

  return (
    <div className="space-y-4 lg:space-y-8">
      {/* ─── Summary Stats ─────────────────────────────────────────── */}
      <div
        className={`rounded-xl lg:rounded-2xl border flex overflow-x-auto overflow-y-hidden snap-x ${isDarkMode ? 'bg-slate-900/50 border-white/10 divide-white/5' : 'bg-white border-slate-200 shadow-sm divide-slate-100'} divide-x min-w-full`}
      >
        {[
          {
            label: 'Total Components',
            value: summaryStats.totalC,
            icon: 'layers',
            color: 'text-slate-400',
            bg: isDarkMode ? 'bg-slate-700/50' : 'bg-slate-100',
          },
          {
            label: 'Added (Draft)',
            value: summaryStats.draft,
            icon: 'edit_note',
            color: isDarkMode ? 'text-slate-300' : 'text-slate-600',
            bg: isDarkMode ? 'bg-slate-700/50' : 'bg-slate-200',
          },
          {
            label: 'Published',
            value: summaryStats.pub,
            icon: 'published_with_changes',
            color: 'text-glass-violet',
            bg: 'bg-glass-violet/10',
          },
          {
            label: 'Evaluated',
            value: summaryStats.graded,
            icon: 'check_circle',
            color: 'text-emerald-500',
            bg: 'bg-emerald-500/10',
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="flex-1 flex items-center gap-3 lg:gap-4 p-4 lg:p-5 min-w-max snap-start"
          >
            <div
              className={`size-10 lg:size-12 rounded-xl flex items-center justify-center flex-shrink-0 ${stat.bg} ${stat.color}`}
            >
              <span className="material-symbols-outlined text-xl lg:text-2xl">{stat.icon}</span>
            </div>
            <div className="min-w-0">
              <p className={statLabel}>{stat.label}</p>
              <h3 className={statValue}>{stat.value}</h3>
            </div>
          </div>
        ))}
      </div>

      {/* ─── Legend ──────────────────────────────────────────────────── */}
      <div
        className={`px-4 lg:px-6 py-3 rounded-xl border flex flex-wrap items-center gap-3 lg:gap-6 ${isDarkMode ? 'bg-slate-900/30 border-white/5' : 'bg-slate-50 border-slate-200'}`}
      >
        <span
          className={`text-[9px] font-black uppercase tracking-widest ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
        >
          Legend
        </span>
        {(
          [
            { status: 'draft', label: 'Added / Draft' },
            { status: 'published', label: 'Published for students' },
            { status: 'graded', label: 'Fully evaluated' },
          ] as { status: 'draft' | 'published' | 'graded'; label: string }[]
        ).map(({ status, label }) => (
          <div key={status} className="flex items-center gap-1.5">
            <span
              className={`size-3 rounded-full ${status === 'graded' ? 'bg-emerald-500' : status === 'published' ? 'bg-glass-violet' : isDarkMode ? 'bg-slate-600' : 'bg-slate-300'}`}
            />
            <span
              className={`text-[9px] font-semibold ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              {label}
            </span>
          </div>
        ))}
      </div>

      {/* ─── Search ──────────────────────────────────────────────────── */}
      <div
        className={`flex items-center gap-3 px-4 py-3 rounded-xl border ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
      >
        <span
          className={`material-symbols-outlined text-xl ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
        >
          search
        </span>
        <input
          type="text"
          placeholder="Search faculty by name or department…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className={`flex-1 bg-transparent text-sm font-medium outline-none placeholder:text-slate-400 ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            className={`text-xs font-bold px-2 py-1 rounded-lg ${isDarkMode ? 'text-slate-400 hover:bg-white/10' : 'text-slate-500 hover:bg-slate-100'}`}
          >
            Clear
          </button>
        )}
      </div>

      {/* ─── Faculty Groups ───────────────────────────────────────────── */}
      <div className="space-y-3 lg:space-y-4">
        {facultyGroups.length === 0 && (
          <div
            className={`py-24 flex flex-col items-center rounded-2xl border-4 border-dashed ${isDarkMode ? 'border-slate-800 text-slate-500' : 'border-slate-200 text-slate-400'}`}
          >
            <span className="material-symbols-outlined text-5xl mb-4">person_search</span>
            <p className="text-sm font-black uppercase tracking-widest">No faculty found</p>
          </div>
        )}

        {facultyGroups.map(
          ({
            faculty: f,
            courses,
            totalComponents,
            publishedComponents,
            gradedComponents,
            overallProgress,
          }) => {
            const isExpanded = effectiveExpanded.has(f.id);
            const allDone = totalComponents > 0 && gradedComponents === totalComponents;
            const hasCourses = courses.length > 0;

            return (
              <div key={f.id} className="flex flex-col">
                <div
                  className={`rounded-2xl lg:rounded-glass-xl border overflow-hidden transition-all duration-300 ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'} ${allDone ? 'ring-1 ring-emerald-500/30' : ''}`}
                >
                  {/* Faculty Header Row */}
                  <button
                    onClick={() => toggleFaculty(f.id)}
                    className={`w-full flex items-center gap-4 p-4 lg:p-6 text-left transition-colors ${isDarkMode ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}
                  >
                    {/* Avatar */}
                    <div
                      className="size-10 lg:size-12 rounded-full border-2 border-primary/20 bg-cover bg-center flex-shrink-0"
                      style={{
                        backgroundImage: `url('https://api.dicebear.com/7.x/initials/svg?seed=${f.name}')`,
                      }}
                    />

                    {/* Name + dept */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p
                          className={`text-sm lg:text-base font-black truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                        >
                          {f.name}
                        </p>
                        {allDone && totalComponents > 0 && (
                          <span className="material-symbols-outlined text-emerald-500 text-base flex-shrink-0">
                            verified
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-[9px] lg:text-[10px] font-semibold uppercase tracking-widest truncate mt-0.5 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                      >
                        {f.dept} • {courses.length} subject{courses.length !== 1 ? 's' : ''}
                      </p>
                    </div>

                    {/* Overall Progress */}
                    <div className="hidden sm:flex flex-col items-end gap-1 flex-shrink-0">
                      <span
                        className={`text-sm lg:text-base font-black ${allDone ? 'text-emerald-500' : isDarkMode ? 'text-white' : 'text-slate-900'}`}
                      >
                        {overallProgress}%
                      </span>
                      <div className="w-20 h-1.5 rounded-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${allDone ? 'bg-emerald-500' : 'bg-glass-violet'}`}
                          style={{ width: `${overallProgress}%` }}
                        />
                      </div>
                      <span
                        className={`text-[8px] font-black uppercase tracking-wider ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                      >
                        {gradedComponents}/{totalComponents} Graded
                      </span>
                    </div>

                    {/* Expand chevron */}
                    <span
                      className={`material-symbols-outlined text-xl flex-shrink-0 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''} ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                    >
                      expand_more
                    </span>
                  </button>

                  {/* Expanded: per-subject breakdown */}
                  {isExpanded && (
                    <div
                      className={`border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
                    >
                      {!hasCourses ? (
                        <div
                          className={`py-10 flex flex-col items-center text-center ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                        >
                          <span className="material-symbols-outlined text-3xl mb-2">
                            assignment_late
                          </span>
                          <p className="text-[10px] font-black uppercase tracking-widest">
                            No subjects assigned for this period
                          </p>
                        </div>
                      ) : (
                        <div
                          className={`divide-y ${isDarkMode ? 'divide-white/5' : 'divide-slate-100'}`}
                        >
                          {courses.map(({ course, program, enrolledCount, componentStatuses }) => {
                            const subjectGraded = componentStatuses.filter(
                              (cs) => cs.status === 'graded',
                            ).length;
                            const subjectPublished = componentStatuses.filter(
                              (cs) => cs.status === 'published',
                            ).length;
                            const subjectDraft = componentStatuses.filter(
                              (cs) => cs.status === 'draft',
                            ).length;
                            const subjectAllGraded =
                              componentStatuses.length > 0 &&
                              subjectGraded === componentStatuses.length;

                            return (
                              <div
                                key={course.id}
                                className={`px-4 lg:px-6 py-4 lg:py-5 ${isDarkMode ? 'hover:bg-white/3' : 'hover:bg-slate-50/60'} transition-colors`}
                              >
                                {/* Subject Header */}
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                                  <div className="flex-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                      {/* Semester badge */}
                                      <span className="text-[8px] font-bold uppercase tracking-wider text-primary px-2 py-0.5 rounded-md bg-primary/5 border border-primary/10">
                                        Sem {course.semester}
                                      </span>
                                      {/* Course code badge */}
                                      <span
                                        className={`text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
                                      >
                                        {course.code}
                                      </span>
                                      {/* Specialization badge */}
                                      {course.specialization && (
                                        <span
                                          className={`text-[8px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-slate-100 text-slate-500'}`}
                                        >
                                          {course.specialization}
                                        </span>
                                      )}
                                      {/* Program */}
                                      {program && (
                                        <span
                                          className={`text-[8px] font-semibold px-2 py-0.5 rounded-md ${isDarkMode ? 'bg-slate-800/60 text-slate-500' : 'bg-slate-50 text-slate-400'}`}
                                        >
                                          {program.name}
                                        </span>
                                      )}
                                    </div>
                                    <p
                                      className={`text-sm font-black leading-tight ${isDarkMode ? 'text-white' : 'text-slate-900'} flex items-center gap-1.5`}
                                    >
                                      {course.title}
                                      {subjectAllGraded && componentStatuses.length > 0 && (
                                        <span className="material-symbols-outlined text-emerald-500 text-sm">
                                          check_circle
                                        </span>
                                      )}
                                    </p>
                                    <p
                                      className={`text-[9px] font-semibold mt-0.5 ${isDarkMode ? 'text-slate-600' : 'text-slate-400'}`}
                                    >
                                      {enrolledCount} student{enrolledCount !== 1 ? 's' : ''}{' '}
                                      enrolled
                                    </p>
                                  </div>

                                  {/* Mini stat row */}
                                  <div className="flex items-center gap-2 flex-shrink-0">
                                    {componentStatuses.length > 0 && (
                                      <div className="flex items-center gap-1.5">
                                        {subjectDraft > 0 && (
                                          <span
                                            className={`text-[8px] font-bold px-2 py-0.5 rounded-full ${isDarkMode ? 'bg-slate-700 text-slate-300' : 'bg-slate-200 text-slate-600'}`}
                                          >
                                            {subjectDraft} Draft
                                          </span>
                                        )}
                                        {subjectPublished > 0 && (
                                          <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-glass-violet/20 text-glass-violet">
                                            {subjectPublished} Published
                                          </span>
                                        )}
                                        {subjectGraded > 0 && (
                                          <span className="text-[8px] font-bold px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                                            {subjectGraded} Graded
                                          </span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Component Pills */}
                                {componentStatuses.length === 0 ? (
                                  <div
                                    className={`flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-wider ${isDarkMode ? 'text-slate-700' : 'text-slate-300'}`}
                                  >
                                    <span className="material-symbols-outlined text-sm">info</span>
                                    No components added yet
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {componentStatuses.map(({ assessment: a, status }) => (
                                      <div
                                        key={a.id}
                                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[9px] font-bold uppercase tracking-wider transition-all ${pillClass(status)}`}
                                        title={`${getAssessmentTypeDisplayName(a.title || a.type)} — ${statusLabel(status)}`}
                                      >
                                        <span className="material-symbols-outlined text-[11px] leading-none">
                                          {statusIcon(status)}
                                        </span>
                                        <span>
                                          {getAssessmentTypeDisplayName(a.type || a.title)}
                                        </span>
                                        {a.maxScore && (
                                          <span className="opacity-70">/ {a.maxScore}</span>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Thin Progress Bar — outside overflow-hidden card, always visible when collapsed */}
                {!isExpanded && (
                  <div
                    style={{ height: '3px' }}
                    className={`w-full flex rounded-b-2xl overflow-hidden ${
                      isDarkMode ? 'bg-slate-700' : 'bg-slate-200'
                    }`}
                  >
                    {totalComponents > 0 ? (
                      <>
                        {gradedComponents > 0 && (
                          <div
                            style={{
                              width: `${(gradedComponents / totalComponents) * 100}%`,
                              background: '#22c55e',
                            }}
                          />
                        )}
                        {publishedComponents > 0 && (
                          <div
                            style={{
                              width: `${(publishedComponents / totalComponents) * 100}%`,
                              background: '#8b5cf6',
                            }}
                          />
                        )}
                        {totalComponents - publishedComponents - gradedComponents > 0 && (
                          <div
                            style={{
                              width: `${((totalComponents - publishedComponents - gradedComponents) / totalComponents) * 100}%`,
                              background: isDarkMode ? '#475569' : '#94a3b8',
                            }}
                          />
                        )}
                      </>
                    ) : (
                      <div
                        style={{ width: '100%', background: isDarkMode ? '#334155' : '#e2e8f0' }}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          },
        )}
      </div>
    </div>
  );
};

export default FacultyProgressTab;
