import * as SQLite from 'expo-sqlite';
import {
  CompletionLog,
  CompletionStatus,
  Reminder,
  ReminderDraft,
  RepeatType,
} from '../types/reminder';
import { generateId } from '../utils/date';

const DB_NAME = 'daily_reminders.db';

interface ReminderRow {
  id: string;
  title: string;
  note: string | null;
  scheduled_date: string;
  hour: number;
  minute: number;
  repeat_type: string;
  weekday: number | null;
  enabled: number | null;
  notification_id: string | null;
  created_at: number;
  updated_at: number;
  deleted: number;
  dirty: number;
}

interface CompletionLogRow {
  id: string;
  reminder_id: string;
  date_key: string;
  status: string;
  completed_at: number | null;
  updated_at: number;
  deleted: number;
  dirty: number;
}

interface CompletionReminderIdRow {
  reminder_id: string;
}

interface MetaRow {
  value: string;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function mapRowToReminder(row: ReminderRow): Reminder {
  const repeatType: RepeatType =
    row.repeat_type === 'daily' ||
    row.repeat_type === 'mon_fri' ||
    row.repeat_type === 'weekdays' ||
    row.repeat_type === 'weekly'
      ? row.repeat_type
      : 'none';

  return {
    id: row.id,
    title: row.title,
    note: row.note ?? '',
    scheduledDate: row.scheduled_date,
    hour: row.hour,
    minute: row.minute,
    repeatType,
    weekday: row.weekday,
    enabled: row.enabled !== 0,
    notificationId: row.notification_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deleted: row.deleted === 1,
    dirty: row.dirty === 1,
  };
}

function mapRowToLog(row: CompletionLogRow): CompletionLog {
  const status: CompletionStatus = row.status === 'missed' ? 'missed' : 'done';
  return {
    id: row.id,
    reminderId: row.reminder_id,
    dateKey: row.date_key,
    status,
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
    deleted: row.deleted === 1,
    dirty: row.dirty === 1,
  };
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;

        CREATE TABLE IF NOT EXISTS reminders (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          note TEXT NOT NULL DEFAULT '',
          scheduled_date TEXT NOT NULL,
          hour INTEGER NOT NULL,
          minute INTEGER NOT NULL,
          repeat_type TEXT NOT NULL DEFAULT 'none',
          weekday INTEGER,
          enabled INTEGER NOT NULL DEFAULT 1,
          notification_id TEXT,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          dirty INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS completion_logs (
          id TEXT PRIMARY KEY NOT NULL,
          reminder_id TEXT NOT NULL,
          date_key TEXT NOT NULL,
          status TEXT NOT NULL,
          completed_at INTEGER,
          updated_at INTEGER NOT NULL,
          deleted INTEGER NOT NULL DEFAULT 0,
          dirty INTEGER NOT NULL DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS sync_meta (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );

        CREATE INDEX IF NOT EXISTS idx_reminders_deleted_time
          ON reminders (deleted, hour, minute);

        CREATE INDEX IF NOT EXISTS idx_logs_date_key
          ON completion_logs (date_key);
      `);
      // Safe migrations for existing installs
      try {
        await db.execAsync(
          'ALTER TABLE reminders ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;'
        );
      } catch {
        // Already exists
      }
      try {
        await db.execAsync(
          "ALTER TABLE reminders ADD COLUMN note TEXT NOT NULL DEFAULT '';"
        );
      } catch {
        // Already exists
      }
      return db;
    })();
  }
  return dbPromise;
}

/** Returns all active (non-deleted) reminders sorted by time of day */
export async function listActiveReminders(): Promise<Reminder[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ReminderRow>(
    `SELECT * FROM reminders
     WHERE deleted = 0
     ORDER BY hour ASC, minute ASC, created_at ASC`
  );
  return rows.map(mapRowToReminder);
}

export async function createReminder(draft: ReminderDraft): Promise<Reminder> {
  const db = await getDatabase();
  const now = Date.now();
  const id = generateId('rem');
  const title = draft.title.trim();
  const note = (draft.note ?? '').trim();

  await db.runAsync(
    `INSERT INTO reminders (
      id, title, note, scheduled_date, hour, minute, repeat_type, weekday, enabled,
      notification_id, created_at, updated_at, deleted, dirty
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NULL, ?, ?, 0, 1)`,
    [
      id,
      title,
      note,
      draft.scheduledDate,
      draft.hour,
      draft.minute,
      draft.repeatType,
      draft.repeatType === 'weekly' ? draft.weekday : null,
      now,
      now,
    ]
  );

  return {
    id,
    title,
    note,
    scheduledDate: draft.scheduledDate,
    hour: draft.hour,
    minute: draft.minute,
    repeatType: draft.repeatType,
    weekday: draft.repeatType === 'weekly' ? draft.weekday : null,
    enabled: true,
    notificationId: null,
    createdAt: now,
    updatedAt: now,
    deleted: false,
    dirty: true,
  };
}

export async function updateReminder(
  id: string,
  draft: ReminderDraft
): Promise<Reminder | null> {
  const db = await getDatabase();
  const now = Date.now();
  const title = draft.title.trim();
  const note = (draft.note ?? '').trim();

  await db.runAsync(
    `UPDATE reminders
     SET title = ?,
         note = ?,
         scheduled_date = ?,
         hour = ?,
         minute = ?,
         repeat_type = ?,
         weekday = ?,
         updated_at = ?,
         dirty = 1
     WHERE id = ?`,
    [
      title,
      note,
      draft.scheduledDate,
      draft.hour,
      draft.minute,
      draft.repeatType,
      draft.repeatType === 'weekly' ? draft.weekday : null,
      now,
      id,
    ]
  );

  const row = await db.getFirstAsync<ReminderRow>(
    'SELECT * FROM reminders WHERE id = ?',
    [id]
  );
  return row ? mapRowToReminder(row) : null;
}

/** Updates only the local OS notification ID (does not mark dirty for cloud sync) */
export async function updateReminderNotificationId(
  id: string,
  notificationId: string | null
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE reminders SET notification_id = ? WHERE id = ?',
    [notificationId, id]
  );
}

/** Turns a reminder ON or OFF (alarm-style pause without deleting) */
export async function setReminderEnabled(
  id: string,
  enabled: boolean
): Promise<Reminder | null> {
  const db = await getDatabase();
  const now = Date.now();
  await db.runAsync(
    `UPDATE reminders
     SET enabled = ?,
         notification_id = CASE WHEN ? = 0 THEN NULL ELSE notification_id END,
         updated_at = ?,
         dirty = 1
     WHERE id = ?`,
    [enabled ? 1 : 0, enabled ? 1 : 0, now, id]
  );

  const row = await db.getFirstAsync<ReminderRow>(
    'SELECT * FROM reminders WHERE id = ?',
    [id]
  );
  return row ? mapRowToReminder(row) : null;
}

/** Soft-deletes a reminder so Firebase sync can propagate deletions to other phones */
export async function softDeleteReminder(id: string): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();

  await db.runAsync(
    `UPDATE reminders
     SET deleted = 1,
         notification_id = NULL,
         updated_at = ?,
         dirty = 1
     WHERE id = ?`,
    [now, id]
  );
}

/** Returns reminder IDs marked "done" on the given YYYY-MM-DD local date */
export async function listDoneReminderIdsForDate(
  dateKey: string
): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CompletionReminderIdRow>(
    `SELECT reminder_id FROM completion_logs
     WHERE date_key = ? AND status = 'done' AND deleted = 0`,
    [dateKey]
  );
  return new Set(rows.map((r) => r.reminder_id));
}

/** Returns all active completion logs within a date range (inclusive) */
export async function listDoneLogsInRange(
  startDateKey: string,
  endDateKey: string
): Promise<CompletionLog[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CompletionLogRow>(
    `SELECT * FROM completion_logs
     WHERE date_key >= ? AND date_key <= ? AND status = 'done' AND deleted = 0`,
    [startDateKey, endDateKey]
  );
  return rows.map(mapRowToLog);
}

/** Marks or unmarks a reminder as done for a specific local YYYY-MM-DD date */
export async function setReminderDoneForDate(
  reminderId: string,
  dateKey: string,
  done: boolean
): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();
  const logId = `${reminderId}_${dateKey}`;

  if (done) {
    await db.runAsync(
      `INSERT INTO completion_logs (
        id, reminder_id, date_key, status, completed_at, updated_at, deleted, dirty
      ) VALUES (?, ?, ?, 'done', ?, ?, 0, 1)
      ON CONFLICT(id) DO UPDATE SET
        status = 'done',
        completed_at = excluded.completed_at,
        updated_at = excluded.updated_at,
        deleted = 0,
        dirty = 1`,
      [logId, reminderId, dateKey, now, now]
    );
  } else {
    await db.runAsync(
      `UPDATE completion_logs
       SET deleted = 1,
           completed_at = NULL,
           updated_at = ?,
           dirty = 1
       WHERE id = ?`,
      [now, logId]
    );
  }
}

// ============================================================
// Delta Sync Helpers
// ============================================================

export async function getSyncMeta(key: string): Promise<string | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<MetaRow>(
    'SELECT value FROM sync_meta WHERE key = ?',
    [key]
  );
  return row ? row.value : null;
}

export async function setSyncMeta(key: string, value: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO sync_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function listDirtyReminders(): Promise<Reminder[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<ReminderRow>(
    'SELECT * FROM reminders WHERE dirty = 1'
  );
  return rows.map(mapRowToReminder);
}

export async function listDirtyCompletionLogs(): Promise<CompletionLog[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<CompletionLogRow>(
    'SELECT * FROM completion_logs WHERE dirty = 1'
  );
  return rows.map(mapRowToLog);
}

export async function markRemindersSynced(
  items: { id: string; updatedAt: number }[]
): Promise<void> {
  if (items.length === 0) return;
  const db = await getDatabase();
  for (const item of items) {
    await db.runAsync(
      'UPDATE reminders SET dirty = 0 WHERE id = ? AND updated_at = ?',
      [item.id, item.updatedAt]
    );
  }
}

export async function markCompletionLogsSynced(
  items: { id: string; updatedAt: number }[]
): Promise<void> {
  if (items.length === 0) return;
  const db = await getDatabase();
  for (const item of items) {
    await db.runAsync(
      'UPDATE completion_logs SET dirty = 0 WHERE id = ? AND updated_at = ?',
      [item.id, item.updatedAt]
    );
  }
}

export interface CloudReminderRecord {
  id: string;
  title: string;
  note: string;
  scheduledDate: string;
  hour: number;
  minute: number;
  repeatType: RepeatType;
  weekday: number | null;
  enabled: boolean;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
}

export interface CloudCompletionLogRecord {
  id: string;
  reminderId: string;
  dateKey: string;
  status: CompletionStatus;
  completedAt: number | null;
  updatedAt: number;
  deleted: boolean;
}

export async function upsertRemindersFromCloud(
  records: CloudReminderRecord[]
): Promise<{ changed: boolean; deletedNotificationIds: string[] }> {
  if (records.length === 0) {
    return { changed: false, deletedNotificationIds: [] };
  }
  const db = await getDatabase();
  let changed = false;
  const deletedNotificationIds: string[] = [];

  for (const rec of records) {
    const existing = await db.getFirstAsync<ReminderRow>(
      'SELECT * FROM reminders WHERE id = ?',
      [rec.id]
    );

    if (existing && existing.updated_at >= rec.updatedAt) {
      continue;
    }

    if (existing?.notification_id) {
      deletedNotificationIds.push(existing.notification_id);
    }

    await db.runAsync(
      `INSERT INTO reminders (
        id, title, note, scheduled_date, hour, minute, repeat_type, weekday, enabled,
        notification_id, created_at, updated_at, deleted, dirty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        note = excluded.note,
        scheduled_date = excluded.scheduled_date,
        hour = excluded.hour,
        minute = excluded.minute,
        repeat_type = excluded.repeat_type,
        weekday = excluded.weekday,
        enabled = excluded.enabled,
        notification_id = NULL,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted,
        dirty = 0`,
      [
        rec.id,
        rec.title,
        rec.note,
        rec.scheduledDate,
        rec.hour,
        rec.minute,
        rec.repeatType,
        rec.repeatType === 'weekly' ? rec.weekday : null,
        rec.enabled ? 1 : 0,
        rec.createdAt,
        rec.updatedAt,
        rec.deleted ? 1 : 0,
      ]
    );
    changed = true;
  }

  return { changed, deletedNotificationIds };
}

export async function upsertCompletionLogsFromCloud(
  records: CloudCompletionLogRecord[]
): Promise<boolean> {
  if (records.length === 0) return false;
  const db = await getDatabase();
  let changed = false;

  for (const rec of records) {
    const existing = await db.getFirstAsync<CompletionLogRow>(
      'SELECT * FROM completion_logs WHERE id = ?',
      [rec.id]
    );

    if (existing && existing.updated_at >= rec.updatedAt) {
      continue;
    }

    await db.runAsync(
      `INSERT INTO completion_logs (
        id, reminder_id, date_key, status, completed_at, updated_at, deleted, dirty
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 0)
      ON CONFLICT(id) DO UPDATE SET
        reminder_id = excluded.reminder_id,
        date_key = excluded.date_key,
        status = excluded.status,
        completed_at = excluded.completed_at,
        updated_at = excluded.updated_at,
        deleted = excluded.deleted,
        dirty = 0`,
      [
        rec.id,
        rec.reminderId,
        rec.dateKey,
        rec.status,
        rec.completedAt,
        rec.updatedAt,
        rec.deleted ? 1 : 0,
      ]
    );
    changed = true;
  }

  return changed;
}

export async function clearLocalUserData(): Promise<void> {
  const db = await getDatabase();
  await db.execAsync(`
    DELETE FROM reminders;
    DELETE FROM completion_logs;
    DELETE FROM sync_meta WHERE key != 'theme_mode' AND key != 'device_id';
  `);
}
