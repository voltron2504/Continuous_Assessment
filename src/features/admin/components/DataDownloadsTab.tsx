import React, { useState } from 'react';
import JSZip from 'jszip';
import html2pdf from 'html2pdf.js';
import { Course, Submission } from '../../../shared/types/types';
import { useAppContext } from '../../../shared/context/AppContext';
import { generateStudentEvaluationReport } from '../../../shared/utils/excelGenerator';
import { syncMarksheet } from '../../../shared/utils/syncUtils';
import { escapeHtml, sanitizeUrl } from '../../../shared/utils/sanitize';
import { toastError, toastInfo, toastSuccess } from '../../../shared/utils/toast';
import { downloadFileAsBlob } from '../../../shared/services/googleDriveService';

interface DataDownloadsTabProps {
  isDarkMode: boolean;
  viewCourses: Course[];
  viewSession?: string;
}

const DataDownloadsTab: React.FC<DataDownloadsTabProps> = ({
  isDarkMode,
  viewCourses,
  viewSession,
}) => {
  const {
    faculty,
    students,
    assessments,
    assessmentTemplates,
    courses,
    questionsMap: questions,
    submissionsMap: submissions,
    marksMap: marks,
    settings,
    programs,
    unlockExamAttempt: onUnlockExamAttempt,
    updateCourse: onUpdateCourse,
  } = useAppContext();

  // Filter assessments by session (legacy assessments without session pass through)
  const viewAssessments =
    viewSession && viewSession !== 'All'
      ? assessments.filter((a) => !a.session || a.session === viewSession)
      : assessments;

  const [dataCenterTab, setDataCenterTab] = useState<'QP' | 'SUB' | 'MARKS'>('QP');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkSelection, setBulkSelection] = useState({
    facultyId: '',
    courseId: '',
    compId: '',
    type: 'QP' as 'QP' | 'SUB',
  });

  return (
    <>
      <div className="space-y-6 lg:space-y-8 pb-20">
        {/* Header */}
        <div className="flex flex-col gap-4 lg:gap-8 py-2 lg:py-4">
          <div className="flex items-center gap-4 lg:gap-6">
            <div className="size-10 lg:size-14 rounded-xl lg:rounded-2xl bg-gradient-to-tr from-glass-violet to-glass-teal flex items-center justify-center shadow-lg shadow-glass-violet/20 shrink-0">
              <span className="material-symbols-outlined text-lg lg:text-2xl text-white">
                analytics
              </span>
            </div>
            <div className="min-w-0">
              <h2
                className={`text-xl lg:text-4xl font-black tracking-tight mb-0.5 lg:mb-1 truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              >
                Data Center
              </h2>
              <p
                className={`text-[9px] lg:text-[10px] font-black tracking-[0.2em] uppercase opacity-50 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                Control • Download • Export
              </p>
            </div>
          </div>

          <div
            className={`p-4 lg:p-6 rounded-2xl lg:rounded-3xl border flex flex-col sm:flex-row items-start sm:items-center gap-4 lg:gap-6 transition-all ${isDarkMode ? 'bg-white/5 border-white/10' : 'bg-white border-slate-200 shadow-xl shadow-slate-200/40 hover:shadow-2xl'}`}
          >
            <div className="flex flex-col min-w-0">
              <p
                className={`text-[9px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
              >
                System Operations
              </p>
              <h4 className={`text-sm font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>
                Bulk Data Downloader
              </h4>
            </div>
            <button
              onClick={() => setShowBulkModal(true)}
              className="w-full sm:w-auto px-6 lg:px-8 py-3 lg:py-3.5 rounded-xl lg:rounded-2xl bg-slate-900 text-white dark:bg-glass-teal dark:text-slate-950 text-[10px] font-black uppercase tracking-[0.15em] lg:tracking-[0.2em] shadow-xl hover:scale-105 active:scale-95 transition-all flex items-center justify-center gap-2 lg:gap-3 group"
            >
              <span className="material-symbols-outlined text-base lg:text-lg transition-transform group-hover:rotate-12">
                folder_zip
              </span>
              Batch Export
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div
          className={`p-1.5 lg:p-2 rounded-2xl lg:rounded-[2rem] border flex items-center gap-1 lg:gap-2 overflow-x-auto ${isDarkMode ? 'bg-slate-950/40 border-white/5' : 'bg-slate-100/50 border-slate-200'}`}
        >
          {[
            { id: 'QP', label: 'Papers', fullLabel: 'Question Papers', icon: 'quiz' },
            {
              id: 'SUB',
              label: 'Submissions',
              fullLabel: "Student's Submission",
              icon: 'assignment_turned_in',
            },
            {
              id: 'MARKS',
              label: 'Reports',
              fullLabel: 'Component Wise Reports',
              icon: 'insights',
            },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setDataCenterTab(tab.id as any)}
              className={`flex-1 flex items-center justify-center gap-2 lg:gap-3 py-3 lg:py-5 rounded-xl lg:rounded-[1.5rem] text-[9px] lg:text-[10px] font-semibold uppercase tracking-wide transition-all relative whitespace-nowrap min-w-0 ${
                dataCenterTab === tab.id
                  ? isDarkMode
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-900 shadow-lg'
                  : 'text-slate-500 hover:scale-[1.02]'
              }`}
            >
              <span
                className={`material-symbols-outlined text-base lg:text-lg ${dataCenterTab === tab.id ? (tab.id === 'QP' ? 'text-glass-rose' : tab.id === 'SUB' ? 'text-glass-violet' : 'text-glass-teal') : ''}`}
              >
                {tab.icon}
              </span>
              <span className="hidden lg:inline">{tab.fullLabel}</span>
              <span className="lg:hidden">{tab.label}</span>
              {dataCenterTab === tab.id && (
                <div
                  className={`absolute bottom-0 left-1/2 -translate-x-1/2 w-8 lg:w-12 h-1 rounded-full ${tab.id === 'QP' ? 'bg-glass-rose' : tab.id === 'SUB' ? 'bg-glass-violet' : 'bg-glass-teal'}`}
                ></div>
              )}
            </button>
          ))}
        </div>

        {/* Sub-header */}
        <div className="flex items-center justify-between px-2 lg:px-4">
          <div className="min-w-0">
            <h3
              className={`text-base lg:text-xl font-black tracking-tight truncate ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
            >
              {dataCenterTab === 'QP'
                ? 'Question Papers'
                : dataCenterTab === 'SUB'
                  ? 'Submissions'
                  : 'Reports'}
            </h3>
            <p className="text-[9px] lg:text-[10px] font-bold text-slate-500 uppercase tracking-wide opacity-60">
              Repository
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              className={`size-9 lg:size-10 rounded-xl flex items-center justify-center border transition-all ${isDarkMode ? 'bg-white/5 border-white/10 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-500'}`}
            >
              <span className="material-symbols-outlined text-base lg:text-lg">filter_list</span>
            </button>
            <button
              className={`size-9 lg:size-10 rounded-xl flex items-center justify-center border transition-all ${isDarkMode ? 'bg-white/5 border-white/10 text-slate-400 hover:text-white' : 'bg-white border-slate-200 text-slate-500'}`}
            >
              <span className="material-symbols-outlined text-base lg:text-lg">search</span>
            </button>
          </div>
        </div>

        {/* View Content */}
        <div className="flex flex-col gap-4 lg:gap-6">
          {dataCenterTab === 'QP' &&
            (() => {
              const byFaculty: Record<string, Course[]> = {};
              viewCourses.forEach((c) => {
                const fac = faculty.find((f) => f.id === c.facultyId)?.name || 'Unassigned';
                if (!byFaculty[fac]) byFaculty[fac] = [];
                byFaculty[fac].push(c);
              });

              return Object.entries(byFaculty).map(([facName, facCourses]) => (
                <details
                  key={facName}
                  className={`group rounded-[2rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <summary
                    className={`cursor-pointer p-6 lg:p-8 flex items-center justify-between list-none outline-none [&::-webkit-details-marker]:hidden transition-all ${isDarkMode ? 'bg-rose-950/20 hover:bg-rose-950/30' : 'bg-rose-50 hover:bg-rose-100'}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-xl bg-glass-rose/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-glass-rose text-lg">
                          person
                        </span>
                      </div>
                      <h3 className="text-sm font-bold uppercase tracking-wide">{facName}</h3>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="px-3 py-1 rounded-full bg-glass-teal/10 text-glass-teal text-[8px] font-semibold uppercase tracking-wide hidden sm:block">
                        Active
                      </span>
                      <span className="material-symbols-outlined text-slate-500 transition-transform group-open:rotate-180">
                        expand_more
                      </span>
                    </div>
                  </summary>
                  <div
                    className={`p-6 lg:p-8 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 max-h-[500px] overflow-y-auto custom-scrollbar">
                      {facCourses.map((course) => {
                        const scheme =
                          course.evaluationScheme ||
                          assessmentTemplates.map((t) => ({ id: t.id, name: t.name }));
                        return (
                          <div
                            key={course.id}
                            className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wide opacity-40 mb-4 truncate">
                              {course.code} • {course.title}
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                              {scheme.map((comp) => {
                                const ass = viewAssessments.find(
                                  (a) => a.courseId === course.id && a.type === comp.name,
                                );
                                const hasQ = ass && (questions[ass.id] || []).length > 0;
                                return (
                                  <div key={comp.name} className="flex flex-col gap-2">
                                    <button
                                      disabled={!hasQ}
                                      onClick={() => {
                                        const ass = viewAssessments.find(
                                          (a) => a.courseId === course.id && a.type === comp.name,
                                        );
                                        if (!ass) return;
                                        const qList = questions[ass.id] || [];
                                        const element = document.createElement('div');
                                        element.innerHTML = `
                                        <div style="font-family: 'Times New Roman', serif; padding: 40px; color: black; background: white;">
                                          <div style="text-align: center; border-bottom: 2px solid black; padding-bottom: 20px; margin-bottom: 30px;">
                                            ${settings.headerImageUrl ? `<img src="${sanitizeUrl(settings.headerImageUrl)}" style="max-height: 80px; margin-bottom: 10px;" />` : ''}
                                            <h1 style="font-size: 24pt; margin: 0;">${escapeHtml(settings.name)}</h1>
                                            <h2 style="font-size: 16pt; margin: 5px 0;">${escapeHtml(settings.school)}</h2>
                                            <h3 style="font-size: 14pt; margin: 10px 0; display: inline-block; padding: 5px 20px;">${escapeHtml(comp.name.toUpperCase())}</h3>
                                            <div style="font-size: 12pt; font-weight: bold;">QUESTION PAPER</div>
                                          </div>
                                          <div style="margin-bottom: 30px; display: grid; grid-template-cols: 1fr 1fr; gap: 10px;">
                                            <div><strong>Course:</strong> ${escapeHtml(course.title)} (${escapeHtml(course.code)})</div>
                                            <div><strong>Semester:</strong> ${escapeHtml(course.semester)}</div>
                                            <div><strong>Scheme:</strong> ${escapeHtml(comp.name)}</div>
                                            <div><strong>Time:</strong> 2 Hours</div>
                                          </div>
                                          <div style="border-top: 1px solid black; padding-top: 20px;">
                                            ${qList
                                              .map(
                                                (q: any, i: number) => `
                                              <div style="margin-bottom: 25px; page-break-inside: avoid;">
                                                <div style="display: flex; justify-content: space-between;">
                                                  <div style="flex: 1;"><strong>Q${i + 1}.</strong> ${escapeHtml(q.text)}</div>
                                                  <div style="margin-left: 20px;"><strong>[${escapeHtml(q.marks)}]</strong></div>
                                                </div>
                                              </div>
                                            `,
                                              )
                                              .join('')}
                                          </div>
                                        </div>
                                      `;
                                        html2pdf()
                                          .from(element)
                                          .set({
                                            margin: 0.5,
                                            filename:
                                              `${course.code}_${course.title}_${comp.name}_QP.pdf`.replace(
                                                /[^a-z0-9.]/gi,
                                                '_',
                                              ),
                                            image: { type: 'jpeg', quality: 0.98 },
                                            html2canvas: { scale: 2 },
                                            jsPDF: {
                                              unit: 'in',
                                              format: 'a4',
                                              orientation: 'portrait',
                                            },
                                          })
                                          .save();
                                      }}
                                      className={`py-3 rounded-xl text-[9px] font-black uppercase transition-all ${hasQ ? 'bg-glass-rose/10 text-glass-rose border border-glass-rose/20 hover:scale-105' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                                    >
                                      {comp.name}
                                    </button>
                                    <p className="text-[7px] font-black uppercase text-center opacity-40">
                                      {hasQ ? 'Ready' : 'Pending'}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              ));
            })()}

          {dataCenterTab === 'SUB' &&
            (() => {
              const byFaculty: Record<string, Course[]> = {};
              viewCourses.forEach((c) => {
                const fac = faculty.find((f) => f.id === c.facultyId)?.name || 'Unassigned';
                if (!byFaculty[fac]) byFaculty[fac] = [];
                byFaculty[fac].push(c);
              });

              return Object.entries(byFaculty).map(([facName, facCourses]) => (
                <details
                  key={facName}
                  className={`group rounded-[2rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <summary
                    className={`cursor-pointer p-6 lg:p-8 flex items-center justify-between list-none outline-none [&::-webkit-details-marker]:hidden transition-all ${isDarkMode ? 'bg-violet-950/20 hover:bg-violet-950/30' : 'bg-violet-50 hover:bg-violet-100'}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-xl bg-glass-violet/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-glass-violet text-lg">
                          person
                        </span>
                      </div>
                      <h3 className="text-sm font-bold uppercase tracking-wide">{facName}</h3>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="material-symbols-outlined text-slate-500 text-sm hidden sm:block">
                        lock_open
                      </span>
                      <span className="material-symbols-outlined text-slate-500 transition-transform group-open:rotate-180">
                        expand_more
                      </span>
                    </div>
                  </summary>
                  <div
                    className={`p-6 lg:p-8 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 max-h-[500px] overflow-y-auto custom-scrollbar">
                      {facCourses.map((course) => {
                        const stCount = students.filter(
                          (s) => s.programId === course.programId && s.semester === course.semester,
                        ).length;
                        return (
                          <div
                            key={course.id}
                            className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}
                          >
                            <div className="flex justify-between items-center mb-4">
                              <p className="text-[10px] font-semibold uppercase tracking-wide opacity-40 truncate">
                                {course.code}
                              </p>
                              <span className="text-[8px] font-black opacity-30 tracking-wide">
                                {stCount} STU.
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                              {assessments
                                .filter((a) => a.courseId === course.id)
                                .map((a) => {
                                  const subsCount = Object.values(submissions).filter(
                                    (s: any) => s.assessmentId === a.id,
                                  ).length;
                                  return (
                                    <div key={a.id} className="relative">
                                      <button
                                        disabled={subsCount === 0}
                                        onClick={async () => {
                                          const subList = (
                                            Object.values(submissions) as Submission[]
                                          ).filter((s) => s.assessmentId === a.id);
                                          if (subList.length === 0) return;
                                          const btn = document.activeElement as HTMLButtonElement;
                                          const originalText = btn.innerHTML;
                                          btn.innerHTML =
                                            '<span class="animate-spin material-symbols-outlined text-xs">sync</span>';
                                          btn.disabled = true;
                                          try {
                                            const zip = new JSZip();
                                            const folderName =
                                              `${course.code}_${a.type}_Submissions`.replace(
                                                /[^a-z0-9]/gi,
                                                '_',
                                              );
                                            const zipFolder = zip.folder(folderName);
                                            for (const sub of subList) {
                                              const student = students.find(
                                                (s) => s.id === sub.studentId,
                                              );
                                              if (!student) continue;
                                              const element = document.createElement('div');
                                              element.innerHTML = `
                                            <div style="font-family: 'Times New Roman', serif; padding: 40px; color: black; background: white;">
                                              <div style="text-align: center; border-bottom: 2px solid black; padding-bottom: 20px; margin-bottom: 30px;">
                                                ${settings.headerImageUrl ? `<img src="${sanitizeUrl(settings.headerImageUrl)}" style="max-height: 80px; margin-bottom: 10px;" />` : ''}
                                                <h1 style="font-size: 20pt; margin: 0;">${escapeHtml(settings.name)}</h1>
                                                <h2 style="font-size: 14pt; margin: 5px 0;">${escapeHtml(settings.school)}</h2>
                                                <h3 style="font-size: 14pt; margin: 10px 0; display: inline-block; padding: 5px 20px;">${escapeHtml(a.type.toUpperCase())}</h3>
                                                <div style="font-size: 12pt; text-transform: uppercase; font-weight: bold;">Student Submission Report</div>
                                              </div>
                                              <div style="margin-bottom: 30px; display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-size: 10pt; line-height: 1.6;">
                                                <div><strong>Student Name:</strong> ${escapeHtml(student.name)}</div>
                                                <div><strong>PRF/Roll No:</strong> ${escapeHtml(student.prfId)}</div>
                                                <div><strong>Subject:</strong> ${escapeHtml(course.title)}</div>
                                                <div><strong>Code:</strong> ${escapeHtml(course.code)}</div>
                                                <div><strong>Semester:</strong> ${escapeHtml(course.semester)}</div>
                                                <div><strong>Submission Date:</strong> ${new Date().toLocaleDateString()}</div>
                                              </div>
                                              <div style="border-top: 1px solid #ccc; padding-top: 20px;">
                                                <h4 style="font-size: 11pt; border-bottom: 1px solid #eee; padding-bottom: 10px; margin-bottom: 20px;">RESPONSE DATA</h4>
                                                ${Object.entries(sub.answers || {})
                                                  .map(
                                                    ([qId, ans]) => `
                                                  <div style="margin-bottom: 25px; page-break-inside: avoid;">
                                                    <div style="font-weight: bold; margin-bottom: 8px; color: #333;">Question ID: ${escapeHtml(qId)}</div>
                                                    <div style="padding: 15px; background: #f9f9f9; border-left: 3px solid #666; font-style: italic; white-space: pre-wrap;">${escapeHtml(ans as string)}</div>
                                                  </div>
                                                `,
                                                  )
                                                  .join('')}
                                              </div>
                                              <div style="margin-top: 50px; border-top: 1px solid #eee; font-size: 8pt; color: #999; text-align: center;">
                                                Digitally generated via ${escapeHtml(settings.name)} Assessment Portal
                                              </div>
                                            </div>
                                          `;
                                              let pdfBlob: Blob | null = null;
                                              const driveId =
                                                sub.driveFileId || sub.notesDriveFileId;

                                              if (driveId && settings.googleAppsScriptUrl) {
                                                try {
                                                  pdfBlob = await downloadFileAsBlob(
                                                    driveId,
                                                    settings.googleAppsScriptUrl,
                                                  );
                                                } catch (err) {
                                                  console.error(
                                                    `Failed to fetch PDF from Drive for ${student.name}:`,
                                                    err,
                                                  );
                                                  // Fallback to on-the-fly generation if sub.answers still exists
                                                }
                                              }

                                              if (!pdfBlob) {
                                                // On-the-fly generation fallback (only works if answers are not stripped)
                                                if (
                                                  !sub.answers ||
                                                  Object.keys(sub.answers).length === 0
                                                ) {
                                                  console.warn(
                                                    `No answers and no Drive file for ${student.name}`,
                                                  );
                                                  continue;
                                                }
                                                pdfBlob = await html2pdf()
                                                  .from(element)
                                                  .set({
                                                    margin: 0.5,
                                                    filename: 'TEMP.pdf',
                                                    image: { type: 'jpeg', quality: 0.98 },
                                                    html2canvas: { scale: 1.5 },
                                                    jsPDF: {
                                                      unit: 'in',
                                                      format: 'a4',
                                                      orientation: 'portrait',
                                                    },
                                                  })
                                                  .outputPdf('blob');
                                              }
                                              const fileName =
                                                `${student.name}_${student.prfId}_${course.code}_${a.type}.pdf`.replace(
                                                  /[^a-z0-9.]/gi,
                                                  '_',
                                                );
                                              zipFolder?.file(fileName, pdfBlob);
                                            }
                                            const zipBlob = await zip.generateAsync({
                                              type: 'blob',
                                            });
                                            const link = document.createElement('a');
                                            link.href = URL.createObjectURL(zipBlob);
                                            link.download = `${folderName}.zip`;
                                            link.click();
                                            URL.revokeObjectURL(link.href);
                                          } catch (err) {
                                            console.error('ZIP Generation failed:', err);
                                            toastError(
                                              'Failed to generate ZIP archive. Please try again.',
                                            );
                                          } finally {
                                            btn.innerHTML = originalText;
                                            btn.disabled = false;
                                          }
                                        }}
                                        className={`w-full py-3 rounded-xl text-[9px] font-black uppercase transition-all ${subsCount > 0 ? 'bg-glass-violet/10 text-glass-violet border border-glass-violet/20 hover:scale-105' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                                      >
                                        {a.type}
                                      </button>
                                      {subsCount > 0 && (
                                        <span className="absolute -top-1 -right-1 size-3.5 bg-glass-violet text-white text-[7px] flex items-center justify-center rounded-full font-black border border-white">
                                          {subsCount}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              ));
            })()}

          {dataCenterTab === 'MARKS' &&
            (() => {
              const byFaculty: Record<string, Course[]> = {};
              viewCourses.forEach((c) => {
                const fac = faculty.find((f) => f.id === c.facultyId)?.name || 'Unassigned';
                if (!byFaculty[fac]) byFaculty[fac] = [];
                byFaculty[fac].push(c);
              });

              return Object.entries(byFaculty).map(([facName, facCourses]) => (
                <details
                  key={facName}
                  className={`group rounded-[2rem] border overflow-hidden flex flex-col transition-all ${isDarkMode ? 'bg-slate-900/40 border-white/5' : 'bg-white border-slate-200 shadow-sm'}`}
                >
                  <summary
                    className={`cursor-pointer p-6 lg:p-8 flex items-center justify-between list-none outline-none [&::-webkit-details-marker]:hidden transition-all ${isDarkMode ? 'bg-teal-950/20 hover:bg-teal-950/30' : 'bg-teal-50 hover:bg-teal-100'}`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded-xl bg-glass-teal/20 flex items-center justify-center">
                        <span className="material-symbols-outlined text-glass-teal text-lg">
                          person
                        </span>
                      </div>
                      <h3 className="text-sm font-bold uppercase tracking-wide">{facName}</h3>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="px-3 py-1 rounded-full bg-slate-500/10 text-slate-500 text-[8px] font-semibold uppercase tracking-wide underline underline-offset-4 hidden sm:block">
                        Reports Ready
                      </span>
                      <span className="material-symbols-outlined text-slate-500 transition-transform group-open:rotate-180">
                        expand_more
                      </span>
                    </div>
                  </summary>
                  <div
                    className={`p-6 lg:p-8 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 max-h-[500px] overflow-y-auto custom-scrollbar">
                      {facCourses.map((course) => {
                        const courseAss = viewAssessments.filter((a) => a.courseId === course.id);
                        const hasM = courseAss.some((a) =>
                          Object.keys(marks).some((k) => k.startsWith(`${a.id}_`)),
                        );
                        return (
                          <div
                            key={course.id}
                            className={`p-6 rounded-[2rem] border ${isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-slate-50 border-slate-200'}`}
                          >
                            <p className="text-[10px] font-semibold uppercase tracking-wide opacity-40 mb-4 truncate">
                              {course.code} • {course.title}
                            </p>
                            <button
                              disabled={!hasM}
                              onClick={async () => {
                                const courseStudents = students.filter(
                                  (s) =>
                                    s.programId === course.programId &&
                                    s.semester === course.semester,
                                );
                                const courseFacultyName =
                                  faculty.find((f) => f.id === course.facultyId)?.name ||
                                  'Unassigned';
                                const courseAssessments = viewAssessments.filter(
                                  (a) => a.courseId === course.id,
                                );

                                // 1. Local Download
                                generateStudentEvaluationReport(
                                  course,
                                  courseFacultyName,
                                  courseStudents,
                                  courseAssessments,
                                  marks,
                                  programs,
                                  settings,
                                );

                                // 2. Drive Sync
                                if (settings?.googleAppsScriptUrl) {
                                  toastInfo('Synchronizing report to Google Drive...');
                                  try {
                                    const fileId = await syncMarksheet(
                                      course,
                                      courseAssessments,
                                      courseStudents,
                                      marks,
                                      programs,
                                      settings,
                                      settings.googleAppsScriptUrl,
                                      courseFacultyName,
                                    );

                                    if (fileId && fileId !== course.marksheetDriveId) {
                                      await onUpdateCourse({ ...course, marksheetDriveId: fileId });
                                    }
                                    toastSuccess('Successfully synchronized to Google Drive.');
                                  } catch (error) {
                                    console.error('[DRIVE SYNC ERROR]:', error);
                                    toastError('Local export succeeded, but Drive sync failed.');
                                  }
                                }
                              }}
                              className={`w-full py-4 rounded-xl text-[9px] font-semibold uppercase tracking-wide transition-all ${hasM ? 'bg-glass-teal/10 text-glass-teal border border-glass-teal/20 hover:scale-[1.02] shadow-lg shadow-glass-teal/5' : 'bg-slate-500/5 text-slate-500 opacity-20 cursor-not-allowed'}`}
                            >
                              Download Marksheet (.xlsx)
                            </button>

                            {(() => {
                              const courseAss2 = viewAssessments.filter(
                                (a) => a.courseId === course.id,
                              );
                              const courseStudents = students.filter(
                                (s) =>
                                  s.programId === course.programId &&
                                  s.semester === course.semester,
                              );
                              const lockedAttempts = courseStudents.flatMap((student) =>
                                courseAss2
                                  .map((ass) => {
                                    const subKey = `${ass.id}_${student.id}`;
                                    const sub = submissions[subKey] as Submission | undefined;
                                    if (!sub) return null;
                                    const isLocked =
                                      (sub.attempts ?? 0) >= 1 ||
                                      sub.status === 'submitted' ||
                                      sub.status === 'graded';
                                    if (!isLocked) return null;
                                    return { sub, subKey, student, ass };
                                  })
                                  .filter(Boolean),
                              );

                              if (lockedAttempts.length === 0) return null;

                              return (
                                <div className="mt-4 space-y-2">
                                  <p
                                    className={`text-[9px] font-semibold uppercase tracking-wide ${isDarkMode ? 'text-orange-300' : 'text-orange-600'}`}
                                  >
                                    Reopenable Attempts ({lockedAttempts.length})
                                  </p>
                                  <div className="max-h-64 overflow-y-auto space-y-1">
                                    {lockedAttempts.map((item: any) => (
                                      <div
                                        key={item.subKey}
                                        className={`flex items-center justify-between p-2 rounded-lg ${isDarkMode ? 'bg-slate-800/50' : 'bg-slate-100'}`}
                                      >
                                        <div className="flex flex-col">
                                          <span
                                            className={`text-[10px] font-bold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                                          >
                                            {item.student.name}
                                          </span>
                                          <span
                                            className={`text-[8px] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                                          >
                                            {item.ass.type} • Attempts: {item.sub.attempts ?? 1}
                                          </span>
                                        </div>
                                        <button
                                          onClick={async () => {
                                            if (
                                              !window.confirm(
                                                `Reopen ${item.student.name}'s ${item.ass.type} attempt?`,
                                              )
                                            )
                                              return;

                                            try {
                                              await onUnlockExamAttempt(
                                                item.ass.id,
                                                item.student.id,
                                                'Offline reopen request approved by admin.',
                                              );
                                              toastSuccess('Component reopened successfully.');
                                            } catch (error: any) {
                                              toastError(
                                                error?.message || 'Failed to reopen exam attempt.',
                                              );
                                            }
                                          }}
                                          className={`px-2 py-1 rounded-lg text-[8px] font-bold uppercase tracking-wider transition-all ${isDarkMode ? 'bg-orange-500/20 text-orange-300 hover:bg-orange-500/30' : 'bg-orange-100 text-orange-700 hover:bg-orange-200'}`}
                                        >
                                          Reopen
                                        </button>
                                      </div>
                                    ))}
                                    {false && (
                                      <p
                                        className={`text-[8px] text-center ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                                      >
                                        +{lockedAttempts.length - 5} more locked attempts
                                      </p>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </details>
              ));
            })()}
        </div>
      </div>

      {/* Bulk Download Modal */}
      {showBulkModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
          <div
            className={`w-full max-w-xl rounded-[2.5rem] p-10 border transition-all shadow-2xl ${isDarkMode ? 'bg-slate-900 border-white/10' : 'bg-white border-slate-200'}`}
          >
            <div className="flex justify-between items-center mb-10">
              <div className="flex items-center gap-4">
                <div className="size-12 rounded-2xl bg-glass-teal/20 flex items-center justify-center">
                  <span className="material-symbols-outlined text-glass-teal">
                    batch_prediction
                  </span>
                </div>
                <div>
                  <h3
                    className={`text-xl font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    Bulk Export Hub
                  </h3>
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                    Select Parameters
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowBulkModal(false)}
                className="size-10 rounded-full flex items-center justify-center hover:bg-white/5 text-slate-500 transition-colors"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="space-y-8">
              <div className="space-y-3">
                <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 px-2">
                  Assigned Faculty
                </label>
                <select
                  className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                  value={bulkSelection.facultyId}
                  onChange={(e) =>
                    setBulkSelection({ ...bulkSelection, facultyId: e.target.value, courseId: '' })
                  }
                >
                  <option value="">Choose Faculty</option>
                  {faculty.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-3">
                <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 px-2">
                  Target Subject
                </label>
                <select
                  disabled={!bulkSelection.facultyId}
                  className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all disabled:opacity-30 ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                  value={bulkSelection.courseId}
                  onChange={(e) => setBulkSelection({ ...bulkSelection, courseId: e.target.value })}
                >
                  <option value="">Choose Subject</option>
                  {courses
                    .filter((c) => c.facultyId === bulkSelection.facultyId)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.code})
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-3">
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 px-2">
                    Component
                  </label>
                  <select
                    className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                    value={bulkSelection.compId}
                    onChange={(e) => setBulkSelection({ ...bulkSelection, compId: e.target.value })}
                  >
                    <option value="">All Components</option>
                    {assessmentTemplates.map((t) => (
                      <option key={t.id} value={t.name}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-3">
                  <label className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 px-2">
                    Content Type
                  </label>
                  <select
                    className={`w-full px-6 py-4 rounded-2xl text-xs font-bold outline-none border transition-all ${isDarkMode ? 'bg-slate-950/50 border-white/10 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
                    value={bulkSelection.type}
                    onChange={(e) =>
                      setBulkSelection({ ...bulkSelection, type: e.target.value as any })
                    }
                  >
                    <option value="QP">Question Papers</option>
                    <option value="SUB">JSON Submissions</option>
                    <option value="PDF">PDF Submissions (Archive)</option>
                  </select>
                </div>
              </div>
              <button
                onClick={async () => {
                  if (!bulkSelection.facultyId) return toastInfo('Select a faculty first.');
                  const zip = new JSZip();
                  const targetCourses = courses.filter(
                    (c) =>
                      c.facultyId === bulkSelection.facultyId &&
                      (!bulkSelection.courseId || c.id === bulkSelection.courseId),
                  );
                  let hasData = false;
                  for (const c of targetCourses) {
                    const courseAss = viewAssessments.filter(
                      (a) =>
                        a.courseId === c.id &&
                        (!bulkSelection.compId || a.type === bulkSelection.compId),
                    );
                    for (const a of courseAss) {
                      if (bulkSelection.type === 'QP') {
                        const qs = questions[a.id] || [];
                        if (qs.length > 0) {
                          zip.file(`${c.code}/${a.type}_QP_Data.txt`, JSON.stringify(qs, null, 2));
                          hasData = true;
                        }
                      } else if (bulkSelection.type === 'SUB') {
                        const subs = (Object.values(submissions) as Submission[]).filter(
                          (s) => s.assessmentId === a.id,
                        );
                        if (subs.length > 0) {
                          zip.file(
                            `${c.code}/${a.type}_Submissions_Data.txt`,
                            JSON.stringify(subs, null, 2),
                          );
                          hasData = true;
                        }
                      } else if (bulkSelection.type === 'PDF') {
                        const subs = (Object.values(submissions) as Submission[]).filter(
                          (s) => s.assessmentId === a.id,
                        );
                        for (const sub of subs) {
                          const student = students.find((s) => s.id === sub.studentId);
                          if (!student) continue;

                          const driveId = sub.driveFileId || sub.notesDriveFileId;
                          let pdfBlob: Blob | null = null;

                          if (driveId && settings.googleAppsScriptUrl) {
                            try {
                              pdfBlob = await downloadFileAsBlob(
                                driveId,
                                settings.googleAppsScriptUrl,
                              );
                            } catch (err) {
                              console.error(
                                `Bulk check: Drive fetch fail for ${student.name}`,
                                err,
                              );
                            }
                          }

                          // If no Drive file, we cannot generate on-the-fly here easily without the template element
                          // So we skip or log error. For batch, we prioritize finalized PDFs.
                          if (pdfBlob) {
                            const fileName =
                              `${c.code}/${a.type}/${student.name}_${student.prfId}.pdf`.replace(
                                /[^a-z0-9./]/gi,
                                '_',
                              );
                            zip.file(fileName, pdfBlob);
                            hasData = true;
                          }
                        }
                      }
                    }
                  }
                  if (!hasData) return toastInfo('No data available for these filters.');
                  const blob = await zip.generateAsync({ type: 'blob' });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `Bulk_Export_${bulkSelection.type}_${Date.now()}.zip`;
                  link.click();
                  setShowBulkModal(false);
                }}
                className="w-full py-5 rounded-2xl bg-glass-teal text-slate-950 font-black text-xs uppercase tracking-[0.3em] shadow-xl shadow-glass-teal/20 hover:scale-[1.02] transition-all mt-4"
              >
                Assemble & Download ZIP
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default DataDownloadsTab;
