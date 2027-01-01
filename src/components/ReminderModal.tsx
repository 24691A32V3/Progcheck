import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { Ionicons } from '@expo/vector-icons';
import { Reminder, ReminderDraft, RepeatType } from '../types/reminder';
import {
  formatDateLabel,
  formatTime,
  getDefaultReminderDate,
  getWeekdayName,
  parseDateKey,
  toDateKey,
} from '../utils/date';
import { useTheme } from '../theme/ThemeContext';

interface ReminderModalProps {
  visible: boolean;
  editingReminder: Reminder | null;
  onClose: () => void;
  onSave: (draft: ReminderDraft) => Promise<void>;
}

const REPEAT_OPTIONS: { value: RepeatType; label: string }[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekdays', label: 'Mon–Sat' },
  { value: 'mon_fri', label: 'Mon–Fri' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'none', label: 'Once' },
];

export function ReminderModal({
  visible,
  editingReminder,
  onClose,
  onSave,
}: ReminderModalProps) {
  const { theme } = useTheme();
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [selectedDate, setSelectedDate] = useState<Date>(getDefaultReminderDate());
  const [repeatType, setRepeatType] = useState<RepeatType>('daily');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setSaving(false);
    setShowDatePicker(false);
    setShowTimePicker(false);

    if (editingReminder) {
      const date = parseDateKey(editingReminder.scheduledDate);
      date.setHours(editingReminder.hour, editingReminder.minute, 0, 0);
      setTitle(editingReminder.title);
      setNote(editingReminder.note ?? '');
      setSelectedDate(date);
      setRepeatType(editingReminder.repeatType);
    } else {
      setTitle('');
      setNote('');
      setSelectedDate(getDefaultReminderDate());
      setRepeatType('daily');
    }
  }, [visible, editingReminder]);

  const handleDateChange = (event: DateTimePickerEvent, picked?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'set' && picked) {
      const updated = new Date(selectedDate);
      updated.setFullYear(picked.getFullYear(), picked.getMonth(), picked.getDate());
      setSelectedDate(updated);
    }
  };

  const handleTimeChange = (event: DateTimePickerEvent, picked?: Date) => {
    setShowTimePicker(false);
    if (event.type === 'set' && picked) {
      const updated = new Date(selectedDate);
      updated.setHours(picked.getHours(), picked.getMinutes(), 0, 0);
      setSelectedDate(updated);
    }
  };

  const handleSavePress = async () => {
    const trimmed = title.trim();
    if (!trimmed) {
      setError('Please enter a reminder title.');
      return;
    }

    setError(null);
    setSaving(true);
    try {
      await onSave({
        title: trimmed,
        note: note.trim(),
        scheduledDate: toDateKey(selectedDate),
        hour: selectedDate.getHours(),
        minute: selectedDate.getMinutes(),
        repeatType,
        weekday: repeatType === 'weekly' ? selectedDate.getDay() : null,
      });
      onClose();
    } catch {
      setError('Could not save reminder. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const dateKey = toDateKey(selectedDate);
  const timeText = formatTime(selectedDate.getHours(), selectedDate.getMinutes());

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
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetContainer}
        >
          <Pressable
            style={[styles.sheet, { backgroundColor: theme.surface }]}
            onPress={() => undefined}
          >
            <View style={[styles.handle, { backgroundColor: theme.inputBorder }]} />

            <View style={styles.headerRow}>
              <Text style={[styles.heading, { color: theme.text }]}>
                {editingReminder ? 'Edit Reminder' : 'New Reminder'}
              </Text>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.closeButton, { backgroundColor: theme.surfacePaused }]}
                accessibilityLabel="Close"
              >
                <Ionicons name="close" size={22} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={[styles.label, { color: theme.textMuted }]}>Title</Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: error ? theme.danger : theme.inputBorder,
                    color: theme.text,
                  },
                ]}
                value={title}
                onChangeText={(text) => {
                  setTitle(text);
                  if (error) setError(null);
                }}
                placeholder="e.g., Coding practice, Gym, College"
                placeholderTextColor={theme.textSubtle}
                maxLength={80}
                autoFocus={!editingReminder}
                returnKeyType="next"
              />
              {error ? (
                <Text style={[styles.errorText, { color: theme.danger }]}>
                  {error}
                </Text>
              ) : null}

              <Text style={[styles.label, { color: theme.textMuted }]}>
                Note (optional)
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.inputBg,
                    borderColor: theme.inputBorder,
                    color: theme.text,
                  },
                ]}
                value={note}
                onChangeText={setNote}
                placeholder="e.g., Bring lab record, Chapter 4 DBMS"
                placeholderTextColor={theme.textSubtle}
                maxLength={120}
                returnKeyType="done"
              />

              <Text style={[styles.label, { color: theme.textMuted }]}>
                Date & Time
              </Text>
              <View style={styles.pickerRow}>
                <TouchableOpacity
                  style={[
                    styles.pickerButton,
                    {
                      backgroundColor: theme.primarySoft,
                      borderColor: theme.primary,
                    },
                  ]}
                  onPress={() => setShowDatePicker(true)}
                >
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color={theme.primaryText}
                  />
                  <Text
                    style={[styles.pickerText, { color: theme.primaryText }]}
                  >
                    {formatDateLabel(dateKey)}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.pickerButton,
                    {
                      backgroundColor: theme.primarySoft,
                      borderColor: theme.primary,
                    },
                  ]}
                  onPress={() => setShowTimePicker(true)}
                >
                  <Ionicons
                    name="time-outline"
                    size={18}
                    color={theme.primaryText}
                  />
                  <Text
                    style={[styles.pickerText, { color: theme.primaryText }]}
                  >
                    {timeText}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={[styles.label, { color: theme.textMuted }]}>Repeat</Text>
              <View style={styles.repeatRow}>
                {REPEAT_OPTIONS.map((option) => {
                  const selected = repeatType === option.value;
                  return (
                    <TouchableOpacity
                      key={option.value}
                      style={[
                        styles.repeatChip,
                        {
                          backgroundColor: selected
                            ? theme.primary
                            : theme.surfacePaused,
                          borderColor: selected ? theme.primary : theme.border,
                        },
                      ]}
                      onPress={() => setRepeatType(option.value)}
                    >
                      <Text
                        style={[
                          styles.repeatChipText,
                          { color: selected ? '#FFFFFF' : theme.textMuted },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {repeatType === 'mon_fri' ? (
                <Text style={[styles.helperText, { color: theme.textSubtle }]}>
                  Repeats Monday to Friday (skips Saturday and Sunday).
                </Text>
              ) : null}

              {repeatType === 'weekdays' ? (
                <Text style={[styles.helperText, { color: theme.textSubtle }]}>
                  Repeats Monday to Saturday (skips Sunday rest day).
                </Text>
              ) : null}

              {repeatType === 'weekly' ? (
                <Text style={[styles.helperText, { color: theme.textSubtle }]}>
                  Repeats every {getWeekdayName(selectedDate.getDay())} (change the
                  date above to pick another day).
                </Text>
              ) : null}

              <View style={styles.footerButtons}>
                <TouchableOpacity
                  style={[
                    styles.cancelButton,
                    { backgroundColor: theme.surfacePaused },
                  ]}
                  onPress={onClose}
                  disabled={saving}
                >
                  <Text style={[styles.cancelText, { color: theme.textMuted }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.saveButton,
                    { backgroundColor: theme.primary },
                    saving && styles.saveButtonDisabled,
                  ]}
                  onPress={handleSavePress}
                  disabled={saving}
                >
                  <Text style={styles.saveText}>
                    {saving
                      ? 'Saving...'
                      : editingReminder
                      ? 'Save Changes'
                      : 'Add Reminder'}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>

            {showDatePicker ? (
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display={Platform.OS === 'android' ? 'default' : 'spinner'}
                onChange={handleDateChange}
              />
            ) : null}

            {showTimePicker ? (
              <DateTimePicker
                value={selectedDate}
                mode="time"
                is24Hour={false}
                display={Platform.OS === 'android' ? 'default' : 'spinner'}
                onChange={handleTimeChange}
              />
            ) : null}
          </Pressable>
        </KeyboardAvoidingView>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    width: '100%',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '90%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 99,
    alignSelf: 'center',
    marginBottom: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  heading: {
    fontSize: 20,
    fontWeight: '700',
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 7,
    marginTop: 12,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 15,
  },
  errorText: {
    fontSize: 13,
    marginTop: 6,
  },
  pickerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  pickerButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  pickerText: {
    fontSize: 15,
    fontWeight: '600',
  },
  repeatRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  repeatChip: {
    minWidth: '30%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 11,
    borderWidth: 1,
  },
  repeatChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 12,
    marginTop: 8,
  },
  footerButtons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 22,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '600',
  },
  saveButton: {
    flex: 1.6,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.65,
  },
  saveText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
