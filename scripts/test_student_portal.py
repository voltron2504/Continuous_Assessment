import sys
import re

text = open("views/StudentPortal.tsx", encoding="utf-8").read()

# I need to add state for activeSubjectFilter
state_start = "const [activeTab, setActiveTab] = useState<'tracks' | 'settings'>('tracks');"
state_new = "const [activeTab, setActiveTab] = useState<'tracks' | 'settings'>('tracks');\n  const [activeSubjectFilter, setActiveSubjectFilter] = useState<string>('All');"

text = text.replace(state_start, state_new, 1)

# Modify pending/completed filters
pending_new = """const allStudentCourses = courses.filter((c: any) => c.programId === user.programId && c.semester === user.semester);

  const pendingAssessmentsUnfiltered = assessments.filter((a: any) => {
    const course = allStudentCourses.find((c: any) => c.id === a.courseId);
    if (!course || isDirectMarkingComponent(a.type)) return false;
    const sub = submissions[`${a.id}_${user.id}`];
    const mark = marks[`${a.id}_${user.id}`];
    const activeAttempt = activeAttemptsMap[`${a.id}_${user.id}`];
    const isAttemptLocked = sub && sub.attempts >= 1;
    return !mark && !isAttemptLocked && !activeAttempt;
  });

  const completedAssessmentsUnfiltered = assessments.filter((a: any) => {
    const course = allStudentCourses.find((c: any) => c.id === a.courseId);
    if (!course || isDirectMarkingComponent(a.type)) return false;
    const sub = submissions[`${a.id}_${user.id}`];
    const mark = marks[`${a.id}_${user.id}`];
    return !!(mark || (sub && sub.attempts >= 1));
  });

  const pendingAssessments = pendingAssessmentsUnfiltered.filter((a: any) => activeSubjectFilter === 'All' || a.courseId === activeSubjectFilter);
  const completedAssessments = completedAssessmentsUnfiltered.filter((a: any) => activeSubjectFilter === 'All' || a.courseId === activeSubjectFilter);
"""

text = re.sub(r'const pendingAssessments = assessments\.filter\(\(a: any\) => \{[\s\S]*?return !!\(mark \|\| \(sub && sub\.attempts >= 1\)\);\n  \}\);', pending_new, text, 1)


# Replace the old 'user' avatar block
ui_start = '<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-8">'

text = re.sub(r'<div className="flex items-center gap-6">\n\s*\{user\.avatar \? \([\s\S]*?</div>\n\s*</div>', 
'''<div className="w-full relative">
            <div className="flex gap-3 overflow-x-auto pb-2 custom-scrollbar items-center">
              <button
                onClick={() => setActiveSubjectFilter('All')}
                className={`shrink-0 px-6 py-3 rounded-full font-black text-xs uppercase tracking-widest transition-all ${activeSubjectFilter === 'All' ? 'bg-primary text-slate-900 shadow-md' : (isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-slate-700' : 'bg-white text-slate-500 hover:bg-slate-200 border border-slate-200')}`}
              >
                All Subjects
              </button>
              {allStudentCourses.map((course: any) => {
                const hasPending = pendingAssessmentsUnfiltered.some((a: any) => a.courseId === course.id);
                return (
                  <button
                    key={course.id}
                    onClick={() => setActiveSubjectFilter(course.id)}
                    className={`relative shrink-0 px-6 py-3 rounded-full font-bold text-xs transition-all flex items-center gap-2 ${activeSubjectFilter === course.id ? 'bg-primary text-slate-900 shadow-md' : (isDarkMode ? 'bg-slate-800 text-slate-400 hover:bg-slate-700' : 'bg-white text-slate-500 hover:bg-slate-200 border border-slate-200')}`}
                  >
                    {hasPending && (
                      <span className="absolute top-0 right-0 -mt-1 -mr-1 flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
                      </span>
                    )}
                    {course.title}
                  </button>
                );
              })}
            </div>
          </div>''', text, 1)

# Just check the substitution happened
if "setActiveSubjectFilter" in text:
    with open("views/StudentPortal.tsx", "w", encoding="utf-8") as f:
        f.write(text)
    print("StudentPortal updated successfully!")
else:
    print("Failed to replace!")

