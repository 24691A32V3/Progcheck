import { Reminder, RepeatType } from '../types/reminder';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function pad2(value: number): string {
  return value.toString().padStart(2, '0');
}

/** Returns local YYYY-MM-DD string from a Date object */
export function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Parses YYYY-MM-DD string into a local Date object at midnight */
export function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, (month || 1) - 1, day || 1);
}

/** Formats hour (0-23) and minute (0-59) as 12-hour time like "7:30 AM" */
export function formatTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad2(minute)} ${period}`;
}

/** Formats YYYY-MM-DD into a friendly label like "Today", "Tomorrow", or "Wed, Dec 30" */
export function formatDateLabel(dateKey: string): string {
  const todayKey = toDateKey(new Date());
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowKey = toDateKey(tomorrow);

  if (dateKey === todayKey) return 'Today';
  if (dateKey === tomorrowKey) return 'Tomorrow';

  const date = parseDateKey(dateKey);
  return `${WEEKDAY_NAMES[date.getDay()]}, ${MONTH_NAMES[date.getMonth()]} ${date.getDate()}`;
}

/** Formats a repeat label for cards */
export function formatRepeatLabel(
  repeatType: RepeatType,
  weekday: number | null,
  scheduledDate: string
): string {
  if (repeatType === 'daily') return 'Every day';
  if (repeatType === 'mon_fri') return 'Mon – Fri';
  if (repeatType === 'weekdays') return 'Mon – Sat';
  if (repeatType === 'weekly') {
    const dayIndex = weekday ?? parseDateKey(scheduledDate).getDay();
    return `Every ${WEEKDAY_NAMES[dayIndex]}`;
  }
  return formatDateLabel(scheduledDate);
}

/** Generates a collision-resistant local ID without extra packages */
export function generateId(prefix = 'rem'): string {
  const time = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${time}_${rand}`;
}

/** Returns a default Date rounded up to the next 5 minutes */
export function getDefaultReminderDate(): Date {
  const date = new Date();
  date.setSeconds(0, 0);
  const nextFive = Math.ceil((date.getMinutes() + 1) / 5) * 5;
  date.setMinutes(nextFive);
  return date;
}

export function getWeekdayName(weekday: number): string {
  return WEEKDAY_NAMES[weekday] ?? 'Day';
}

/** Returns true if a reminder is scheduled for the given local YYYY-MM-DD date */
export function isReminderDueOnDate(reminder: Reminder, dateKey: string): boolean {
  if (reminder.repeatType === 'daily') {
    return dateKey >= reminder.scheduledDate;
  }
  if (reminder.repeatType === 'mon_fri') {
    const day = parseDateKey(dateKey).getDay();
    return dateKey >= reminder.scheduledDate && day >= 1 && day <= 5;
  }
  if (reminder.repeatType === 'weekdays') {
    // Mon-Sat (excludes Sunday, where getDay() === 0)
    return dateKey >= reminder.scheduledDate && parseDateKey(dateKey).getDay() !== 0;
  }
  if (reminder.repeatType === 'weekly') {
    if (dateKey < reminder.scheduledDate) return false;
    const targetDay = parseDateKey(dateKey).getDay();
    const reminderDay = reminder.weekday ?? parseDateKey(reminder.scheduledDate).getDay();
    return targetDay === reminderDay;
  }
  return reminder.scheduledDate === dateKey;
}

/** Builds a Date object for a one-time reminder's exact local trigger time */
export function getReminderTriggerDate(reminder: Reminder): Date {
  const date = parseDateKey(reminder.scheduledDate);
  date.setHours(reminder.hour, reminder.minute, 0, 0);
  return date;
}
