import {
  collection,
  doc,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  clearLocalUserData,
  CloudCompletionLogRecord,
  CloudReminderRecord,
  getSyncMeta,
  listActiveReminders,
  listDirtyCompletionLogs,
  listDirtyReminders,
  markCompletionLogsSynced,
  markRemindersSynced,
  setSyncMeta,
  upsertCompletionLogsFromCloud,
  upsertRemindersFromCloud,
} from '../db/database';
import {
  cancelReminderNotification,
  syncAllScheduledNotifications,
} from './notifications';
import { touchCurrentDeviceAndCheckRevoked } from './devices';
import { CompletionStatus, RepeatType } from '../types/reminder';

const META_ACTIVE_UID = 'active_uid';
const META_LAST_REMINDERS_SYNC = 'last_reminders_sync_at';
const META_LAST_LOGS_SYNC = 'last_logs_sync_at';
const BATCH_LIMIT = 400;

export interface SyncResult {
  ok: boolean;
  offline: boolean;
  revoked?: boolean;
  changed: boolean;
  uploadedCount: number;
  downloadedCount: number;
  message: string;
}

let currentSyncPromise: Promise<SyncResult> | null = null;

function isNetworkOrOfflineError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code)
      : '';
  const msg =
    err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();

  return (
    code === 'unavailable' ||
    msg.includes('offline') ||
    msg.includes('network') ||
    msg.includes('failed to fetch')
  );
}

export async function ensureLocalAccountMatches(uid: string): Promise<boolean> {
  const storedUid = await getSyncMeta(META_ACTIVE_UID);
  if (storedUid && storedUid !== uid) {
    const oldReminders = await listActiveReminders();
    for (const rem of oldReminders) {
      await cancelReminderNotification(rem.notificationId);
    }
    await clearLocalUserData();
    await setSyncMeta(META_ACTIVE_UID, uid);
    return true;
  }
  if (!storedUid) {
    await setSyncMeta(META_ACTIVE_UID, uid);
  }
  return false;
}

async function runDeltaSync(uid: string): Promise<SyncResult> {
  try {
    await ensureLocalAccountMatches(uid);

    // 0) Register / heartbeat this phone & check if remotely logged out from another phone
    const isRevoked = await touchCurrentDeviceAndCheckRevoked(uid);
    if (isRevoked) {
      return {
        ok: false,
        offline: false,
        revoked: true,
        changed: false,
        uploadedCount: 0,
        downloadedCount: 0,
        message: 'Logged out remotely',
      };
    }

    const remindersRef = collection(db, 'users', uid, 'reminders');
    const logsRef = collection(db, 'users', uid, 'logs');

    let uploadedCount = 0;
    let downloadedCount = 0;

    // 1) Push ONLY locally changed / created / soft-deleted reminders
    const dirtyReminders = await listDirtyReminders();
    for (let i = 0; i < dirtyReminders.length; i += BATCH_LIMIT) {
      const chunk = dirtyReminders.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const rem of chunk) {
        batch.set(doc(remindersRef, rem.id), {
          id: rem.id,
          title: rem.title,
          note: rem.note ?? '',
          scheduledDate: rem.scheduledDate,
          hour: rem.hour,
          minute: rem.minute,
          repeatType: rem.repeatType,
          weekday: rem.repeatType === 'weekly' ? rem.weekday : null,
          enabled: rem.enabled,
          createdAt: rem.createdAt,
          updatedAt: rem.updatedAt,
          deleted: rem.deleted,
        });
      }
      await batch.commit();
      await markRemindersSynced(
        chunk.map((r) => ({ id: r.id, updatedAt: r.updatedAt }))
      );
      uploadedCount += chunk.length;
    }

    // 2) Pull ONLY new / changed / deleted reminders since last sync
    const lastRemindersRaw = await getSyncMeta(META_LAST_REMINDERS_SYNC);
    const lastRemindersSyncAt = lastRemindersRaw ? Number(lastRemindersRaw) : 0;
    const remQuery =
      lastRemindersSyncAt > 0
        ? query(remindersRef, where('updatedAt', '>', lastRemindersSyncAt))
        : remindersRef;

    const remSnap = await getDocs(remQuery);
    let maxReminderUpdatedAt = lastRemindersSyncAt;
    const cloudReminders: CloudReminderRecord[] = [];

    remSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : 0;
      if (updatedAt > maxReminderUpdatedAt) {
        maxReminderUpdatedAt = updatedAt;
      }
      const repeatType: RepeatType =
        data.repeatType === 'daily' ||
        data.repeatType === 'mon_fri' ||
        data.repeatType === 'weekdays' ||
        data.repeatType === 'weekly'
          ? data.repeatType
          : 'none';
      cloudReminders.push({
        id: typeof data.id === 'string' ? data.id : docSnap.id,
        title: typeof data.title === 'string' ? data.title : 'Reminder',
        note: typeof data.note === 'string' ? data.note : '',
        scheduledDate:
          typeof data.scheduledDate === 'string' ? data.scheduledDate : '',
        hour: typeof data.hour === 'number' ? data.hour : 9,
        minute: typeof data.minute === 'number' ? data.minute : 0,
        repeatType,
        weekday: typeof data.weekday === 'number' ? data.weekday : null,
        enabled: data.enabled !== false,
        createdAt:
          typeof data.createdAt === 'number' ? data.createdAt : updatedAt,
        updatedAt,
        deleted: data.deleted === true,
      });
    });

    const remMerge = await upsertRemindersFromCloud(cloudReminders);
    downloadedCount += cloudReminders.length;

    if (maxReminderUpdatedAt > lastRemindersSyncAt) {
      await setSyncMeta(META_LAST_REMINDERS_SYNC, String(maxReminderUpdatedAt));
    }

    // 3) Push ONLY locally changed / soft-deleted completion logs
    const dirtyLogs = await listDirtyCompletionLogs();
    for (let i = 0; i < dirtyLogs.length; i += BATCH_LIMIT) {
      const chunk = dirtyLogs.slice(i, i + BATCH_LIMIT);
      const batch = writeBatch(db);
      for (const log of chunk) {
        batch.set(doc(logsRef, log.id), {
          id: log.id,
          reminderId: log.reminderId,
          dateKey: log.dateKey,
          status: log.status,
          completedAt: log.completedAt,
          updatedAt: log.updatedAt,
          deleted: log.deleted,
        });
      }
      await batch.commit();
      await markCompletionLogsSynced(
        chunk.map((l) => ({ id: l.id, updatedAt: l.updatedAt }))
      );
      uploadedCount += chunk.length;
    }

    // 4) Pull ONLY new / changed / deleted completion logs since last sync
    const lastLogsRaw = await getSyncMeta(META_LAST_LOGS_SYNC);
    const lastLogsSyncAt = lastLogsRaw ? Number(lastLogsRaw) : 0;
    const logsQuery =
      lastLogsSyncAt > 0
        ? query(logsRef, where('updatedAt', '>', lastLogsSyncAt))
        : logsRef;

    const logsSnap = await getDocs(logsQuery);
    let maxLogUpdatedAt = lastLogsSyncAt;
    const cloudLogs: CloudCompletionLogRecord[] = [];

    logsSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : 0;
      if (updatedAt > maxLogUpdatedAt) {
        maxLogUpdatedAt = updatedAt;
      }
      const status: CompletionStatus =
        data.status === 'missed' ? 'missed' : 'done';
      cloudLogs.push({
        id: typeof data.id === 'string' ? data.id : docSnap.id,
        reminderId: typeof data.reminderId === 'string' ? data.reminderId : '',
        dateKey: typeof data.dateKey === 'string' ? data.dateKey : '',
        status,
        completedAt:
          typeof data.completedAt === 'number' ? data.completedAt : null,
        updatedAt,
        deleted: data.deleted === true,
      });
    });

    const logsChanged = await upsertCompletionLogsFromCloud(cloudLogs);
    downloadedCount += cloudLogs.length;

    if (maxLogUpdatedAt > lastLogsSyncAt) {
      await setSyncMeta(META_LAST_LOGS_SYNC, String(maxLogUpdatedAt));
    }

    if (remMerge.changed) {
      for (const oldNotifId of remMerge.deletedNotificationIds) {
        await cancelReminderNotification(oldNotifId);
      }
      const latestReminders = await listActiveReminders();
      await syncAllScheduledNotifications(latestReminders);
    }

    const totalChanges = uploadedCount + downloadedCount;
    return {
      ok: true,
      offline: false,
      changed: remMerge.changed || logsChanged,
      uploadedCount,
      downloadedCount,
      message:
        totalChanges === 0
          ? 'Synced · up to date'
          : `Synced (${uploadedCount}↑ ${downloadedCount}↓)`,
    };
  } catch (err) {
    if (isNetworkOrOfflineError(err)) {
      return {
        ok: false,
        offline: true,
        changed: false,
        uploadedCount: 0,
        downloadedCount: 0,
        message: 'Offline · saved on phone',
      };
    }
    return {
      ok: false,
      offline: false,
      changed: false,
      uploadedCount: 0,
      downloadedCount: 0,
      message: 'Sync paused · saved on phone',
    };
  }
}

export function syncWithCloud(uid: string): Promise<SyncResult> {
  if (currentSyncPromise) return currentSyncPromise;
  currentSyncPromise = runDeltaSync(uid).finally(() => {
    currentSyncPromise = null;
  });
  return currentSyncPromise;
}
