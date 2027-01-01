import { CompletionLog, Reminder } from '../types/reminder';
import {
  formatDateLabel,
  formatTime,
  getWeekdayName,
  isReminderDueOnDate,
  parseDateKey,
  toDateKey,
} from './date';

export const MISSED_GRACE_MINUTES = 15;
const GRACE_MS = MISSED_GRACE_MINUTES * 60 * 1000;

export interface MissedItem {
  key: string;
  reminder: Reminder;
  dateKey: string;
  dateLabel: string;
  timeLabel: string;
  scheduledMs: number;
}

export interface DayProgress {
  dateKey: string;
  dayShort: string;
  dayNum: number;
  isToday: boolean;
  isFuture: boolean;
  completed: number;
  missed: number;
  upcoming: number;
  percent: number | null;
}

export interface WeeklyProgressSummary {
  weekRangeLabel: string;
  days: DayProgress[];
  totalCompleted: number;
  totalMissed: number;
  totalUpcoming: number;
  weekPercent: number;
}

export interface StreakInfo {
  currentStreak: number;
  bestStreak: number;
}

function getScheduledMs(dateKey: string, hour: number, minute: number): number {
  const date = parseDateKey(dateKey);
  date.setHours(hour, minute, 0, 0);
  return date.getTime();
}

function wasCreatedAfterGracePeriod(
  reminder: Reminder,
  dateKey: string,
  scheduledMs: number
): boolean {
  const createdDateKey = toDateKey(new Date(reminder.createdAt));
  return createdDateKey === dateKey && reminder.createdAt > scheduledMs + GRACE_MS;
}

/** Groups active 'done' logs into a map: dateKey -> Set<reminderId> */
export function buildDoneMap(logs: CompletionLog[]): Map<string, Set<string>> {
  const map = new Map<string, Set<string>>();
  for (const log of logs) {
    if (log.deleted || log.status !== 'done') continue;
    let set = map.get(log.dateKey);
    if (!set) {
      set = new Set<string>();
      map.set(log.dateKey, set);
    }
    set.add(log.reminderId);
  }
  return map;
}

/** Returns local YYYY-MM-DD keys for the 7 days of the current week (Mon -> Sun) */
export function getCurrentWeekDateKeys(now: Date = new Date()): string[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - dayOffset);

  const keys: string[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    keys.push(toDateKey(d));
  }
  return keys;
}

/** Returns local YYYY-MM-DD keys for today and the past N-1 days */
export function getRecentDateKeys(days = 7, now: Date = new Date()): string[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const keys: string[] = [];
  for (let i = 0; i < days; i += 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    keys.push(toDateKey(d));
  }
  return keys;
}

/** Computes all missed reminders from the past 7 days using the 15-minute grace period */
export function computeMissedReminders(
  reminders: Reminder[],
  doneMap: Map<string, Set<string>>,
  nowMs: number = Date.now()
): MissedItem[] {
  const dateKeys = getRecentDateKeys(7, new Date(nowMs));
  const missed: MissedItem[] = [];

  for (const dateKey of dateKeys) {
    const doneSet = doneMap.get(dateKey);

    for (const reminder of reminders) {
      if (reminder.deleted || !reminder.enabled) continue;
      if (!isReminderDueOnDate(reminder, dateKey)) continue;
      if (doneSet?.has(reminder.id)) continue;

      const scheduledMs = getScheduledMs(dateKey, reminder.hour, reminder.minute);
      if (nowMs < scheduledMs + GRACE_MS) continue;
      if (wasCreatedAfterGracePeriod(reminder, dateKey, scheduledMs)) continue;

      missed.push({
        key: `${reminder.id}_${dateKey}`,
        reminder,
        dateKey,
        dateLabel: formatDateLabel(dateKey),
        timeLabel: formatTime(reminder.hour, reminder.minute),
        scheduledMs,
      });
    }
  }

  missed.sort((a, b) => b.scheduledMs - a.scheduledMs);
  return missed;
}

/** Computes Mon-Sun daily completed/missed counts and overall weekly percentage */
export function computeWeeklyProgress(
  reminders: Reminder[],
  doneMap: Map<string, Set<string>>,
  now: Date = new Date()
): WeeklyProgressSummary {
  const nowMs = now.getTime();
  const todayKey = toDateKey(now);
  const weekKeys = getCurrentWeekDateKeys(now);

  let totalCompleted = 0;
  let totalMissed = 0;
  let totalUpcoming = 0;

  const days: DayProgress[] = weekKeys.map((dateKey) => {
    const dateObj = parseDateKey(dateKey);
    const doneSet = doneMap.get(dateKey);
    const isToday = dateKey === todayKey;
    const isFuture = dateKey > todayKey;

    let completed = 0;
    let missed = 0;
    let upcoming = 0;

    for (const reminder of reminders) {
      if (reminder.deleted || !reminder.enabled) continue;
      if (!isReminderDueOnDate(reminder, dateKey)) continue;

      const scheduledMs = getScheduledMs(dateKey, reminder.hour, reminder.minute);

      if (doneSet?.has(reminder.id)) {
        completed += 1;
      } else if (nowMs >= scheduledMs + GRACE_MS) {
        if (!wasCreatedAfterGracePeriod(reminder, dateKey, scheduledMs)) {
          missed += 1;
        }
      } else {
        upcoming += 1;
      }
    }

    totalCompleted += completed;
    totalMissed += missed;
    totalUpcoming += upcoming;

    const evaluated = completed + missed;
    const percent =
      evaluated > 0 ? Math.round((completed / evaluated) * 100) : null;

    return {
      dateKey,
      dayShort: getWeekdayName(dateObj.getDay()),
      dayNum: dateObj.getDate(),
      isToday,
      isFuture,
      completed,
      missed,
      upcoming,
      percent,
    };
  });

  const weekEvaluated = totalCompleted + totalMissed;
  const weekPercent =
    weekEvaluated > 0 ? Math.round((totalCompleted / weekEvaluated) * 100) : 0;

  const monthNames = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];
  const first = parseDateKey(weekKeys[0]);
  const last = parseDateKey(weekKeys[6]);
  const weekRangeLabel = `${monthNames[first.getMonth()]} ${first.getDate()} – ${
    monthNames[last.getMonth()]
  } ${last.getDate()}`;

  return {
    weekRangeLabel,
    days,
    totalCompleted,
    totalMissed,
    totalUpcoming,
    weekPercent,
  };
}

/**
 * Computes consecutive streak of days with zero missed reminders (and at least 1 completed).
 * Uses up to the past 60 days. Today stays neutral if still in progress with zero misses.
 */
export function computeStreaks(
  reminders: Reminder[],
  doneMap: Map<string, Set<string>>,
  now: Date = new Date()
): StreakInfo {
  const nowMs = now.getTime();
  const keys = getRecentDateKeys(60, now); // [today, yesterday, ...]

  const dayStates = keys.map((dateKey, idx) => {
    const doneSet = doneMap.get(dateKey);
    let completed = 0;
    let missed = 0;
    for (const reminder of reminders) {
      if (reminder.deleted || !reminder.enabled) continue;
      if (!isReminderDueOnDate(reminder, dateKey)) continue;
      const scheduledMs = getScheduledMs(dateKey, reminder.hour, reminder.minute);
      if (doneSet?.has(reminder.id)) {
        completed += 1;
      } else if (nowMs >= scheduledMs + GRACE_MS) {
        if (!wasCreatedAfterGracePeriod(reminder, dateKey, scheduledMs)) {
          missed += 1;
        }
      }
    }
    return { isToday: idx === 0, completed, missed };
  });

  // Current streak
  let currentStreak = 0;
  for (const d of dayStates) {
    if (d.isToday) {
      if (d.missed === 0 && d.completed > 0) {
        currentStreak += 1;
      } else if (d.missed > 0) {
        break;
      }
      // If today has 0 completed and 0 missed so far, keep checking yesterday!
      continue;
    }
    if (d.completed > 0 && d.missed === 0) {
      currentStreak += 1;
    } else if (d.completed === 0 && d.missed === 0) {
      // No active reminders due that day — stop streak only if nothing done
      break;
    } else {
      break;
    }
  }

  // Best streak over the window (oldest -> newest)
  let bestStreak = 0;
  let running = 0;
  for (let i = dayStates.length - 1; i >= 0; i -= 1) {
    const d = dayStates[i];
    if (d.completed > 0 && d.missed === 0) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else if (d.missed > 0 || (d.completed === 0 && !d.isToday)) {
      running = 0;
    }
  }

  return { currentStreak, bestStreak };
}
