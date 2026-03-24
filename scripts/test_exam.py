import sys

text = open("components/student/ExamInterface.tsx", encoding="utf-8").read()

search_text = """                {!isMobile && (
                  <p className={`text-[10px] max-w-[200px] leading-tight opacity-70 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    If you have handwritten answers, please upload them here before finalizing your submission.
                  </p>
                )}
                {isMobile && (
                  <p className={`text-[10px] text-center leading-tight opacity-70 w-full ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    * Upload handwritten answers here first.
                  </p>
                )}"""

replace_text = """                {!isMobile && (
                  <div className={`text-[10px] max-w-[200px] leading-tight opacity-70 space-y-1.5 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    <p>Upload handwritten answers here before finalizing your submission.</p>
                    <p className="font-bold text-amber-500">Formats: .pdf, .jpg, .png</p>
                    <p className="font-bold text-amber-500">Max size per file: 10MB.</p>
                  </div>
                )}
                {isMobile && (
                  <div className={`text-[10px] text-center w-full flex flex-col items-center gap-1.5 mt-2 ${isDarkMode ? 'text-slate-300' : 'text-slate-600'}`}>
                    <p className="opacity-70">* Upload handwritten answers here first.</p>
                    <span className="font-bold text-[9px] uppercase tracking-widest text-amber-500 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/20">Accepted: PDF, JPG, PNG &bull; Max: 10MB</span>
                  </div>
                )}"""

text = text.replace(search_text, replace_text)

with open("components/student/ExamInterface.tsx", "w", encoding="utf-8") as f:
    f.write(text)
print("ExamInterface updated!")
