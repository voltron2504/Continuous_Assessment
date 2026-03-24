import sys
import re

text = open("views/FacultyPortal.tsx", encoding="utf-8").read()

# Add useDeviceType import
import_hook = "import { toastError } from '../utils/toast';"
import_new = "import { toastError } from '../utils/toast';\nimport { useDeviceType } from '../hooks/useDeviceType';"
text = text.replace(import_hook, import_new)

# Add isMobile state
state_hook = "const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);"
state_new = "const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);\n  const deviceType = useDeviceType();\n  const isMobile = deviceType === 'mobile' || deviceType === 'tablet';"
text = text.replace(state_hook, state_new)

# Modify the assessment components table
table_start = '<div className={`rounded-[2rem] overflow-hidden border transition-all ${isDarkMode ? \'bg-slate-950/40 border-slate-800\' : \'bg-white border-slate-200 shadow-sm\'}`}>'
table_end = '</div>\n                      )}'

# Ensure we hit the right one:
# We know the inner structure of the assessments table
match = re.search(r'(<div className=\{`rounded-\[2rem\].*?\{courseAssessments\.length === 0 \? \([\s\S]*?)<div className="overflow-x-auto">\s*<table[\s\S]*?</table>\s*</div>(\s*\)\})', text)

if match:
    # replace table area with conditional rendering
    inner_table = match.group(0)
    
    # Let's extract the inside of the table area to replace it or just build a new one
    new_ui = """
                      {courseAssessments.length === 0 ? (
                        <div className="py-32 flex flex-col items-center">
                          <span className="material-symbols-outlined text-6xl text-slate-300 mb-6">analytics</span>
                          <p className="text-slate-400 font-black uppercase text-[10px] tracking-[0.3em]">Ready for Assessment Setup</p>
                        </div>
                      ) : isMobile ? (
                        <div className="p-4 space-y-4">
                          {courseAssessments.map((a, idx) => {
                            const qCount = (questions[a.id] || []).length;
                            const isPast = a.deadline && new Date(a.deadline) < new Date();
                            return (
                              <div key={a.id} className={`p-5 rounded-2xl border ${isDarkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'} flex flex-col gap-4`}>
                                <div className="flex justify-between items-start">
                                  <div className="flex flex-col gap-1">
                                    <h4 className={`font-black text-lg ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{a.title}</h4>
                                    <span className={`text-[10px] font-bold uppercase tracking-widest ${isDarkMode ? 'text-slate-500' : 'text-slate-500'}`}>{a.type}</span>
                                  </div>
                                  <span className="inline-block px-3 py-1 rounded-lg text-xs font-black bg-primary/10 text-primary self-start">{a.maxScore} Marks</span>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-3 mt-2 mb-2 p-3 rounded-xl bg-black/5 dark:bg-black/20">
                                  <div className="flex flex-col gap-1">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Questions</span>
                                    <span className={`text-sm font-black ${qCount > 0 ? (isDarkMode ? 'text-emerald-400' : 'text-emerald-600') : 'text-slate-400'}`}>{qCount > 0 ? qCount : '—'}</span>
                                  </div>
                                  <div className="flex flex-col gap-1">
                                    <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Deadline</span>
                                    {a.deadline ? (
                                        <span className={`text-xs font-bold leading-tight ${isPast ? 'text-red-500' : 'text-amber-500'}`}>
                                          {new Date(a.deadline).toLocaleDateString()}<br/>{new Date(a.deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                      ) : (
                                        <span className="text-xs font-bold text-slate-400">—</span>
                                      )}
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 mt-2">
                                  <button
                                    onClick={() => setGradingState({ aId: a.id, sId: enrolledStudents[0]?.id })}
                                    className={`flex-1 min-w-0 h-10 rounded-xl flex items-center justify-center gap-1.5 font-black text-[10px] uppercase tracking-widest transition-colors shadow-sm ${isDarkMode ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400' : 'bg-emerald-500 text-white hover:bg-emerald-600'}`}
                                  >
                                    <span className="material-symbols-outlined text-[16px]">rate_review</span>
                                    Evaluate
                                  </button>
                                  <div className="flex gap-2 shrink-0">
                                    <button
                                      onClick={() => handleEdit(a)}
                                      className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-400 hover:text-white' : 'bg-white border border-slate-200 text-slate-500 hover:text-slate-900 shadow-sm'}`}
                                    >
                                      <span className="material-symbols-outlined text-[18px]">edit</span>
                                    </button>
                                    <button
                                      onClick={() => {
                                        if (window.confirm("Delete this assessment? All associated submissions and marks will also be removed.")) {
                                          onDeleteAssessment(a.id);
                                        }
                                      }}
                                      className={`size-10 rounded-xl flex items-center justify-center transition-colors ${isDarkMode ? 'bg-red-500/10 text-red-500 hover:bg-red-500/20' : 'bg-red-50 text-red-500 border border-red-100 hover:bg-red-100 shadow-sm'}`}
                                    >
                                      <span className="material-symbols-outlined text-[18px]">delete</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left">"""
    
    # We replace from `{courseAssessments.length === 0 ? (` to `<table className="w-full text-left">` inside the match
    
    sub_match = re.search(r'\{courseAssessments\.length === 0 \? \([\s\S]*?<table className="w-full text-left">', inner_table)
    if sub_match:
        updated_table = inner_table.replace(sub_match.group(0), new_ui)
        text = text.replace(inner_table, updated_table)
        print("Successfully updated the UI for Mobile Assessments view.")
    else:
        print("Failed to replace inner table UI.")
else:
    print("Could not find the table match.")

with open("views/FacultyPortal.tsx", "w", encoding="utf-8") as f:
    f.write(text)

