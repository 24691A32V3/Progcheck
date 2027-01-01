import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Reminder } from '../types/reminder';
import { getReminderTriggerDate, parseDateKey } from '../utils/date';
import { updateReminderNotificationId } from '../db/database';

// New channel ID so Android picks up the custom Progcheck crystal chime sound
export const REMINDER_CHANNEL_ID = 'progcheck-alerts-v2';
export const REMINDER_CATEGORY_ID = 'progcheck-reminder';
export const ACTION_MARK_DONE = 'mark_done';
export const ACTION_SNOOZE_10M = 'snooze_10m';
const CUSTOM_SOUND_FILE = 'progcheck_chime.wav';
const TEST_NOTIFICATION_ID = 'progcheck-test-alarm';

export interface NotificationHealth {
  notificationsGranted: boolean;
  exactAlarmGranted: boolean;
}

// Show banner, play custom chime, and vibrate even if app is open
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Registers the Mark Done & Snooze 10m action buttons inside each reminder notification */
export async function ensureNotificationActions(): Promise<void> {
  try {
    await Notifications.setNotificationCategoryAsync(REMINDER_CATEGORY_ID, [
      {
        identifier: ACTION_MARK_DONE,
        buttonTitle: 'Mark Done',
        // Handled silently in the background via expo-task-manager (does NOT open the app!)
        options: { opensAppToForeground: false },
      },
      {
        identifier: ACTION_SNOOZE_10M,
        buttonTitle: 'Snooze 10m',
        options: { opensAppToForeground: false },
      },
    ]);
  } catch {
    // Safe fallback if host environment restricts notification categories
  }
}

/** Creates the high-priority custom-chime + vibration channel (respects Mute/Vibrate/DND) */
export async function ensureNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;

  try {
    await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
      name: 'Progcheck Alerts',
      description: 'Distinctive Progcheck chime and double-pulse vibration',
      importance: Notifications.AndroidImportance.MAX,
      sound: CUSTOM_SOUND_FILE,
      enableVibrate: true,
      vibrationPattern: [0, 350, 120, 350],
      bypassDnd: false,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  } catch {
    // Fallback for Expo Go (which does not bundle custom sound files)
    try {
      await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
        name: 'Progcheck Alerts',
        description: 'Short chime and vibration alerts for your reminders',
        importance: Notifications.AndroidImportance.MAX,
        enableVibrate: true,
        vibrationPattern: [0, 350, 120, 350],
        bypassDnd: false,
      });
    } catch {
      // Safe no-op in restricted Expo Go host
    }
  }
}

export async function getNotificationHealth(): Promise<NotificationHealth> {
  try {
    const perms = await Notifications.getPermissionsAsync();
    let exactAlarmGranted = true;

    if (Platform.OS === 'android') {
      try {
        const exact = await Notifications.getExactAlarmPermissionsAsync();
        exactAlarmGranted = exact.granted;
      } catch {
        exactAlarmGranted = true;
      }
    }

    return {
      notificationsGranted: perms.granted,
      exactAlarmGranted,
    };
  } catch {
    return {
      notificationsGranted: false,
      exactAlarmGranted: false,
    };
  }
}

export async function requestNotificationPermissions(): Promise<NotificationHealth> {
  await ensureNotificationChannel();
  await ensureNotificationActions();

  const existing = await Notifications.getPermissionsAsync();
  let notificationsGranted = existing.granted;

  if (!notificationsGranted) {
    const requested = await Notifications.requestPermissionsAsync();
    notificationsGranted = requested.granted;
  }

  let exactAlarmGranted = true;
  if (Platform.OS === 'android') {
    try {
      const exact = await Notifications.getExactAlarmPermissionsAsync();
      exactAlarmGranted = exact.granted;
      if (!exactAlarmGranted && exact.canAskAgain) {
        const reqExact = await Notifications.requestExactAlarmPermissionsAsync();
        exactAlarmGranted = reqExact.granted;
      }
    } catch {
      exactAlarmGranted = true;
    }
  }

  return { notificationsGranted, exactAlarmGranted };
}

function splitNotificationIds(raw: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

export async function cancelReminderNotification(
  notificationId: string | null
): Promise<void> {
  const ids = splitNotificationIds(notificationId);
  for (const id of ids) {
    try {
      await Notifications.cancelScheduledNotificationAsync(id);
    } catch {
      // Already fired or cleared by OS reboot — safe to ignore
    }
  }
}

function buildTriggersForReminder(
  reminder: Reminder
): Notifications.SchedulableNotificationTriggerInput[] {
  if (reminder.repeatType === 'daily') {
    return [
      {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        channelId: REMINDER_CHANNEL_ID,
        hour: reminder.hour,
        minute: reminder.minute,
        delivery: 'alarmClock',
      },
    ];
  }

  if (reminder.repeatType === 'mon_fri') {
    return [2, 3, 4, 5, 6].map((weekday) => ({
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      channelId: REMINDER_CHANNEL_ID,
      weekday,
      hour: reminder.hour,
      minute: reminder.minute,
      delivery: 'alarmClock',
    }));
  }

  if (reminder.repeatType === 'weekdays') {
    return [2, 3, 4, 5, 6, 7].map((weekday) => ({
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      channelId: REMINDER_CHANNEL_ID,
      weekday,
      hour: reminder.hour,
      minute: reminder.minute,
      delivery: 'alarmClock',
    }));
  }

  if (reminder.repeatType === 'weekly') {
    const jsDay =
      reminder.weekday ?? parseDateKey(reminder.scheduledDate).getDay();
    const expoWeekday = jsDay + 1;
    return [
      {
        type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
        channelId: REMINDER_CHANNEL_ID,
        weekday: expoWeekday,
        hour: reminder.hour,
        minute: reminder.minute,
        delivery: 'alarmClock',
      },
    ];
  }

  const triggerDate = getReminderTriggerDate(reminder);
  if (triggerDate.getTime() <= Date.now() + 2000) {
    return [];
  }

  return [
    {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      channelId: REMINDER_CHANNEL_ID,
      date: triggerDate,
      delivery: 'alarmClock',
    },
  ];
}

export async function scheduleNotificationForReminder(
  reminder: Reminder
): Promise<string | null> {
  await ensureNotificationChannel();
  await ensureNotificationActions();
  await cancelReminderNotification(reminder.notificationId);

  if (reminder.deleted || !reminder.enabled) {
    await updateReminderNotificationId(reminder.id, null);
    return null;
  }

  const triggers = buildTriggersForReminder(reminder);
  if (triggers.length === 0) {
    await updateReminderNotificationId(reminder.id, null);
    return null;
  }

  const body = reminder.note
    ? reminder.note
    : 'Tap Mark Done or Snooze 10m below.';

  try {
    const scheduledIds: string[] = [];
    for (const trigger of triggers) {
      const id = await Notifications.scheduleNotificationAsync({
        content: {
          title: reminder.title,
          body,
          sound: CUSTOM_SOUND_FILE,
          autoDismiss: true,
          categoryIdentifier: REMINDER_CATEGORY_ID,
          data: {
            reminderId: reminder.id,
            title: reminder.title,
            note: reminder.note,
          },
        },
        trigger,
      });
      scheduledIds.push(id);
    }

    const joined = scheduledIds.join(',');
    await updateReminderNotificationId(reminder.id, joined);
    return joined;
  } catch {
    return null;
  }
}

/** Schedules a one-time 10-minute snooze notification using the same title & chime */
export async function scheduleSnoozeNotification(
  reminderId: string,
  title: string,
  note: string
): Promise<void> {
  await ensureNotificationChannel();
  await ensureNotificationActions();
  const snoozeDate = new Date(Date.now() + 10 * 60 * 1000);

  await Notifications.scheduleNotificationAsync({
    identifier: `snooze_${reminderId}`,
    content: {
      title: `${title} (Snoozed)`,
      body: note || 'Snoozed 10 minutes — tap Mark Done when finished.',
      sound: CUSTOM_SOUND_FILE,
      autoDismiss: true,
      categoryIdentifier: REMINDER_CATEGORY_ID,
      data: { reminderId, title, note, isSnooze: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      channelId: REMINDER_CHANNEL_ID,
      date: snoozeDate,
      delivery: 'alarmClock',
    },
  });
}

export async function syncAllScheduledNotifications(
  reminders: Reminder[]
): Promise<number> {
  try {
    await ensureNotificationChannel();
    await ensureNotificationActions();
    const health = await getNotificationHealth();
    if (!health.notificationsGranted) return 0;

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const scheduledIds = new Set(scheduled.map((item) => item.identifier));

    // Clean up any leftover stray test alarms from older builds
    for (const item of scheduled) {
      const isTest = item.content?.data?.isTest === true;
      if (isTest && item.identifier !== TEST_NOTIFICATION_ID) {
        await cancelReminderNotification(item.identifier);
        scheduledIds.delete(item.identifier);
      }
    }

    let rescheduledCount = 0;
    for (const reminder of reminders) {
      if (reminder.deleted || !reminder.enabled) {
        if (reminder.notificationId) {
          await cancelReminderNotification(reminder.notificationId);
          await updateReminderNotificationId(reminder.id, null);
        }
        continue;
      }

      const triggers = buildTriggersForReminder(reminder);
      if (triggers.length === 0) continue;

      const storedIds = splitNotificationIds(reminder.notificationId);
      const allStillScheduled =
        storedIds.length === triggers.length &&
        storedIds.every((id) => scheduledIds.has(id));

      if (!allStillScheduled) {
        const newId = await scheduleNotificationForReminder(reminder);
        if (newId) rescheduledCount += 1;
      }
    }

    return rescheduledCount;
  } catch {
    return 0;
  }
}

/** Schedules a single one-time test notification (replaces any previous test alarm) */
export async function scheduleTestNotification(
  secondsAhead = 120
): Promise<Date> {
  await ensureNotificationChannel();
  await ensureNotificationActions();
  await cancelReminderNotification(TEST_NOTIFICATION_ID);
  const targetDate = new Date(Date.now() + secondsAhead * 1000);

  await Notifications.scheduleNotificationAsync({
    identifier: TEST_NOTIFICATION_ID,
    content: {
      title: 'Progcheck Test',
      body: 'Custom chime & vibration are working!',
      sound: CUSTOM_SOUND_FILE,
      autoDismiss: true,
      categoryIdentifier: REMINDER_CATEGORY_ID,
      data: { isTest: true },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      channelId: REMINDER_CHANNEL_ID,
      date: targetDate,
      delivery: 'alarmClock',
    },
  });

  return targetDate;
}
