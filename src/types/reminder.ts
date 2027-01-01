export type RepeatType = 'none' | 'daily' | 'mon_fri' | 'weekdays' | 'weekly';

export interface Reminder {
  id: string;
  title: string;
  /** Optional 1-line note (e.g., "Bring lab record" or "Chapter 4 DBMS") */
  note: string;
  /** Local date string formatted as YYYY-MM-DD */
  scheduledDate: string;
  /** 0-23 */
  hour: number;
  /** 0-59 */
  minute: number;
  repeatType: RepeatType;
  /** 0 (Sunday) - 6 (Saturday), used when repeatType === 'weekly' */
  weekday: number | null;
  /** Alarm-style ON/OFF switch (when false, stays saved but won't ring or count as missed) */
  enabled: boolean;
  notificationId: string | null;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  dirty: boolean;
}

export interface ReminderDraft {
  title: string;
  note?: string;
  scheduledDate: string;
  hour: number;
  minute: number;
  repeatType: RepeatType;
  weekday: number | null;
}

export type CompletionStatus = 'done' | 'missed';

export interface CompletionLog {
  id: string;
  reminderId: string;
  /** Local date string formatted as YYYY-MM-DD */
  dateKey: string;
  status: CompletionStatus;
  completedAt: number | null;
  updatedAt: number;
  deleted: boolean;
  dirty: boolean;
}

export interface DeviceSession {
  id: string;
  name: string;
  osVersion: string;
  lastActiveAt: number;
  revoked: boolean;
  isCurrentDevice: boolean;
}
