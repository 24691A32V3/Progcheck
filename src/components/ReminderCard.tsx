import React from 'react';
import { StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Reminder } from '../types/reminder';
import { formatRepeatLabel, formatTime } from '../utils/date';
import { useTheme } from '../theme/ThemeContext';

interface ReminderCardProps {
  reminder: Reminder;
  isDueToday: boolean;
  isDoneToday: boolean;
  onToggleDone: (reminder: Reminder) => void;
  onToggleEnabled: (reminder: Reminder) => void;
  onEdit: (reminder: Reminder) => void;
  onDelete: (reminder: Reminder) => void;
}

export function ReminderCard({
  reminder,
  isDueToday,
  isDoneToday,
  onToggleDone,
  onToggleEnabled,
  onEdit,
  onDelete,
}: ReminderCardProps) {
  const { theme } = useTheme();
  const isPaused = !reminder.enabled;
  const repeatLabel = formatRepeatLabel(
    reminder.repeatType,
    reminder.weekday,
    reminder.scheduledDate
  );

  const badgeIcon = isPaused
    ? 'pause-circle-outline'
    : reminder.repeatType === 'none'
    ? 'calendar-outline'
    : 'repeat-outline';

  const cardBg = isPaused
    ? theme.surfacePaused
    : isDoneToday
    ? theme.surfaceAlt
    : theme.surface;

  const cardBorder = isPaused
    ? theme.border
    : isDoneToday
    ? theme.borderDone
    : theme.border;

  const pillBg = isPaused
    ? theme.trackBg
    : isDoneToday
    ? theme.successSoft
    : theme.primarySoft;

  const pillText = isPaused
    ? theme.textSubtle
    : isDoneToday
    ? theme.success
    : theme.primaryText;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: cardBg, borderColor: cardBorder },
        isPaused && styles.cardFlat,
      ]}
    >
      {isDueToday && !isPaused ? (
        <TouchableOpacity
          style={[
            styles.checkCircle,
            {
              borderColor: isDoneToday ? theme.success : theme.textSubtle,
              backgroundColor: isDoneToday ? theme.success : theme.surface,
            },
          ]}
          onPress={() => onToggleDone(reminder)}
          accessibilityLabel={
            isDoneToday
              ? `Mark ${reminder.title} as not done`
              : `Mark ${reminder.title} as done`
          }
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          {isDoneToday ? (
            <Ionicons name="checkmark" size={18} color="#FFFFFF" />
          ) : null}
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={styles.mainArea}
        activeOpacity={0.7}
        onPress={() => onEdit(reminder)}
      >
        <View style={[styles.timePill, { backgroundColor: pillBg }]}>
          <Text style={[styles.timeText, { color: pillText }]}>
            {formatTime(reminder.hour, reminder.minute)}
          </Text>
        </View>

        <View style={styles.details}>
          <Text
            style={[
              styles.title,
              {
                color: isPaused || isDoneToday ? theme.textMuted : theme.text,
              },
              isDoneToday && !isPaused && styles.titleDone,
            ]}
            numberOfLines={2}
          >
            {reminder.title}
          </Text>

          {reminder.note ? (
            <Text
              style={[styles.noteText, { color: theme.textSubtle }]}
              numberOfLines={1}
            >
              {reminder.note}
            </Text>
          ) : null}

          <View style={styles.metaRow}>
            <Ionicons
              name={badgeIcon}
              size={12.5}
              color={
                isPaused
                  ? theme.textSubtle
                  : isDoneToday
                  ? theme.success
                  : theme.textMuted
              }
            />
            <Text
              style={[
                styles.metaText,
                {
                  color: isPaused
                    ? theme.textSubtle
                    : isDoneToday
                    ? theme.success
                    : theme.textMuted,
                },
                isDoneToday && !isPaused && styles.metaBold,
              ]}
              numberOfLines={1}
            >
              {isPaused
                ? `Off · ${repeatLabel}`
                : isDoneToday
                ? 'Done today'
                : repeatLabel}
            </Text>
          </View>
        </View>
      </TouchableOpacity>

      <View style={styles.actions}>
        <Switch
          value={reminder.enabled}
          onValueChange={() => onToggleEnabled(reminder)}
          trackColor={{ false: theme.trackBg, true: '#38BDF8' }}
          thumbColor={reminder.enabled ? theme.primary : theme.surface}
          accessibilityLabel={
            reminder.enabled
              ? `Turn off ${reminder.title}`
              : `Turn on ${reminder.title}`
          }
        />
        <TouchableOpacity
          style={[styles.deleteButton, { backgroundColor: theme.dangerSoft }]}
          onPress={() => onDelete(reminder)}
          accessibilityLabel={`Delete ${reminder.title}`}
          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
        >
          <Ionicons name="trash-outline" size={17} color={theme.danger} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 11,
    marginBottom: 10,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardFlat: {
    elevation: 0,
    shadowOpacity: 0,
  },
  checkCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 9,
  },
  mainArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  timePill: {
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 8,
    minWidth: 74,
    alignItems: 'center',
    marginRight: 10,
  },
  timeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  details: {
    flex: 1,
    paddingRight: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 2,
  },
  titleDone: {
    textDecorationLine: 'line-through',
  },
  noteText: {
    fontSize: 12,
    marginBottom: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  metaText: {
    fontSize: 12,
    fontWeight: '500',
    flexShrink: 1,
  },
  metaBold: {
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  deleteButton: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
