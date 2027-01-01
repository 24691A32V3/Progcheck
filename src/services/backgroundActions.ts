import * as TaskManager from 'expo-task-manager';
import * as Notifications from 'expo-notifications';
import { setReminderDoneForDate } from '../db/database';
import { toDateKey } from '../utils/date';
import {
  ACTION_MARK_DONE,
  ACTION_SNOOZE_10M,
  scheduleSnoozeNotification,
} from './notifications';

export const BACKGROUND_NOTIFICATION_TASK = 'PROGCHECK_BACKGROUND_NOTIFICATION_TASK';

interface ActionData {
  reminderId?: string;
  title?: string;
  note?: string;
  isTest?: boolean;
}

/**
 * Extracts custom payload from BOTH `content.data` (mapped JS shape)
 * and `content.dataString` (raw Android Bundle shape from NotificationSerializer.java).
 */
export function extractNotificationPayload(content: unknown): ActionData {
  if (!content || typeof content !== 'object') return {};
  const c = content as { data?: unknown; dataString?: unknown };

  if (c.data && typeof c.data === 'object' && Object.keys(c.data as object).length > 0) {
    return c.data as ActionData;
  }

  if (typeof c.dataString === 'string' && c.dataString.length > 0) {
    try {
      const parsed = JSON.parse(c.dataString);
      if (parsed && typeof parsed === 'object') {
        return parsed as ActionData;
      }
    } catch {
      return {};
    }
  }

  return {};
}

/**
 * Handles "Mark Done" and "Snooze 10m" notification buttons SILENTLY in the background
 * on Android — without jumping into or opening Progcheck!
 */
TaskManager.defineTask<Notifications.NotificationTaskPayload>(
  BACKGROUND_NOTIFICATION_TASK,
  async ({ data, error }) => {
    if (error || !data || !('actionIdentifier' in data)) {
      return Notifications.BackgroundNotificationTaskResult.NoData;
    }

    const actionId = data.actionIdentifier;
    if (actionId !== ACTION_MARK_DONE && actionId !== ACTION_SNOOZE_10M) {
      return Notifications.BackgroundNotificationTaskResult.NoData;
    }

    const notifId = data.notification?.request?.identifier;
    const content = data.notification?.request?.content;
    const payload = extractNotificationPayload(content);
    const fallbackTitle =
      typeof content?.title === 'string' ? content.title : 'Reminder';

    // Always dismiss the tapped notification right away
    try {
      if (notifId) {
        await Notifications.dismissNotificationAsync(notifId);
      }
    } catch {
      // Already dismissed
    }

    if (payload.isTest) {
      if (actionId === ACTION_SNOOZE_10M) {
        try {
          await scheduleSnoozeNotification(
            'test',
            'Progcheck Test',
            'Silent snooze worked!'
          );
        } catch {
          return Notifications.BackgroundNotificationTaskResult.Failed;
        }
      }
      return Notifications.BackgroundNotificationTaskResult.NewData;
    }

    if (!payload.reminderId) {
      return Notifications.BackgroundNotificationTaskResult.NoData;
    }

    if (actionId === ACTION_MARK_DONE) {
      try {
        await setReminderDoneForDate(
          payload.reminderId,
          toDateKey(new Date()),
          true
        );
        return Notifications.BackgroundNotificationTaskResult.NewData;
      } catch {
        return Notifications.BackgroundNotificationTaskResult.Failed;
      }
    }

    if (actionId === ACTION_SNOOZE_10M) {
      try {
        await scheduleSnoozeNotification(
          payload.reminderId,
          payload.title ?? fallbackTitle,
          payload.note ?? ''
        );
        return Notifications.BackgroundNotificationTaskResult.NewData;
      } catch {
        return Notifications.BackgroundNotificationTaskResult.Failed;
      }
    }

    return Notifications.BackgroundNotificationTaskResult.NoData;
  }
);

// Register immediately at module load (safe no-op inside Expo Go)
void Notifications.registerTaskAsync(BACKGROUND_NOTIFICATION_TASK).catch(() => {
  // Ignored in restricted hosts like Expo Go
});
