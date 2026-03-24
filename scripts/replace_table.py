import sys
import re

with open("views/FacultyPortal.tsx", "r", encoding="utf-8") as f:
    text = f.read()

# I will find the precise text block by looking between:
# '{courseAssessments.length === 0 ? ('
# and 
# '</div>\n                    </div>\n                  )}' OR whatever closes it.

pattern = r'(<div className="overflow-x-auto">\s*<table className="w-full text-left">[\s\S]*?</table>\s*</div>)'

def replacer(match):
    table_content = match.group(0)
    
    # We want to replace it with:
    new_content = """{isMobile ? (
                        <div className="p-5 flex flex-col gap-4">
                          {courseAssessments.map((a, idx) => {
                            const qCount = (questions[a.id] || []).length;
                            const isPast = a.deadline && new Date(a.deadline) < new Date();
                            return (
                              <div key={a.id} className={`p-4 rounded-xl border ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'}`}>
                                <div className="flex justify-between items-start mb-3">
                                  <div>
                                    <p className={`font-black text-sm ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{a.title}</p>
                                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">{a.type}</p>
                                  </div>
                                  <span className="inline-block px-3 py-1 rounded-lg text-xs font-black bg-primary/10 text-primary self-start text-center">
                                    {a.maxScore}<br />
                                    <span className="text-[9px] uppercase tracking-widest">Marks</span>
                                  </span>
                                </div>
                                <div className="flex justify-between items-center text-xs mb-4">
                                  <span className={`font-bold text-[10px] uppercase tracking-widest ${qCount > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-600') : 'text-slate-400'}`}>
                                    {qCount > 0 ? `${qCount} Questions` : 'No Questions'}
                                  </span>
                                  {a.deadline ? (
                                    <span className={`flex items-center gap-1 text-[10px] font-bold ${isPast ? 'text-red-500' : 'text-amber-500'}`}>
                                      <span className="material-symbols-outlined text-[14px]">{isPast ? 'event_busy' : 'schedule'}</span>
                                      {new Date(a.deadline).toLocaleDateString()}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold text-slate-400">—</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                                  <button
                                    onClick={() => setGradingState({ aId: a.id, sId: enrolledStudents[0]?.id })}
                                    className={`flex-1 h-10 rounded-xl flex items-center justify-center gap-1.5 font-black text-[10px] uppercase tracking-widest transition-colors shadow-sm ${isDarkMode ? 'bg-emerald-500 text-slate-950' : 'bg-emerald-500 text-white'}`}
                                  >
                                    <span className="material-symbols-outlined text-[16px]">rate_review</span>
                                    Evaluate
                                  </button>
                                  <button
                                    onClick={() => handleEdit(a)}
                                    className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-500'}`}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">edit</span>
                                  </button>
                                  <button
                                    onClick={() => onDeleteAssessment(a.id)}
                                    className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/20 text-red-500' : 'bg-red-100 text-red-600'}`}
                                  >
                                    <span className="material-symbols-outlined text-[18px]">delete</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        ) : (
""" + table_content + "\n)}"
    return new_content

# We only want to replace the FIRST occurrence which corresponds to Assessment Components
# The second table is for enrolled students
# The third is evaluation table.

new_text, count = re.subn(pattern, replacer, text, count=1)

with open("views/FacultyPortal.tsx", "w", encoding="utf-8") as f:
    f.write(new_text)

print(f"Replaced {count} instances.")
