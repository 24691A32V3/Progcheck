import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import type { User } from 'firebase/auth';
import { CompletionLog, Reminder, ReminderDraft } from './src/types/reminder';
import {
  createReminder,
  getSyncMeta,
  listActiveReminders,
  listDoneLogsInRange,
  setReminderDoneForDate,
  setReminderEnabled,
  setSyncMeta,
  softDeleteReminder,
  updateReminder,
} from './src/db/database';
import {
  ACTION_MARK_DONE,
  ACTION_SNOOZE_10M,
  cancelReminderNotification,
  getNotificationHealth,
  NotificationHealth,
  requestNotificationPermissions,
  scheduleNotificationForReminder,
  scheduleSnoozeNotification,
  scheduleTestNotification,
  syncAllScheduledNotifications,
} from './src/services/notifications';
import { signOutUser, subscribeToAuthState } from './src/services/firebase';
import { removeCurrentDeviceSession } from './src/services/devices';
import { syncWithCloud } from './src/services/sync';
import { extractNotificationPayload } from './src/services/backgroundActions';
import { buildStarterRoutine } from './src/data/starterRoutine';
import { formatTime, isReminderDueOnDate, toDateKey } from './src/utils/date';
import {
  buildDoneMap,
  computeMissedReminders,
  computeStreaks,
  computeWeeklyProgress,
  getCurrentWeekDateKeys,
  getRecentDateKeys,
  MissedItem,
} from './src/utils/stats';
import { ThemeMode, ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { AuthScreen } from './src/components/AuthScreen';
import { ReminderCard } from './src/components/ReminderCard';
import { ReminderModal } from './src/components/ReminderModal';
import { MissedScreen } from './src/components/MissedScreen';
import { ProgressScreen } from './src/components/ProgressScreen';
import { ProfileModal } from './src/components/ProfileModal';

type TabKey = 'reminders' | 'missed' | 'progress';
const META_THEME_MODE = 'theme_mode';

interface RemindersHomeProps {
  user: User;
}

function RemindersHome({ user }: RemindersHomeProps) {
  const { theme, isDark } = useTheme();
  const [activeTab, setActiveTab] = useState<TabKey>('reminders');
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [recentLogs, setRecentLogs] = useState<CompletionLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [addingRoutine, setAddingRoutine] = useState(false);
  const [syncStatus, setSyncStatus] = useState('Saved on phone');
  const [syncOffline, setSyncOffline] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [profileVisible, setProfileVisible] = useState(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [health, setHealth] = useState<NotificationHealth>({
    notificationsGranted: true,
    exactAlarmGranted: true,
  });

  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const todayKey = toDateKey(new Date(nowTick));

  useEffect(() => {
    const timer = setInterval(() => setNowTick(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const loadLocalData = useCallback(async (shouldSyncAlarms = false) => {
    try {
      setErrorMessage(null);
      const now = new Date();
      // Pull 60 days so Streak Counter, Missed (7d), and Weekly Progress are all accurate
      const streakKeys = getRecentDateKeys(60, now);
      const weekKeys = getCurrentWeekDateKeys(now);
      const startKey =
        streakKeys[streakKeys.length - 1] < weekKeys[0]
          ? streakKeys[streakKeys.length - 1]
          : weekKeys[0];
      const endKey = weekKeys[6] > streakKeys[0] ? weekKeys[6] : streakKeys[0];

      const [items, logs] = await Promise.all([
        listActiveReminders(),
        listDoneLogsInRange(startKey, endKey),
      ]);
      setReminders(items);
      setRecentLogs(logs);

      if (shouldSyncAlarms) {
        await syncAllScheduledNotifications(items);
      }
    } catch {
      setErrorMessage('Could not load saved reminders from this phone.');
    } finally {
      setLoading(false);
    }
  }, []);

  const performCloudSync = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setSyncing(true);
      setSyncStatus('Syncing...');
      const result = await syncWithCloud(user.uid);
      if (result.revoked) {
        if (showSpinner) setSyncing(false);
        Alert.alert(
          'Logged Out',
          'This phone was logged out from another device. Please sign in again if needed.'
        );
        await signOutUser();
        return;
      }
      setSyncStatus(result.message);
      setSyncOffline(result.offline);
      if (result.changed) {
        await loadLocalData(false);
      }
      if (showSpinner) setSyncing(false);
    },
    [user.uid, loadLocalData]
  );

  const scheduleBackgroundSync = useCallback(() => {
    if (syncTimerRef.current) {
      clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = setTimeout(() => {
      void performCloudSync(false);
    }, 600);
  }, [performCloudSync]);

  // Reload SQLite & sync whenever user returns to Progcheck (picks up silent notification Mark Done taps!)
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNowTick(Date.now());
        void loadLocalData(false);
        scheduleBackgroundSync();
      }
    });
    return () => sub.remove();
  }, [loadLocalData, scheduleBackgroundSync]);

  useEffect(() => {
    let active = true;
    (async () => {
      await loadLocalData(true);
      const currentHealth = await requestNotificationPermissions();
      if (active) setHealth(currentHealth);
      await performCloudSync(true);
    })();

    return () => {
      active = false;
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, [loadLocalData, performCloudSync]);

  const handledResponseIdsRef = useRef<Set<string>>(new Set());

  const processNotificationResponse = useCallback(
    async (response: Notifications.NotificationResponse) => {
      const actionId = response.actionIdentifier;
      if (actionId !== ACTION_MARK_DONE && actionId !== ACTION_SNOOZE_10M) {
        return;
      }

      const notifId = response.notification.request.identifier;
      const dedupeKey = `${notifId}_${actionId}_${response.notification.date}`;
      if (handledResponseIdsRef.current.has(dedupeKey)) return;
      handledResponseIdsRef.current.add(dedupeKey);

      const data = extractNotificationPayload(
        response.notification.request.content
      );

      try {
        await Notifications.dismissNotificationAsync(notifId);
      } catch {
        // Already dismissed
      }

      // Handle buttons tapped on the Test Notification cleanly too
      if (data?.isTest) {
        if (actionId === ACTION_MARK_DONE) {
          Alert.alert('Test Done!', 'Mark Done button is working perfectly.');
        } else if (actionId === ACTION_SNOOZE_10M) {
          try {
            await scheduleSnoozeNotification(
              'test',
              'Progcheck Test',
              'Snooze button is working!'
            );
            Alert.alert('Snoozed 10m!', 'Test alert will chime again in 10 minutes.');
          } catch {
            Alert.alert('Snooze Failed', 'Could not schedule snooze test.');
          }
        }
        return;
      }

      if (!data?.reminderId) return;

      if (actionId === ACTION_MARK_DONE) {
        const dateKey = toDateKey(new Date());
        try {
          await setReminderDoneForDate(data.reminderId, dateKey, true);
          await loadLocalData(false);
          scheduleBackgroundSync();
          setSyncStatus(`Marked "${data.title ?? 'reminder'}" done!`);
        } catch {
          Alert.alert('Error', 'Could not mark reminder as done.');
        }
      } else if (actionId === ACTION_SNOOZE_10M) {
        try {
          await scheduleSnoozeNotification(
            data.reminderId,
            data.title ?? 'Reminder',
            data.note ?? ''
          );
          Alert.alert(
            'Snoozed 10m',
            `"${data.title ?? 'Reminder'}" will chime again in 10 minutes.`
          );
        } catch {
          Alert.alert('Error', 'Could not snooze reminder.');
        }
      }
    },
    [loadLocalData, scheduleBackgroundSync]
  );

  // Handle "Mark Done" & "Snooze 10m" action buttons both live AND from cold start (app was closed!)
  useEffect(() => {
    (async () => {
      try {
        const lastResponse =
          await Notifications.getLastNotificationResponseAsync();
        if (lastResponse) {
          await processNotificationResponse(lastResponse);
          await Notifications.clearLastNotificationResponseAsync();
        }
      } catch {
        // Safe ignore
      }
    })();

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        void processNotificationResponse(response);
      }
    );

    return () => subscription.remove();
  }, [processNotificationResponse]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setNowTick(Date.now());
    await performCloudSync(false);
    await loadLocalData(false);
    setRefreshing(false);
  };

  const doneMap = useMemo(() => buildDoneMap(recentLogs), [recentLogs]);
  const todayDoneIds = useMemo(
    () => doneMap.get(todayKey) ?? new Set<string>(),
    [doneMap, todayKey]
  );

  const missedItems = useMemo(
    () => computeMissedReminders(reminders, doneMap, nowTick),
    [reminders, doneMap, nowTick]
  );

  const weeklySummary = useMemo(
    () => computeWeeklyProgress(reminders, doneMap, new Date(nowTick)),
    [reminders, doneMap, nowTick]
  );

  const streaks = useMemo(
    () => computeStreaks(reminders, doneMap, new Date(nowTick)),
    [reminders, doneMap, nowTick]
  );

  const { todayReminders, otherReminders, pausedReminders, doneTodayCount } =
    useMemo(() => {
      const dueToday: Reminder[] = [];
      const others: Reminder[] = [];
      const paused: Reminder[] = [];
      let completed = 0;

      for (const item of reminders) {
        if (!item.enabled) {
          paused.push(item);
          continue;
        }
        if (isReminderDueOnDate(item, todayKey)) {
          dueToday.push(item);
          if (todayDoneIds.has(item.id)) completed += 1;
        } else {
          others.push(item);
        }
      }

      return {
        todayReminders: dueToday,
        otherReminders: others,
        pausedReminders: paused,
        doneTodayCount: completed,
      };
    }, [reminders, todayDoneIds, todayKey]);

  const hasStarterLoaded = useMemo(() => {
    const starterTitles = new Set(
      buildStarterRoutine().map((r) => r.title.toLowerCase())
    );
    const matchingCount = reminders.filter((r) =>
      starterTitles.has(r.title.toLowerCase())
    ).length;
    return matchingCount >= 5;
  }, [reminders]);

  const handleLoadStarterRoutine = () => {
    const starter = buildStarterRoutine();
    Alert.alert(
      'Apply My Weekly Routine?',
      'Mon–Fri: College Afternoon (1:10 PM).\nMon–Sat: Wake up, College Morning, Free time.\nDaily: Breakfast, Lunch, Dinner, Learning, Coding & Sleep.\n\nEverything stays fully editable!',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Apply Routine',
          onPress: async () => {
            setAddingRoutine(true);
            try {
              const existingByTitle = new Map(
                reminders.map((r) => [r.title.trim().toLowerCase(), r])
              );
              let added = 0;
              let updatedCount = 0;

              for (const draft of starter) {
                const existing = existingByTitle.get(
                  draft.title.trim().toLowerCase()
                );
                if (existing) {
                  if (
                    existing.repeatType !== draft.repeatType ||
                    existing.hour !== draft.hour ||
                    existing.minute !== draft.minute
                  ) {
                    await cancelReminderNotification(existing.notificationId);
                    const updated = await updateReminder(existing.id, draft);
                    if (updated) {
                      await scheduleNotificationForReminder(updated);
                    }
                    updatedCount += 1;
                  }
                  continue;
                }
                const created = await createReminder(draft);
                await scheduleNotificationForReminder(created);
                added += 1;
              }
              await loadLocalData(false);
              scheduleBackgroundSync();
              Alert.alert(
                'Routine Ready!',
                added > 0 || updatedCount > 0
                  ? `Added ${added} and updated ${updatedCount} reminders.`
                  : 'Your routine is already up to date.'
              );
            } catch {
              Alert.alert('Error', 'Could not apply routine reminders.');
            } finally {
              setAddingRoutine(false);
            }
          },
        },
      ]
    );
  };

  const handleFixPermissions = async () => {
    const updated = await requestNotificationPermissions();
    setHealth(updated);
    if (updated.notificationsGranted) {
      await syncAllScheduledNotifications(reminders);
    } else {
      Alert.alert(
        'Allow Notifications',
        'Please allow notifications for Progcheck in your phone Settings so your reminders can chime on time.'
      );
    }
  };

  const handleTestNotification = async () => {
    const current = await requestNotificationPermissions();
    setHealth(current);
    if (!current.notificationsGranted) {
      Alert.alert(
        'Notifications Blocked',
        'Please allow notifications in phone Settings first, then tap Test again.'
      );
      return;
    }

    try {
      const when = await scheduleTestNotification(120);
      Alert.alert(
        'Test Alarm Set!',
        `A one-time Progcheck chime will play at ${formatTime(
          when.getHours(),
          when.getMinutes()
        )} (in 2 minutes).\n\nTip: Close the app and turn on Airplane Mode to test offline!`
      );
    } catch {
      Alert.alert(
        'Could Not Schedule Test',
        'Please check notification permissions and try again.'
      );
    }
  };

  const handleLogOut = () => {
    Alert.alert('Log Out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          try {
            await syncWithCloud(user.uid);
            await removeCurrentDeviceSession(user.uid);
            await signOutUser();
          } catch {
            Alert.alert('Error', 'Could not log out. Please try again.');
          }
        },
      },
    ]);
  };

  const accountCreatedText = useMemo(() => {
    const raw = user.metadata?.creationTime;
    if (!raw) return 'Signed in · Cloud sync enabled';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return 'Signed in · Cloud sync enabled';
    return `Member since ${d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`;
  }, [user.metadata?.creationTime]);

  const handleOpenAdd = () => {
    setEditingReminder(null);
    setModalVisible(true);
  };

  const handleOpenEdit = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setModalVisible(true);
  };

  const handleSave = async (draft: ReminderDraft) => {
    if (editingReminder) {
      await cancelReminderNotification(editingReminder.notificationId);
      const updated = await updateReminder(editingReminder.id, draft);
      if (updated) {
        await scheduleNotificationForReminder(updated);
      }
    } else {
      const created = await createReminder(draft);
      await scheduleNotificationForReminder(created);
    }
    const updatedHealth = await getNotificationHealth();
    setHealth(updatedHealth);
    await loadLocalData(false);
    scheduleBackgroundSync();
  };

  const handleToggleDone = async (reminder: Reminder) => {
    const nextDone = !todayDoneIds.has(reminder.id);
    try {
      await setReminderDoneForDate(reminder.id, todayKey, nextDone);
      await loadLocalData(false);
      scheduleBackgroundSync();
    } catch {
      Alert.alert('Error', 'Could not update reminder status.');
    }
  };

  const handleToggleEnabled = async (reminder: Reminder) => {
    const nextEnabled = !reminder.enabled;
    try {
      await cancelReminderNotification(reminder.notificationId);
      const updated = await setReminderEnabled(reminder.id, nextEnabled);
      if (updated && nextEnabled) {
        await scheduleNotificationForReminder(updated);
      }
      await loadLocalData(false);
      scheduleBackgroundSync();
    } catch {
      Alert.alert('Error', 'Could not turn reminder on/off.');
    }
  };

  const handleMarkMissedDone = async (item: MissedItem) => {
    try {
      await setReminderDoneForDate(item.reminder.id, item.dateKey, true);
      await loadLocalData(false);
      scheduleBackgroundSync();
    } catch {
      Alert.alert('Error', 'Could not mark reminder as done.');
    }
  };

  const handleDelete = (reminder: Reminder) => {
    Alert.alert('Delete Reminder', `Delete "${reminder.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await cancelReminderNotification(reminder.notificationId);
            await softDeleteReminder(reminder.id);
            await loadLocalData(false);
            scheduleBackgroundSync();
          } catch {
            Alert.alert('Error', 'Could not delete reminder. Please try again.');
          }
        },
      },
    ]);
  };

  const alarmsHealthy =
    health.notificationsGranted && health.exactAlarmGranted;

  const headerTitle =
    activeTab === 'reminders'
      ? 'Progcheck'
      : activeTab === 'missed'
      ? 'Missed'
      : 'Weekly Progress';

  const headerSubtitle =
    activeTab === 'reminders'
      ? todayReminders.length === 0
        ? 'No reminders scheduled for today'
        : `${doneTodayCount} / ${todayReminders.length} done today`
      : activeTab === 'missed'
      ? missedItems.length === 0
        ? 'Nothing missed in the past 7 days'
        : `${missedItems.length} missed reminder${
            missedItems.length === 1 ? '' : 's'
          }`
      : weeklySummary.totalCompleted + weeklySummary.totalMissed > 0
      ? `${weeklySummary.weekPercent}% completed this week`
      : 'Complete reminders to see your trend';

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.bg }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />

      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={[styles.title, { color: theme.text }]}>
            {headerTitle}
          </Text>
          <Text style={[styles.subtitle, { color: theme.textSubtle }]}>
            {headerSubtitle}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={() => void performCloudSync(true)}
            accessibilityLabel="Sync now"
          >
            {syncing ? (
              <ActivityIndicator size="small" color={theme.primaryText} />
            ) : (
              <Ionicons
                name={
                  syncOffline ? 'cloud-offline-outline' : 'cloud-done-outline'
                }
                size={20}
                color={syncOffline ? theme.warning : theme.primaryText}
              />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
            onPress={() => setProfileVisible(true)}
            accessibilityLabel="Account"
          >
            <Ionicons
              name="person-circle-outline"
              size={23}
              color={theme.textMuted}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statusRow}>
        <TouchableOpacity
          style={[
            styles.healthPill,
            {
              backgroundColor: alarmsHealthy
                ? theme.successSoft
                : theme.warningSoft,
            },
          ]}
          onPress={alarmsHealthy ? undefined : handleFixPermissions}
          activeOpacity={alarmsHealthy ? 1 : 0.7}
        >
          <Ionicons
            name={
              alarmsHealthy
                ? 'notifications-outline'
                : 'notifications-off-outline'
            }
            size={15}
            color={alarmsHealthy ? theme.success : theme.warning}
          />
          <Text
            style={[
              styles.healthText,
              { color: alarmsHealthy ? theme.success : theme.warning },
            ]}
            numberOfLines={1}
          >
            {alarmsHealthy ? syncStatus : 'Tap to enable alarms'}
          </Text>
        </TouchableOpacity>
      </View>

      {errorMessage ? (
        <View
          style={[styles.errorBanner, { backgroundColor: theme.dangerSoft }]}
        >
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={theme.danger}
          />
          <Text style={[styles.errorBannerText, { color: theme.danger }]}>
            {errorMessage}
          </Text>
        </View>
      ) : null}

      <View style={styles.content}>
        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={[styles.stateText, { color: theme.textSubtle }]}>
              Loading reminders...
            </Text>
          </View>
        ) : activeTab === 'missed' ? (
          <MissedScreen
            items={missedItems}
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            onMarkDone={(item) => void handleMarkMissedDone(item)}
          />
        ) : activeTab === 'progress' ? (
          <ProgressScreen
            summary={weeklySummary}
            streaks={streaks}
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
          />
        ) : reminders.length === 0 ? (
          <ScrollView
            contentContainerStyle={styles.emptyScroll}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void handleRefresh()}
                colors={[theme.primary]}
              />
            }
          >
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: theme.primarySoft },
              ]}
            >
              <Ionicons
                name="alarm-outline"
                size={38}
                color={theme.primaryText}
              />
            </View>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              No reminders yet
            </Text>
            <Text style={[styles.emptySubtitle, { color: theme.textSubtle }]}>
              Tap + to add any reminder, or load your 10 daily routine reminders
              in one tap (all fully editable!).
            </Text>
            <TouchableOpacity
              style={[
                styles.routinePrimaryBtn,
                { backgroundColor: theme.primary },
              ]}
              onPress={handleLoadStarterRoutine}
              disabled={addingRoutine}
            >
              <Ionicons name="flash-outline" size={18} color="#FFFFFF" />
              <Text style={styles.routinePrimaryText}>
                {addingRoutine
                  ? 'Adding routine...'
                  : 'Add My 10 Daily Reminders'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        ) : (
          <ScrollView
            contentContainerStyle={styles.listContent}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => void handleRefresh()}
                colors={[theme.primary]}
              />
            }
          >
            {!hasStarterLoaded ? (
              <TouchableOpacity
                style={[
                  styles.routineBanner,
                  {
                    backgroundColor: theme.primarySoft,
                    borderColor: theme.primary,
                  },
                ]}
                onPress={handleLoadStarterRoutine}
                disabled={addingRoutine}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.routineBannerIcon,
                    { backgroundColor: theme.surface },
                  ]}
                >
                  <Ionicons name="flash" size={18} color={theme.primaryText} />
                </View>
                <View style={styles.routineBannerText}>
                  <Text
                    style={[
                      styles.routineBannerTitle,
                      { color: theme.text },
                    ]}
                  >
                    {addingRoutine
                      ? 'Adding your routine...'
                      : 'Load My 10 Daily Reminders'}
                  </Text>
                  <Text
                    style={[
                      styles.routineBannerSub,
                      { color: theme.primaryText },
                    ]}
                  >
                    Mon–Fri / Mon–Sat / Daily (fully editable)
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={theme.primaryText}
                />
              </TouchableOpacity>
            ) : null}

            {todayReminders.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionTitle, { color: theme.textSubtle }]}
                >
                  Today
                </Text>
                {todayReminders.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    isDueToday
                    isDoneToday={todayDoneIds.has(item.id)}
                    onToggleDone={handleToggleDone}
                    onToggleEnabled={(rem) => void handleToggleEnabled(rem)}
                    onEdit={handleOpenEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </View>
            ) : null}

            {otherReminders.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionTitle, { color: theme.textSubtle }]}
                >
                  Upcoming / Other Days
                </Text>
                {otherReminders.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    isDueToday={false}
                    isDoneToday={false}
                    onToggleDone={handleToggleDone}
                    onToggleEnabled={(rem) => void handleToggleEnabled(rem)}
                    onEdit={handleOpenEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </View>
            ) : null}

            {pausedReminders.length > 0 ? (
              <View style={styles.section}>
                <Text
                  style={[styles.sectionTitle, { color: theme.textSubtle }]}
                >
                  Paused / Off ({pausedReminders.length})
                </Text>
                {pausedReminders.map((item) => (
                  <ReminderCard
                    key={item.id}
                    reminder={item}
                    isDueToday={false}
                    isDoneToday={false}
                    onToggleDone={handleToggleDone}
                    onToggleEnabled={(rem) => void handleToggleEnabled(rem)}
                    onEdit={handleOpenEdit}
                    onDelete={handleDelete}
                  />
                ))}
              </View>
            ) : null}
          </ScrollView>
        )}

        {activeTab === 'reminders' ? (
          <TouchableOpacity
            style={[styles.fab, { backgroundColor: theme.primary }]}
            activeOpacity={0.85}
            onPress={handleOpenAdd}
            accessibilityLabel="Add reminder"
          >
            <Ionicons name="add" size={30} color="#FFFFFF" />
          </TouchableOpacity>
        ) : null}
      </View>

      <View
        style={[
          styles.tabBar,
          { backgroundColor: theme.surface, borderTopColor: theme.border },
        ]}
      >
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => setActiveTab('reminders')}
        >
          <Ionicons
            name={activeTab === 'reminders' ? 'alarm' : 'alarm-outline'}
            size={22}
            color={
              activeTab === 'reminders' ? theme.primaryText : theme.textSubtle
            }
          />
          <Text
            style={[
              styles.tabLabel,
              {
                color:
                  activeTab === 'reminders'
                    ? theme.primaryText
                    : theme.textSubtle,
              },
              activeTab === 'reminders' && styles.tabLabelBold,
            ]}
          >
            Reminders
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            setNowTick(Date.now());
            setActiveTab('missed');
          }}
        >
          <View>
            <Ionicons
              name={
                activeTab === 'missed'
                  ? 'alert-circle'
                  : 'alert-circle-outline'
              }
              size={22}
              color={activeTab === 'missed' ? theme.danger : theme.textSubtle}
            />
            {missedItems.length > 0 ? (
              <View style={[styles.badge, { backgroundColor: theme.danger }]}>
                <Text style={styles.badgeText}>
                  {missedItems.length > 9 ? '9+' : missedItems.length}
                </Text>
              </View>
            ) : null}
          </View>
          <Text
            style={[
              styles.tabLabel,
              {
                color:
                  activeTab === 'missed' ? theme.danger : theme.textSubtle,
              },
              activeTab === 'missed' && styles.tabLabelBold,
            ]}
          >
            Missed
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => {
            setNowTick(Date.now());
            setActiveTab('progress');
          }}
        >
          <Ionicons
            name={
              activeTab === 'progress' ? 'bar-chart' : 'bar-chart-outline'
            }
            size={22}
            color={
              activeTab === 'progress' ? theme.primaryText : theme.textSubtle
            }
          />
          <Text
            style={[
              styles.tabLabel,
              {
                color:
                  activeTab === 'progress'
                    ? theme.primaryText
                    : theme.textSubtle,
              },
              activeTab === 'progress' && styles.tabLabelBold,
            ]}
          >
            Progress
          </Text>
        </TouchableOpacity>
      </View>

      <ReminderModal
        visible={modalVisible}
        editingReminder={editingReminder}
        onClose={() => setModalVisible(false)}
        onSave={handleSave}
      />

      <ProfileModal
        visible={profileVisible}
        uid={user.uid}
        email={user.email ?? 'Your account'}
        createdAtText={accountCreatedText}
        syncStatus={syncStatus}
        syncOffline={syncOffline}
        syncing={syncing}
        activeCount={reminders.filter((r) => r.enabled).length}
        pausedCount={pausedReminders.length}
        weekPercent={weeklySummary.weekPercent}
        currentStreak={streaks.currentStreak}
        hasWeekData={
          weeklySummary.totalCompleted + weeklySummary.totalMissed > 0
        }
        alarmsHealthy={alarmsHealthy}
        addingRoutine={addingRoutine}
        onClose={() => setProfileVisible(false)}
        onSyncNow={() => void performCloudSync(true)}
        onTestNotification={() => void handleTestNotification()}
        onFixPermissions={() => void handleFixPermissions()}
        onApplyRoutine={handleLoadStarterRoutine}
        onLogOut={handleLogOut}
      />
    </SafeAreaView>
  );
}

function AppRoot() {
  const { theme, isDark } = useTheme();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  if (!authReady) {
    return (
      <SafeAreaView
        style={[styles.bootScreen, { backgroundColor: theme.bg }]}
      >
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={() => undefined} />;
  }

  return <RemindersHome key={user.uid} user={user} />;
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');

  useEffect(() => {
    (async () => {
      try {
        const saved = await getSyncMeta(META_THEME_MODE);
        if (saved === 'dark' || saved === 'light') {
          setThemeMode(saved);
        }
      } catch {
        // Default light
      }
    })();
  }, []);

  const handleToggleTheme = useCallback(() => {
    setThemeMode((prev) => {
      const next: ThemeMode = prev === 'dark' ? 'light' : 'dark';
      void setSyncMeta(META_THEME_MODE, next);
      return next;
    });
  }, []);

  return (
    <SafeAreaProvider>
      <ThemeProvider mode={themeMode} onToggle={handleToggleTheme}>
        <AppRoot />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  bootScreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeArea: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  headerLeft: {
    flex: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 25,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 13,
    marginTop: 2,
    fontWeight: '500',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  healthPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  healthText: {
    fontSize: 12.5,
    fontWeight: '600',
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 20,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
  },
  errorBannerText: {
    fontSize: 13,
    flex: 1,
  },
  routineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    gap: 10,
  },
  routineBannerIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineBannerText: {
    flex: 1,
  },
  routineBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  routineBannerSub: {
    fontSize: 12,
    marginTop: 1,
  },
  routinePrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderRadius: 14,
    marginTop: 18,
  },
  routinePrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 92,
  },
  emptyScroll: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 60,
  },
  section: {
    marginBottom: 14,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 36,
  },
  emptyIconCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  stateText: {
    marginTop: 12,
    fontSize: 14,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 18,
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0EA5E9',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 6,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 10,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  tabLabelBold: {
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
});
