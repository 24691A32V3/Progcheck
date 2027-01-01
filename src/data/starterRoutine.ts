import { ReminderDraft } from '../types/reminder';
import { toDateKey } from '../utils/date';

/**
 * Your personal starter routine (10 reminders):
 * - Mon–Sat only (4 reminders): Wake up, College (Morning & Afternoon), Free time (Writing records)
 * - Every day incl. Sunday (6 reminders): Breakfast, Lunch, Dinner, Learning (Go to room), Coding, Sleep
 *
 * Every reminder is fully editable/deletable, and you can add as many more as you want.
 */
export function buildStarterRoutine(): ReminderDraft[] {
  const todayKey = toDateKey(new Date());

  const monFri = (title: string, hour: number, minute: number): ReminderDraft => ({
    title,
    scheduledDate: todayKey,
    hour,
    minute,
    repeatType: 'mon_fri',
    weekday: null,
  });

  const monSat = (title: string, hour: number, minute: number): ReminderDraft => ({
    title,
    scheduledDate: todayKey,
    hour,
    minute,
    repeatType: 'weekdays',
    weekday: null,
  });

  const everyDay = (title: string, hour: number, minute: number): ReminderDraft => ({
    title,
    scheduledDate: todayKey,
    hour,
    minute,
    repeatType: 'daily',
    weekday: null,
  });

  return [
    monSat('Wake up', 5, 30),
    everyDay('Breakfast', 8, 40),
    monSat('College (Morning)', 9, 10),
    everyDay('Lunch', 12, 30),
    monFri('College (Afternoon)', 13, 10),
    monSat('Free time (Writing records)', 18, 0),
    everyDay('Dinner', 19, 30),
    everyDay('Learning (Go to room)', 20, 30),
    everyDay('Coding', 21, 0),
    everyDay('Sleep', 23, 0),
  ];
}
