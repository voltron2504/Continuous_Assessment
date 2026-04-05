import React, { useState } from 'react';
import { useAppContext } from '../../../shared/context/AppContext';
import {
  migrateDriveFoldersToCanonicalStructure,
  CanonicalMigrationSummary,
  MigrationRegistry,
} from '../../../shared/services/googleDriveService';
import { buildSemesterSessionLabel } from '../../../shared/utils/academicSession';

interface MaintenanceTabProps {
  isDarkMode: boolean;
}

const MaintenanceTab: React.FC<MaintenanceTabProps> = ({ isDarkMode }) => {
  const { settings, faculty, courses, assessments, submissions } = useAppContext();
  const [isMigrating, setIsMigrating] = useState(false);
  const [migrationSummary, setMigrationSummary] = useState<CanonicalMigrationSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleMigration = async (dryRun: boolean) => {
    if (!settings?.googleAppsScriptUrl) {
      setError('Google Drive Script URL is not configured in Settings.');
      return;
    }

    setIsMigrating(true);
    setError(null);
    setMigrationSummary(null);

    try {
      const facultyNames = faculty.map((f) => f.name);

      // Generate the Migration Registry from Firestore (Source of Truth)
      const registry: MigrationRegistry = {
        courseMap: {},
        fileMap: {},
      };

      // 1. Map Courses
      courses.forEach((course) => {
        let facultyName = 'Unknown Faculty';
        const f = faculty.find(
          (fac) => fac.id === course.facultyId || fac.name === course.facultyId,
        );
        if (f) facultyName = f.name;

        const courseFolder = `${course.title}_${course.code}(${course.specialization || 'General'})`;
        const semesterSession = buildSemesterSessionLabel(
          course.semester,
          settings.academicSession,
        );
        registry.courseMap[course.code] = {
          faculty: facultyName,
          folderName: courseFolder,
          semesterSession,
        };
      });

      // 2. Map Submissions (Typed PDF, JSON backups, Handwritten Notes)
      submissions.forEach((sub) => {
        const assessment = assessments.find((a) => a.id === sub.assessmentId);
        const course = courses.find((c) => c.id === assessment?.courseId);
        if (!assessment || !course) return;

        const courseInfo = registry.courseMap[course.code];
        if (!courseInfo) return;

        const folderInfo = {
          faculty: courseInfo.faculty,
          courseFolder: courseInfo.folderName,
          category: 'Submissions',
          component: assessment.type || 'General',
          semesterSession: courseInfo.semesterSession,
        };

        if (sub.driveFileId) registry.fileMap[sub.driveFileId] = folderInfo;
        if (sub.answersJsonDriveId) registry.fileMap[sub.answersJsonDriveId] = folderInfo;
        if (sub.notesDriveFileId) registry.fileMap[sub.notesDriveFileId] = folderInfo;
      });

      // 3. Map Assessments (Question Papers)
      assessments.forEach((a) => {
        const course = courses.find((c) => c.id === a.courseId);
        if (!course) return;

        const courseInfo = registry.courseMap[course.code];
        if (!courseInfo) return;

        const folderInfo = {
          faculty: courseInfo.faculty,
          courseFolder: courseInfo.folderName,
          category: 'QuestionPapers',
          component: a.type || 'General',
          semesterSession: courseInfo.semesterSession,
        };

        if (a.driveFileId) registry.fileMap[a.driveFileId] = folderInfo;
        if (a.pdfFileId) registry.fileMap[a.pdfFileId] = folderInfo;
      });

      console.log('Registry built for migration:', registry);

      const summary = await migrateDriveFoldersToCanonicalStructure(settings.googleAppsScriptUrl, {
        dryRun,
        facultyNames,
        registry,
      });
      setMigrationSummary(summary);
    } catch (err: any) {
      console.error('Migration failed:', err);
      setError(err.message || 'An unexpected error occurred during migration.');
    } finally {
      setIsMigrating(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Header Section */}
      <div className="flex flex-col gap-1">
        <h3
          className={`text-lg font-black tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
        >
          System Maintenance
        </h3>
        <p className={`text-xs font-medium ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}>
          Manage system integrity, folder structures, and background optimizations.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Google Drive Organization Card */}
        <div
          className={`group relative overflow-hidden rounded-[2rem] border transition-all duration-500 hover:shadow-2xl ${
            isDarkMode
              ? 'bg-white/[0.03] border-white/5 hover:bg-white/[0.05] hover:shadow-glass-teal/10'
              : 'bg-white border-slate-200 hover:shadow-slate-200/50'
          }`}
        >
          {/* Decorative background blur */}
          <div className="absolute -top-24 -right-24 size-48 bg-glass-teal/10 blur-[80px] rounded-full group-hover:bg-glass-teal/20 transition-all duration-700"></div>

          <div className="relative p-8 space-y-6">
            <div className="flex items-start justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-glass-teal/20 flex items-center justify-center text-glass-teal shadow-inner">
                    <span className="material-symbols-outlined text-2xl font-bold">
                      folder_shared
                    </span>
                  </div>
                  <h4
                    className={`font-black text-xl tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    Drive Organization
                  </h4>
                </div>
                <p
                  className={`text-sm leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                >
                  Standardize your Google Drive folder structure according to the current canonical
                  guidelines.
                </p>
              </div>
            </div>

            <div
              className={`p-4 rounded-2xl border ${
                isDarkMode ? 'bg-black/20 border-white/5' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <p
                className={`text-[10px] uppercase tracking-widest font-black mb-3 ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
              >
                Canonical Path Structure
              </p>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="px-2 py-1 rounded bg-slate-500/10 text-slate-500">
                  Root (University_Assessment_Data)
                </span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-cyan-500/10 text-cyan-500">
                  Semester-Session
                </span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-glass-teal/10 text-glass-teal">Faculty</span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-glass-violet/10 text-glass-violet">
                  Course
                </span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-amber-500/10 text-amber-500">Category</span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-rose-500/10 text-rose-500">
                  ComponentType
                </span>
                <span className="material-symbols-outlined text-[10px] opacity-30">
                  chevron_right
                </span>
                <span className="px-2 py-1 rounded bg-slate-500/10 text-slate-500">File</span>
              </div>
            </div>

            <div className="flex items-center gap-3 pt-2">
              <button
                disabled={isMigrating}
                onClick={() => handleMigration(true)}
                className={`flex-1 px-6 py-3.5 rounded-2xl font-black text-sm transition-all active:scale-95 disabled:opacity-50 ${
                  isDarkMode
                    ? 'bg-white/5 text-white hover:bg-white/10 ring-1 ring-white/10'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 shadow-sm'
                }`}
              >
                Dry Run
              </button>
              <button
                disabled={isMigrating}
                onClick={() => handleMigration(false)}
                className="flex-[1.5] px-6 py-3.5 rounded-2xl font-black text-sm bg-gradient-to-r from-glass-teal to-glass-violet text-slate-950 shadow-lg shadow-glass-teal/20 transition-all hover:opacity-90 active:scale-95 disabled:opacity-50"
              >
                {isMigrating ? (
                  <div className="flex items-center justify-center gap-2">
                    <span className="animate-spin material-symbols-outlined text-lg">sync</span>
                    <span>Migrating...</span>
                  </div>
                ) : (
                  'Start Migration'
                )}
              </button>
            </div>

            {error && (
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm font-bold flex items-center gap-3 animate-in zoom-in-95 duration-300">
                <span className="material-symbols-outlined">error</span>
                {error}
              </div>
            )}

            {migrationSummary && (
              <div
                className={`p-6 rounded-3xl border transition-all animate-in slide-in-from-top-4 duration-500 ${
                  isDarkMode ? 'bg-black/40 border-white/5' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <h5
                    className={`font-black text-xs uppercase tracking-widest ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    {migrationSummary.dryRun ? 'Dry Run Summary' : 'Migration Result'}
                  </h5>
                  <div
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-tighter ${
                      migrationSummary.dryRun
                        ? 'bg-amber-500/20 text-amber-500'
                        : 'bg-emerald-500/20 text-emerald-500'
                    }`}
                  >
                    {migrationSummary.dryRun ? 'Plan Only' : 'Success'}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-1">
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                    >
                      Migrated
                    </p>
                    <p className="text-2xl font-black text-glass-teal">
                      {migrationSummary.migrated}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                    >
                      Skipped
                    </p>
                    <p className="text-2xl font-black text-glass-violet">
                      {migrationSummary.skipped}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p
                      className={`text-[10px] font-bold uppercase tracking-wide ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                    >
                      Errors
                    </p>
                    <p className="text-2xl font-black text-rose-500">{migrationSummary.errors}</p>
                  </div>
                </div>

                {migrationSummary.message && (
                  <p
                    className={`mt-4 pt-4 border-t text-xs font-medium italic ${
                      isDarkMode
                        ? 'text-slate-400 border-white/5'
                        : 'text-slate-500 border-slate-200'
                    }`}
                  >
                    &quot;{migrationSummary.message}&quot;
                  </p>
                )}

                {/* Detailed Log for Dry Run */}
                {migrationSummary.log && migrationSummary.log.length > 0 && (
                  <div className="mt-6 pt-6 border-t border-slate-200 dark:border-white/5 space-y-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="material-symbols-outlined text-sm text-glass-teal">
                          list_alt
                        </span>
                        <p
                          className={`text-[10px] font-black uppercase tracking-[0.2em] ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                        >
                          Action Plan ({migrationSummary.log.length} items)
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          const text = migrationSummary.log?.join('\n') || '';
                          navigator.clipboard.writeText(text);
                          alert('Action log copied to clipboard!');
                        }}
                        className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full transition-all ${
                          isDarkMode
                            ? 'bg-white/5 hover:bg-white/10 text-slate-400'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                        }`}
                      >
                        Copy Log
                      </button>
                    </div>

                    <div
                      className={`max-h-60 overflow-y-auto rounded-3xl p-4 font-mono text-[10px] leading-relaxed custom-scrollbar ${isDarkMode ? 'bg-black/60 text-slate-300' : 'bg-slate-50 text-slate-600 border border-slate-100'}`}
                    >
                      {migrationSummary.log.map((entry, i) => {
                        const isRescue = entry.startsWith('RESCUE');
                        return (
                          <div
                            key={i}
                            className={`mb-3 last:mb-0 p-3 rounded-xl border ${
                              isDarkMode
                                ? isRescue
                                  ? 'bg-glass-teal/5 border-glass-teal/10'
                                  : 'bg-glass-violet/5 border-glass-violet/10'
                                : isRescue
                                  ? 'bg-glass-teal/5 border-glass-teal/10'
                                  : 'bg-glass-violet/5 border-glass-violet/10'
                            }`}
                          >
                            <div className="flex items-center gap-2 mb-2">
                              <span
                                className={`px-2 py-0.5 rounded-md text-[9px] font-black uppercase ${
                                  isRescue
                                    ? 'bg-glass-teal/20 text-glass-teal'
                                    : 'bg-glass-violet/20 text-glass-violet'
                                }`}
                              >
                                {isRescue ? 'Rescue Mode' : 'Canonical Re-nesting'}
                              </span>
                              <span className="font-bold truncate">
                                {entry.split('|')[0].replace('RESCUE:', '').replace('NEST:', '')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 gap-2 opacity-80">
                              <div className="flex items-start gap-2">
                                <span className="opacity-40">FROM:</span>
                                <span className="break-all italic">
                                  {entry.includes('| FROM:')
                                    ? entry.split('| FROM:')[1].split('| TO:')[0].trim()
                                    : 'Source path unavailable'}
                                </span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="opacity-40">TO:</span>
                                <span className="break-all font-bold text-glass-teal">
                                  {entry.includes('| TO:')
                                    ? entry.split('| TO:')[1].trim()
                                    : 'Destination path unavailable'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Database Health Card (Placeholder) */}
        <div
          className={`relative overflow-hidden rounded-[2rem] border transition-all duration-500 opacity-60 grayscale hover:grayscale-0 ${
            isDarkMode ? 'bg-white/[0.03] border-white/5' : 'bg-white border-slate-200'
          }`}
        >
          <div className="p-8 space-y-6">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-orange-500/20 flex items-center justify-center text-orange-500">
                <span className="material-symbols-outlined text-2xl font-bold">database</span>
              </div>
              <h4
                className={`font-black text-xl tracking-tight ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
              >
                Database Integrity
              </h4>
            </div>
            <p
              className={`text-sm leading-relaxed ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              Scan Firestore for orphaned references, duplicates, or schema inconsistencies.
              (Available in v3.0)
            </p>
            <div className="h-[100px] flex items-center justify-center border-2 border-dashed border-slate-200 dark:border-white/5 rounded-3xl">
              <p className="text-xs font-black uppercase tracking-widest text-slate-400">
                Locked Widget
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MaintenanceTab;
