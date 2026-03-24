import sys

text = open("components/student/StudentHeader.tsx", encoding="utf-8").read()

def replace_between(text, start_str, end_str, new_str):
    start = text.find(start_str)
    if start == -1: return text
    end = text.find(end_str, start)
    if end == -1: return text
    return text[:start] + new_str + text[end + len(end_str):]

start_header = "      <div className=\"flex items-center gap-3\">\n"
end_header = "      </div>\n\n      <div className=\"flex items-center gap-6\">"

new_header = """      <div className="flex items-center gap-3">
        <div className="size-10 bg-primary rounded-xl flex items-center justify-center shadow-lg text-slate-950 font-bold text-sm">CA</div>
        <div className="flex flex-col">
          <h2 className="text-lg md:text-xl font-black tracking-tighter">Hello, {user?.name?.split(' ')[0] || 'Student'}</h2>
          <p className={`text-[10px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>{user?.prfId} &bull; SEM {user?.semester}</p>
        </div>
      </div>

      <div className="flex items-center gap-6">"""

text = replace_between(text, start_header, end_header, new_header)

with open("components/student/StudentHeader.tsx", "w", encoding="utf-8") as f:
    f.write(text)

print("StudentHeader updated!")
