import sys

text = open("components/student/ExamInterface.tsx", encoding="utf-8").read()

old_str = """              <div className="flex gap-3 w-full mt-6">
                <button
                  onClick={() => setShowSubmitConfirm(false)}
                  className={`flex-1 py-4 rounded-xl font-black text-xs uppercase tracking-widest transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (isUploadingNotes) return;
                    setShowSubmitConfirm(false);
                    handleFinishExam();
                  }}
                  disabled={isUploadingNotes}
                  className={`flex-1 py-4 rounded-xl font-black text-xs uppercase tracking-widest transition-all flex items-center justify-center gap-2 ${isUploadingNotes ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-glass-teal text-slate-950 hover:brightness-110 shadow-lg shadow-glass-teal/20'}`}
                >"""

new_str = """              <div className="flex gap-4 w-full mt-8">
                <button
                  onClick={() => setShowSubmitConfirm(false)}
                  className={`flex-1 py-5 px-2 rounded-2xl font-black text-[11px] sm:text-xs uppercase tracking-[0.2em] transition-colors ${isDarkMode ? 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-900'}`}
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (isUploadingNotes) return;
                    setShowSubmitConfirm(false);
                    handleFinishExam();
                  }}
                  disabled={isUploadingNotes}
                  className={`flex-1 py-5 px-2 rounded-2xl font-black text-[11px] sm:text-xs uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 ${isUploadingNotes ? 'bg-slate-300 text-slate-500 cursor-not-allowed' : 'bg-glass-teal text-slate-950 hover:brightness-110 shadow-lg shadow-glass-teal/20'}`}
                >"""

if old_str in text:
    print("Found old string!")
    text = text.replace(old_str, new_str)
    
    # Update card properties
    text = text.replace('max-w-sm p-8 rounded-3xl', 'max-w-md p-8 sm:p-10 rounded-[2rem]')
    
    with open("components/student/ExamInterface.tsx", "w", encoding="utf-8") as f:
        f.write(text)
else:
    print("Did not find the exact old string!")
