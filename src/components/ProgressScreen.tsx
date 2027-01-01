import React from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { StreakInfo, WeeklyProgressSummary } from '../utils/stats';
import { useTheme } from '../theme/ThemeContext';

interface ProgressScreenProps {
  summary: WeeklyProgressSummary;
  streaks: StreakInfo;
  refreshing: boolean;
  onRefresh: () => void;
}

export function ProgressScreen({
  summary,
  streaks,
  refreshing,
  onRefresh,
}: ProgressScreenProps) {
  const { theme } = useTheme();
  const evaluated = summary.totalCompleted + summary.totalMissed;
  const barColor =
    summary.weekPercent >= 80
      ? theme.success
      : summary.weekPercent >= 50
      ? '#F59E0B'
      : theme.danger;

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={onRefresh}
          colors={[theme.primary]}
        />
      }
    >
      {/* Streak Card */}
      <View
        style={[
          styles.streakRow,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.streakHalf}>
          <View
            style={[
              styles.streakIcon,
              { backgroundColor: theme.warningSoft },
            ]}
          >
            <Ionicons name="flame" size={20} color="#F97316" />
          </View>
          <View>
            <Text style={[styles.streakNum, { color: theme.text }]}>
              {streaks.currentStreak} day{streaks.currentStreak === 1 ? '' : 's'}
            </Text>
            <Text style={[styles.streakLabel, { color: theme.textSubtle }]}>
              Current Streak
            </Text>
          </View>
        </View>

        <View
          style={[styles.streakDivider, { backgroundColor: theme.border }]}
        />

        <View style={styles.streakHalf}>
          <View
            style={[
              styles.streakIcon,
              { backgroundColor: theme.primarySoft },
            ]}
          >
            <Ionicons name="trophy" size={19} color={theme.primaryText} />
          </View>
          <View>
            <Text style={[styles.streakNum, { color: theme.text }]}>
              {streaks.bestStreak} day{streaks.bestStreak === 1 ? '' : 's'}
            </Text>
            <Text style={[styles.streakLabel, { color: theme.textSubtle }]}>
              Best Streak
            </Text>
          </View>
        </View>
      </View>

      {/* Weekly Summary Hero Card */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.heroTop}>
          <View>
            <Text style={[styles.heroLabel, { color: theme.text }]}>
              This Week
            </Text>
            <Text style={[styles.heroRange, { color: theme.textSubtle }]}>
              {summary.weekRangeLabel}
            </Text>
          </View>
          <View
            style={[
              styles.percentBadge,
              { backgroundColor: theme.primarySoft },
            ]}
          >
            <Text style={[styles.percentText, { color: barColor }]}>
              {evaluated > 0 ? `${summary.weekPercent}%` : '—'}
            </Text>
          </View>
        </View>

        <View
          style={[styles.progressTrack, { backgroundColor: theme.trackBg }]}
        >
          <View
            style={[
              styles.progressFill,
              {
                width: `${evaluated > 0 ? summary.weekPercent : 0}%`,
                backgroundColor: barColor,
              },
            ]}
          />
        </View>

        <View style={styles.statRow}>
          <View style={styles.statBox}>
            <Ionicons
              name="checkmark-circle"
              size={20}
              color={theme.success}
            />
            <Text style={[styles.statValue, { color: theme.text }]}>
              {summary.totalCompleted}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
              Completed
            </Text>
          </View>

          <View
            style={[styles.statDivider, { backgroundColor: theme.border }]}
          />

          <View style={styles.statBox}>
            <Ionicons name="close-circle" size={20} color={theme.danger} />
            <Text style={[styles.statValue, { color: theme.text }]}>
              {summary.totalMissed}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
              Missed
            </Text>
          </View>

          <View
            style={[styles.statDivider, { backgroundColor: theme.border }]}
          />

          <View style={styles.statBox}>
            <Ionicons
              name="hourglass-outline"
              size={20}
              color={theme.primaryText}
            />
            <Text style={[styles.statValue, { color: theme.text }]}>
              {summary.totalUpcoming}
            </Text>
            <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
              Upcoming
            </Text>
          </View>
        </View>
      </View>

      <Text style={[styles.sectionTitle, { color: theme.textSubtle }]}>
        Daily Breakdown (Mon – Sun)
      </Text>

      {summary.days.map((day) => {
        const total = day.completed + day.missed;
        const doneWidth = total > 0 ? (day.completed / total) * 100 : 0;
        const missedWidth = total > 0 ? (day.missed / total) * 100 : 0;

        return (
          <View
            key={day.dateKey}
            style={[
              styles.dayCard,
              {
                backgroundColor: day.isToday ? theme.primarySoft : theme.surface,
                borderColor: day.isToday ? theme.primary : theme.border,
              },
            ]}
          >
            <View style={styles.dayLeft}>
              <Text
                style={[
                  styles.dayShort,
                  {
                    color: day.isToday ? theme.primaryText : theme.textSubtle,
                  },
                ]}
              >
                {day.dayShort}
              </Text>
              <Text style={[styles.dayNum, { color: theme.text }]}>
                {day.dayNum}
              </Text>
            </View>

            <View style={styles.dayMiddle}>
              <View style={styles.dayCountsRow}>
                <Text style={[styles.dayCompleted, { color: theme.success }]}>
                  {day.completed} done
                </Text>
                <Text style={[styles.dayDot, { color: theme.textSubtle }]}>
                  ·
                </Text>
                <Text style={[styles.dayMissed, { color: theme.danger }]}>
                  {day.missed} missed
                </Text>
                {day.upcoming > 0 && !day.isFuture ? (
                  <>
                    <Text style={[styles.dayDot, { color: theme.textSubtle }]}>
                      ·
                    </Text>
                    <Text
                      style={[
                        styles.dayUpcoming,
                        { color: theme.textSubtle },
                      ]}
                    >
                      {day.upcoming} left
                    </Text>
                  </>
                ) : null}
              </View>

              <View
                style={[
                  styles.dayBarTrack,
                  { backgroundColor: theme.trackBg },
                ]}
              >
                {total > 0 ? (
                  <>
                    <View
                      style={[
                        styles.dayBarDone,
                        {
                          width: `${doneWidth}%`,
                          backgroundColor: theme.success,
                        },
                      ]}
                    />
                    <View
                      style={[
                        styles.dayBarMissed,
                        {
                          width: `${missedWidth}%`,
                          backgroundColor: theme.danger,
                        },
                      ]}
                    />
                  </>
                ) : null}
              </View>
            </View>

            <Text style={[styles.dayPercent, { color: theme.textMuted }]}>
              {day.percent !== null ? `${day.percent}%` : '—'}
            </Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 32,
  },
  streakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
  },
  streakHalf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
  },
  streakIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakNum: {
    fontSize: 16,
    fontWeight: '800',
  },
  streakLabel: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  streakDivider: {
    width: 1,
    height: 36,
    marginHorizontal: 6,
  },
  heroCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  heroLabel: {
    fontSize: 18,
    fontWeight: '800',
  },
  heroRange: {
    fontSize: 13,
    marginTop: 2,
  },
  percentBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 14,
  },
  percentText: {
    fontSize: 22,
    fontWeight: '800',
  },
  progressTrack: {
    height: 10,
    borderRadius: 99,
    overflow: 'hidden',
    marginBottom: 16,
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 19,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  statDivider: {
    width: 1,
    height: 36,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 10,
  },
  dayCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 9,
    borderWidth: 1,
  },
  dayLeft: {
    width: 46,
    alignItems: 'center',
    marginRight: 10,
  },
  dayShort: {
    fontSize: 12,
    fontWeight: '700',
  },
  dayNum: {
    fontSize: 16,
    fontWeight: '800',
  },
  dayMiddle: {
    flex: 1,
    paddingRight: 10,
  },
  dayCountsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginBottom: 6,
  },
  dayCompleted: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dayMissed: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  dayUpcoming: {
    fontSize: 12.5,
    fontWeight: '500',
  },
  dayDot: {
    marginHorizontal: 5,
    fontSize: 12,
  },
  dayBarTrack: {
    height: 7,
    borderRadius: 99,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  dayBarDone: {
    height: '100%',
  },
  dayBarMissed: {
    height: '100%',
  },
  dayPercent: {
    width: 42,
    textAlign: 'right',
    fontSize: 13.5,
    fontWeight: '700',
  },
});
