import { collection, doc, writeBatch } from 'firebase/firestore';
import { db } from '../../../shared/services/firebase';
import { AuditLog } from '../../../shared/types/types';

/**
 * Deletes audit log entries older than `retentionDays` days.
 * Batches deletions in groups of 400 (Firestore batch limit is 500).
 * Returns the total number of deleted entries.
 */
export const purgeAuditLogs = async (
  auditLogs: AuditLog[],
  retentionDays: number,
): Promise<number> => {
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

  return deletedCount;
};
