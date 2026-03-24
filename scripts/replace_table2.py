import sys

with open("views/FacultyPortal.tsx", "r", encoding="utf-8") as f:
    text = f.read()

start_marker = '<div className="overflow-x-auto">'
table_marker = '<table className="w-full text-left">'

first_div = text.find(start_marker)
first_table = text.find(table_marker, first_div)

# Find the end of this div manually
# Start counting divs
div_count = 0
idx = first_div
end_idx = -1

while idx < len(text):
    if text[idx:idx+4] == '<div':
        div_count += 1
        idx += 4
    elif text[idx:idx+6] == '</div>':
        div_count -= 1
        idx += 6
        if div_count == 0:
            end_idx = idx
            break
    else:
        idx += 1

if end_idx != -1:
    table_content = text[first_div:end_idx]
    
    new_content = """{isMobile ? (
                        <div className="p-4 space-y-4">
                          {courseAssessments.map((a, idx) => {
                            const qCount = (questions[a.id] || []).length;
                            const isPast = a.deadline && new Date(a.deadline) < new Date();
                            return (
                              <div key={a.id} className={`p-4 rounded-xl border transition-all ${isDarkMode ? 'bg-slate-900 border-slate-700' : 'bg-white border-slate-200 shadow-sm'}`}>
                                <div className="flex justify-between items-start mb-3">
                                  <div>
                                    <p className={`font-black text-sm ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{a.title}</p>
                                    <p className="text-[9px] font-bold text-slate-500 uppercase tracking-widest mt-0.5">{a.type}</p>
                                  </div>
                                  <span className="inline-block px-2 py-1 rounded-lg text-xs font-black bg-primary/10 text-primary">
                                    {a.maxScore} pts
                                  </span>
                                </div>
                                <div className="flex justify-between items-center text-xs mb-4">
                                  <span className={`font-bold ${qCount > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-600') : 'text-slate-400'}`}>
                                    {qCount > 0 ? `${qCount} Questions` : 'No Questions'}
                                  </span>
                                  {a.deadline ? (
                                    <span className={`flex items-center gap-1 text-[10px] font-bold ${isPast ? 'text-red-500' : 'text-amber-500'}`}>
                                      <span className="material-symbols-outlined text-[12px]">{isPast ? 'event_busy' : 'schedule'}</span>
                                      {new Date(a.deadline).toLocaleDateString()}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold text-slate-400">—</span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                                  <button
                                    onClick={() => setGradingState({ aId: a.id, sId: enrolledStudents[0]?.id })}
                                    className={`flex-1 h-9 rounded-xl flex items-center justify-center gap-1.5 font-black text-[9px] uppercase tracking-widest transition-colors shadow-sm ${isDarkMode ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
                                  >
                                    <span className="material-symbols-outlined text-[14px]">rate_review</span>
                                    Evaluate
                                  </button>
                                  <button
                                    onClick={() => { setEditingAssessment(a); setShowWizard(true); }}
                                    className={`size-9 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                                    title="Edit"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">edit</span>
                                  </button>
                                  <button
                                    onClick={() => { if(window.confirm('Delete this assessment?')) onDeleteAssessment(a.id); }}
                                    className={`size-9 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' : 'bg-red-50 text-red-500 hover:bg-red-100'}`}
                                    title="Delete"
                                  >
                                    <span className="material-symbols-outlined text-[16px]">delete</span>
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                        ) : (\n""" + table_content + "\n)}"

    new_text = text[:first_div] + new_content + text[end_idx:]
    with open("views/FacultyPortal.tsx", "w", encoding="utf-8") as f:
        f.write(new_text)
    print("Replaced successfully!")
else:
    print("Could not find bounds.")

