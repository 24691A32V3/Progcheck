import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { MISSED_GRACE_MINUTES, MissedItem } from '../utils/stats';
import { useTheme } from '../theme/ThemeContext';

interface MissedScreenProps {
  items: MissedItem[];
  refreshing: boolean;
  onRefresh: () => void;
  onMarkDone: (item: MissedItem) => void;
}

export function MissedScreen({
  items,
  refreshing,
  onRefresh,
  onMarkDone,
}: MissedScreenProps) {
  const { theme } = useTheme();

  return (
    <ScrollView
      contentContainerStyle={
        items.length === 0 ? styles.emptyContainer : styles.listContainer
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.primary]}
        />
      }
    >
      <View
        style={[styles.infoBanner, { backgroundColor: theme.warningSoft }]}
      >
        <Ionicons name="time-outline" size={16} color={theme.warning} />
        <Text style={[styles.infoText, { color: theme.warning }]}>
          Reminders appear here {MISSED_GRACE_MINUTES} minutes after their
          scheduled time if not marked done (past 7 days).
        </Text>
      </View>

      {items.length === 0 ? (
        <View style={styles.emptyState}>
          <View
            style={[styles.emptyCircle, { backgroundColor: theme.successSoft }]}
          >
            <Ionicons name="checkmark-done" size={38} color={theme.success} />
          </View>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>
            All caught up!
          </Text>
          <Text style={[styles.emptySubtitle, { color: theme.textSubtle }]}>
            No missed reminders right now. Great consistency!
          </Text>
        </View>
      ) : (
        items.map((item) => (
          <View
            key={item.key}
            style={[
              styles.card,
              {
                backgroundColor: theme.surface,
                borderColor: theme.dangerBorder,
              },
            ]}
          >
            <View
              style={[styles.timePill, { backgroundColor: theme.dangerSoft }]}
            >
              <Text style={[styles.timeText, { color: theme.danger }]}>
                {item.timeLabel}
              </Text>
            </View>

            <View style={styles.details}>
              <Text
                style={[styles.title, { color: theme.text }]}
                numberOfLines={2}
              >
                {item.reminder.title}
              </Text>
              <View style={styles.metaRow}>
                <Ionicons
                  name="alert-circle-outline"
                  size={13}
                  color={theme.danger}
                />
                <Text style={[styles.metaText, { color: theme.danger }]}>
                  Missed · {item.dateLabel}
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.doneButton, { backgroundColor: theme.success }]}
              onPress={() => onMarkDone(item)}
              activeOpacity={0.8}
            >
              <Ionicons name="checkmark" size={16} color="#FFFFFF" />
              <Text style={styles.doneButtonText}>Done</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
  },
  emptyContainer: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 40,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  infoText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '500',
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyCircle: {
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
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 12,
    marginBottom: 11,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  timePill: {
    borderRadius: 10,
    paddingVertical: 7,
    paddingHorizontal: 9,
    minWidth: 78,
    alignItems: 'center',
    marginRight: 10,
  },
  timeText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  details: {
    flex: 1,
    paddingRight: 8,
  },
  title: {
    fontSize: 15.5,
    fontWeight: '600',
    marginBottom: 3,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  doneButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
  },
  doneButtonText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
