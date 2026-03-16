import React, { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../../firebase';
import { AuditLog } from '../../types';
import { toastError, toastLoading, toastSuccess } from '../../utils/toast';
import { useAppContext } from '../../context/AppContext';

interface ActivityAuditTabProps {
  isDarkMode: boolean;
  auditLogs: AuditLog[];
}

const ActivityAuditTab: React.FC<ActivityAuditTabProps> = ({ isDarkMode, auditLogs }) => {
  const { faculty, students } = useAppContext();
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'faculty' | 'student' | 'system'>(
    'all',
  );
  const [actionFilter, setActionFilter] = useState<'all' | string>('all');
  const [retentionDays, setRetentionDays] = useState<number>(30);
  const [isPurging, setIsPurging] = useState(false);

  const cardClass = `p-4 lg:p-8 rounded-2xl lg:rounded-glass-xl border relative overflow-hidden transition-all duration-400 ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`;
  const statLabelClass = `text-[9px] lg:text-[11px] font-black uppercase tracking-[0.15em] lg:tracking-[0.2em] ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`;
  const statValueClass = `text-2xl lg:text-4xl font-black mt-1 lg:mt-2 ${isDarkMode ? 'text-white' : 'text-slate-900'}`;

  const actionOptions = useMemo(() => {
    const actions = Array.from(new Set(auditLogs.map((log) => log.action)));
    return ['all', ...actions];
  }, [auditLogs]);

  const filtered = useMemo(() => {
    return auditLogs
      .filter((log) => (roleFilter === 'all' ? true : log.actorRole === roleFilter))
      .filter((log) => (actionFilter === 'all' ? true : log.action === actionFilter))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [auditLogs, roleFilter, actionFilter]);

  const byRole = useMemo(() => {
    return filtered.reduce(
      (acc, item) => {
        acc[item.actorRole] = (acc[item.actorRole] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>,
    );
  }, [filtered]);

  const getActorName = (log: AuditLog) => {
    const actorNameFromMeta = String((log.metadata as any)?.actorName || '').trim();
    if (actorNameFromMeta) return actorNameFromMeta;

    if (log.actorRole === 'faculty') {
      const match = faculty.find((f) => f.id === log.actorId);
      if (match) return match.name;
    }

    if (log.actorRole === 'student') {
      const match = students.find((s) => s.id === log.actorId);
      if (match) return match.name;
    }

    if (log.actorRole === 'admin') return 'System Admin';
    return log.actorId || 'Unknown';
  };

  const actionLabel = (action: string) => {
    switch (action) {
      case 'create':
        return 'Created';
      case 'update':
        return 'Updated';
      case 'delete':
        return 'Deleted';
      case 'submit':
        return 'Submitted';
      case 'grade_save':
        return 'Saved Grade';
      case 'grade_finalize':
        return 'Finalized Grade';
      case 'unlock_marks':
        return 'Unlocked Marks';
      case 'unlock_attempt':
        return 'Reopened Attempt';
      case 'login':
        return 'Logged In';
      case 'password_change':
        return 'Changed Password';
      case 'avatar_change':
        return 'Changed Avatar';
      default:
        return action;
    }
  };

  const handleManualPurge = async () => {
    const confirmDelete = window.confirm(
      `Delete all audit logs older than ${retentionDays} days? This action cannot be undone.`,
    );
    if (!confirmDelete) return;

    setIsPurging(true);
    const loader = toastLoading(`Deleting logs older than ${retentionDays} days...`);
    try {
      const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000).toISOString();
      const toDelete = auditLogs.filter((l) => l.createdAt < cutoff);
      const colRef = collection(db, 'auditLogs');
      let deletedCount = 0;
      for (let i = 0; i < toDelete.length; i += 400) {
        const batch = writeBatch(db);
        toDelete.slice(i, i + 400).forEach((l) => batch.delete(doc(colRef, l.id)));
        await batch.commit();
        deletedCount += Math.min(400, toDelete.length - i);
      }
      toastSuccess(`Cleanup complete. Deleted ${deletedCount} log entries.`);
    } catch (error: any) {
      toastError(error?.message || 'Failed to purge old logs.');
    } finally {
      setIsPurging(false);
      toast.dismiss(loader);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-8">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 lg:gap-8">
        <div className={cardClass}>
          <p className={statLabelClass}>Total Activities</p>
          <h3 className={statValueClass}>{filtered.length}</h3>
        </div>
        <div className={cardClass}>
          <p className={statLabelClass}>Faculty Actions</p>
          <h3 className={statValueClass}>{byRole.faculty || 0}</h3>
        </div>
        <div className={cardClass}>
          <p className={statLabelClass}>Student Actions</p>
          <h3 className={statValueClass}>{byRole.student || 0}</h3>
        </div>
      </div>

      <div
        className={`p-4 lg:p-6 rounded-2xl lg:rounded-glass-xl border flex flex-col sm:flex-row gap-3 lg:gap-5 ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
      >
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as any)}
          className={`w-full sm:w-auto px-4 py-3 rounded-xl text-xs font-bold outline-none border ${isDarkMode ? 'bg-slate-950/50 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
        >
          <option value="all">All Roles</option>
          <option value="admin">Admin</option>
          <option value="faculty">Faculty</option>
          <option value="student">Student</option>
          <option value="system">System</option>
        </select>
        <select
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          className={`w-full sm:w-auto px-4 py-3 rounded-xl text-xs font-bold outline-none border ${isDarkMode ? 'bg-slate-950/50 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
        >
          {actionOptions.map((action) => (
            <option key={action} value={action}>
              {action === 'all' ? 'All Actions' : action}
            </option>
          ))}
        </select>
      </div>

      <div
        className={`p-4 lg:p-6 rounded-2xl lg:rounded-glass-xl border flex flex-col md:flex-row md:items-end gap-3 lg:gap-5 ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
      >
        <div className="space-y-2 w-full md:w-auto">
          <p
            className={`text-[10px] uppercase tracking-wide font-black ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
          >
            Manual Log Cleanup
          </p>
          <select
            value={retentionDays}
            onChange={(e) => setRetentionDays(Number(e.target.value))}
            className={`w-full md:w-auto px-4 py-3 rounded-xl text-xs font-bold outline-none border ${isDarkMode ? 'bg-slate-950/50 border-white/15 text-white' : 'bg-slate-50 border-slate-200 text-slate-900'}`}
          >
            {[15, 30, 60, 90, 120].map((days) => (
              <option key={days} value={days}>
                Keep last {days} days
              </option>
            ))}
          </select>
        </div>
        <button
          onClick={handleManualPurge}
          disabled={isPurging}
          className={`px-5 py-3 rounded-xl text-xs font-semibold uppercase tracking-wide transition-all ${isPurging ? 'opacity-60 cursor-not-allowed' : ''} ${isDarkMode ? 'bg-red-500/20 border border-red-400/30 text-red-200 hover:bg-red-500/30' : 'bg-red-500/10 border border-red-200 text-red-700 hover:bg-red-500/20'}`}
        >
          {isPurging ? 'Deleting...' : `Delete Older Than ${retentionDays}d`}
        </button>
      </div>

      <div
        className={`rounded-2xl lg:rounded-glass-xl border overflow-hidden ${isDarkMode ? 'bg-slate-900/50 border-white/10' : 'bg-white border-slate-200 shadow-sm'}`}
      >
        <div className="max-h-[600px] overflow-y-auto">
          {filtered.length === 0 && (
            <div
              className={`p-10 text-center text-sm font-bold ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
            >
              No audit entries found for selected filters.
            </div>
          )}
          {filtered.map((log) => (
            <div
              key={log.id}
              className={`p-4 lg:p-6 border-b last:border-b-0 hover:bg-black/5 dark:hover:bg-white/5 transition-colors ${isDarkMode ? 'border-white/5' : 'border-slate-100'}`}
            >
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 lg:gap-4">
                <div>
                  <p
                    className={`text-sm lg:text-base font-black ${isDarkMode ? 'text-white' : 'text-slate-900'}`}
                  >
                    {log.summary}
                  </p>
                  <p
                    className={`text-[10px] lg:text-xs uppercase tracking-wide mt-1 lg:mt-2 ${isDarkMode ? 'text-slate-400' : 'text-slate-500'}`}
                  >
                    <span className="font-bold text-glass-teal">{log.actorRole}</span> •{' '}
                    <span className="font-bold">{getActorName(log)}</span> ({log.actorId || 'n/a'})
                  </p>
                  <p
                    className={`text-[10px] lg:text-xs uppercase tracking-wide mt-1 ${isDarkMode ? 'text-slate-500' : 'text-slate-500'}`}
                  >
                    {actionLabel(log.action)} • {log.entity} • {log.entityId}
                  </p>
                </div>
                <p
                  className={`text-[10px] lg:text-xs font-bold ${isDarkMode ? 'text-slate-500' : 'text-slate-400'}`}
                >
                  {new Date(log.createdAt).toLocaleString()}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default ActivityAuditTab;
