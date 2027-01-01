import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DeviceSession } from '../types/reminder';
import {
  formatLastActive,
  listLoggedInDevices,
  revokeDeviceSession,
} from '../services/devices';
import { useTheme } from '../theme/ThemeContext';

interface ProfileModalProps {
  visible: boolean;
  uid: string;
  email: string;
  createdAtText: string;
  syncStatus: string;
  syncOffline: boolean;
  syncing: boolean;
  activeCount: number;
  pausedCount: number;
  weekPercent: number;
  currentStreak: number;
  hasWeekData: boolean;
  alarmsHealthy: boolean;
  addingRoutine: boolean;
  onClose: () => void;
  onSyncNow: () => void;
  onTestNotification: () => void;
  onFixPermissions: () => void;
  onApplyRoutine: () => void;
  onLogOut: () => void;
}

export function ProfileModal({
  visible,
  uid,
  email,
  createdAtText,
  syncStatus,
  syncOffline,
  syncing,
  activeCount,
  pausedCount,
  weekPercent,
  currentStreak,
  hasWeekData,
  alarmsHealthy,
  addingRoutine,
  onClose,
  onSyncNow,
  onTestNotification,
  onFixPermissions,
  onApplyRoutine,
  onLogOut,
}: ProfileModalProps) {
  const { theme, isDark, toggleTheme } = useTheme();
  const [devices, setDevices] = useState<DeviceSession[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);

  const loadDevices = async () => {
    setLoadingDevices(true);
    try {
      const list = await listLoggedInDevices(uid);
      setDevices(list);
    } catch {
      // Offline — keep empty/previous list gracefully
    } finally {
      setLoadingDevices(false);
    }
  };

  useEffect(() => {
    if (visible) {
      void loadDevices();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, uid]);

  const handleRevokeDevice = (device: DeviceSession) => {
    Alert.alert(
      'Log Out Device?',
      `Log out "${device.name}" from your Progcheck account?\n\nIt will sign out the next time it connects to the internet.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try {
              await revokeDeviceSession(uid, device.id);
              setDevices((prev) => prev.filter((d) => d.id !== device.id));
            } catch {
              Alert.alert(
                'Error',
                'Could not log out that device. Check your internet and try again.'
              );
            }
          },
        },
      ]
    );
  };

  const initial = (email.trim()[0] ?? 'P').toUpperCase();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.backdrop }]}
        onPress={onClose}
      >
        <Pressable
          style={[styles.sheet, { backgroundColor: theme.bg }]}
          onPress={() => undefined}
        >
          <View
            style={[styles.handle, { backgroundColor: theme.inputBorder }]}
          />

          <View style={styles.headerRow}>
            <Text style={[styles.heading, { color: theme.text }]}>
              Account & Settings
            </Text>
            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeButton,
                { backgroundColor: theme.surfacePaused },
              ]}
              accessibilityLabel="Close profile"
            >
              <Ionicons name="close" size={22} color={theme.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false}>
            {/* Profile Details Card */}
            <View
              style={[
                styles.profileCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={[styles.avatar, { borderColor: theme.accent }]}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
              <View style={styles.profileInfo}>
                <Text style={[styles.profileName, { color: theme.text }]}>
                  Progcheck Account
                </Text>
                <Text
                  style={[styles.profileEmail, { color: theme.primaryText }]}
                  numberOfLines={1}
                >
                  {email}
                </Text>
                <Text
                  style={[styles.profileMeta, { color: theme.textSubtle }]}
                >
                  {createdAtText} · 🔥 {currentStreak}d streak
                </Text>
              </View>
            </View>

            {/* Quick Stats */}
            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.text }]}>
                  {activeCount}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
                  Active
                </Text>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.text }]}>
                  {pausedCount}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
                  Paused
                </Text>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.primaryText }]}>
                  {hasWeekData ? `${weekPercent}%` : '—'}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textSubtle }]}>
                  This Week
                </Text>
              </View>
            </View>

            {/* Sync Pill */}
            <View
              style={[
                styles.statusBox,
                {
                  backgroundColor: syncOffline
                    ? theme.warningSoft
                    : theme.successSoft,
                },
              ]}
            >
              <Ionicons
                name={
                  syncOffline ? 'cloud-offline-outline' : 'cloud-done-outline'
                }
                size={18}
                color={syncOffline ? theme.warning : theme.success}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: syncOffline ? theme.warning : theme.success },
                ]}
              >
                {syncStatus}
              </Text>
            </View>

            {/* Logged-in Devices */}
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>
                Logged-in Devices
              </Text>
              <TouchableOpacity
                onPress={() => void loadDevices()}
                disabled={loadingDevices}
              >
                <Text
                  style={[styles.refreshLink, { color: theme.primaryText }]}
                >
                  {loadingDevices ? 'Loading...' : 'Refresh'}
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.devicesCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {loadingDevices && devices.length === 0 ? (
                <View style={styles.devicesLoading}>
                  <ActivityIndicator size="small" color={theme.primary} />
                </View>
              ) : devices.length === 0 ? (
                <Text
                  style={[
                    styles.emptyDevicesText,
                    { color: theme.textSubtle },
                  ]}
                >
                  Connect to the internet and tap Sync to view logged-in phones.
                </Text>
              ) : (
                devices.map((dev, idx) => (
                  <View
                    key={dev.id}
                    style={[
                      styles.deviceRow,
                      idx > 0 && {
                        borderTopWidth: 1,
                        borderTopColor: theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.deviceIcon,
                        { backgroundColor: theme.primarySoft },
                      ]}
                    >
                      <Ionicons
                        name="phone-portrait-outline"
                        size={19}
                        color={theme.primaryText}
                      />
                    </View>
                    <View style={styles.deviceInfo}>
                      <View style={styles.deviceTitleRow}>
                        <Text
                          style={[styles.deviceName, { color: theme.text }]}
                          numberOfLines={1}
                        >
                          {dev.name}
                        </Text>
                        {dev.isCurrentDevice ? (
                          <View
                            style={[
                              styles.thisPhoneBadge,
                              { backgroundColor: theme.successSoft },
                            ]}
                          >
                            <Text
                              style={[
                                styles.thisPhoneText,
                                { color: theme.success },
                              ]}
                            >
                              This phone
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text
                        style={[
                          styles.deviceMeta,
                          { color: theme.textSubtle },
                        ]}
                      >
                        {dev.osVersion} · {formatLastActive(dev.lastActiveAt)}
                      </Text>
                    </View>
                    {!dev.isCurrentDevice ? (
                      <TouchableOpacity
                        style={[
                          styles.revokeBtn,
                          { backgroundColor: theme.dangerSoft },
                        ]}
                        onPress={() => handleRevokeDevice(dev)}
                      >
                        <Text
                          style={[styles.revokeText, { color: theme.danger }]}
                        >
                          Log out
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))
              )}
            </View>

            {/* Tools & Appearance */}
            <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>
              Settings & Tools
            </Text>

            <View
              style={[
                styles.optionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.optionIcon,
                  { backgroundColor: theme.primarySoft },
                ]}
              >
                <Ionicons
                  name={isDark ? 'moon' : 'sunny'}
                  size={19}
                  color={theme.primaryText}
                />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  Dark Mode
                </Text>
                <Text style={[styles.optionSub, { color: theme.textSubtle }]}>
                  {isDark ? 'Easy on the eyes at night' : 'Bright daylight theme'}
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ false: theme.trackBg, true: '#38BDF8' }}
                thumbColor={isDark ? theme.primary : '#FFFFFF'}
              />
            </View>

            <TouchableOpacity
              style={[
                styles.optionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={onSyncNow}
              disabled={syncing}
            >
              <View
                style={[
                  styles.optionIcon,
                  { backgroundColor: theme.primarySoft },
                ]}
              >
                {syncing ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Ionicons
                    name="sync-outline"
                    size={20}
                    color={theme.primaryText}
                  />
                )}
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  Sync Now
                </Text>
                <Text style={[styles.optionSub, { color: theme.textSubtle }]}>
                  Upload & download latest changes
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.textSubtle}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={() => {
                onClose();
                onTestNotification();
              }}
            >
              <View
                style={[
                  styles.optionIcon,
                  { backgroundColor: isDark ? '#083344' : '#ECFEFF' },
                ]}
              >
                <Ionicons name="flask-outline" size={20} color="#06B6D4" />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  Test Notification (2 min)
                </Text>
                <Text style={[styles.optionSub, { color: theme.textSubtle }]}>
                  Plays custom Progcheck chime + Done/Snooze buttons
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.textSubtle}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={() => {
                onClose();
                onApplyRoutine();
              }}
              disabled={addingRoutine}
            >
              <View
                style={[
                  styles.optionIcon,
                  { backgroundColor: theme.successSoft },
                ]}
              >
                <Ionicons
                  name="flash-outline"
                  size={20}
                  color={theme.success}
                />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  Add / Update My 10 Routine
                </Text>
                <Text style={[styles.optionSub, { color: theme.textSubtle }]}>
                  Apply your Mon–Fri / Mon–Sat / Daily schedule
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={theme.textSubtle}
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.optionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
              onPress={alarmsHealthy ? undefined : onFixPermissions}
              activeOpacity={alarmsHealthy ? 1 : 0.7}
            >
              <View
                style={[
                  styles.optionIcon,
                  {
                    backgroundColor: alarmsHealthy
                      ? theme.successSoft
                      : theme.warningSoft,
                  },
                ]}
              >
                <Ionicons
                  name={
                    alarmsHealthy
                      ? 'notifications-outline'
                      : 'notifications-off-outline'
                  }
                  size={20}
                  color={alarmsHealthy ? theme.success : theme.warning}
                />
              </View>
              <View style={styles.optionTextWrap}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  {alarmsHealthy
                    ? 'Exact Alarms Enabled'
                    : 'Enable Notifications & Alarms'}
                </Text>
                <Text style={[styles.optionSub, { color: theme.textSubtle }]}>
                  {alarmsHealthy
                    ? 'Custom Progcheck chime ready offline'
                    : 'Tap to grant alarm permission'}
                </Text>
              </View>
              <Ionicons
                name={alarmsHealthy ? 'checkmark-circle' : 'chevron-forward'}
                size={18}
                color={alarmsHealthy ? theme.success : theme.warning}
              />
            </TouchableOpacity>

            {/* Log Out */}
            <TouchableOpacity
              style={[
                styles.logoutButton,
                {
                  backgroundColor: theme.dangerSoft,
                  borderColor: theme.dangerBorder,
                },
              ]}
              onPress={() => {
                onClose();
                onLogOut();
              }}
            >
              <Ionicons name="log-out-outline" size={19} color={theme.danger} />
              <Text style={[styles.logoutText, { color: theme.danger }]}>
                Log Out
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '90%',
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: 99,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heading: {
    fontSize: 20,
    fontWeight: '800',
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    marginBottom: 12,
    gap: 13,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  avatarText: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '700',
  },
  profileEmail: {
    fontSize: 13,
    fontWeight: '600',
    marginTop: 2,
  },
  profileMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 11,
    alignItems: 'center',
    borderWidth: 1,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 2,
  },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 13,
    marginBottom: 16,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  refreshLink: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  devicesCard: {
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
    overflow: 'hidden',
  },
  devicesLoading: {
    padding: 18,
    alignItems: 'center',
  },
  emptyDevicesText: {
    padding: 14,
    fontSize: 12.5,
    textAlign: 'center',
  },
  deviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
  },
  deviceIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deviceInfo: {
    flex: 1,
  },
  deviceTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deviceName: {
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  thisPhoneBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 99,
  },
  thisPhoneText: {
    fontSize: 10,
    fontWeight: '700',
  },
  deviceMeta: {
    fontSize: 11.5,
    marginTop: 2,
  },
  revokeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  revokeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    marginBottom: 9,
    borderWidth: 1,
    gap: 12,
  },
  optionIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionTextWrap: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  optionSub: {
    fontSize: 12,
    marginTop: 1,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 13,
    marginTop: 8,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
