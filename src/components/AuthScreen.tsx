import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import {
  friendlyAuthError,
  sendResetPassword,
  signInWithEmail,
  signUpWithEmail,
} from '../services/firebase';
import { useTheme } from '../theme/ThemeContext';

interface AuthScreenProps {
  onAuthenticated: () => void;
}

type AuthMode = 'login' | 'signup';

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const { theme, isDark } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(cleanEmail, password);
      } else {
        await signUpWithEmail(cleanEmail, password);
      }
      onAuthenticated();
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Type your email address above first, then tap Reset Password.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await sendResetPassword(cleanEmail);
      Alert.alert(
        'Reset Email Sent',
        `Check ${cleanEmail} for a password reset link (also check Spam/Junk).`
      );
    } catch (err) {
      setError(friendlyAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: theme.bg }]}
      edges={['top', 'bottom']}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.logoCircle,
              {
                backgroundColor: theme.primarySoft,
                borderColor: theme.accent,
              },
            ]}
          >
            <Ionicons name="eye" size={34} color={theme.accent} />
          </View>
          <Text style={[styles.title, { color: theme.text }]}>Progcheck</Text>
          <Text style={[styles.subtitle, { color: theme.textSubtle }]}>
            Sign in once to back up your reminders and sync them across phones.
            After that, everything works offline too.
          </Text>

          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View
              style={[
                styles.tabRow,
                { backgroundColor: theme.surfacePaused },
              ]}
            >
              <TouchableOpacity
                style={[
                  styles.tab,
                  mode === 'login' && { backgroundColor: theme.surface },
                ]}
                onPress={() => {
                  setMode('login');
                  setError(null);
                }}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color:
                        mode === 'login' ? theme.primaryText : theme.textSubtle,
                    },
                  ]}
                >
                  Log In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.tab,
                  mode === 'signup' && { backgroundColor: theme.surface },
                ]}
                onPress={() => {
                  setMode('signup');
                  setError(null);
                }}
              >
                <Text
                  style={[
                    styles.tabText,
                    {
                      color:
                        mode === 'signup'
                          ? theme.primaryText
                          : theme.textSubtle,
                    },
                  ]}
                >
                  Sign Up
                </Text>
              </TouchableOpacity>
            </View>

            <Text style={[styles.label, { color: theme.textMuted }]}>Email</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: theme.inputBorder,
                  color: theme.text,
                },
              ]}
              value={email}
              onChangeText={(text) => {
                setEmail(text);
                if (error) setError(null);
              }}
              placeholder="you@example.com"
              placeholderTextColor={theme.textSubtle}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
            />

            <Text style={[styles.label, { color: theme.textMuted }]}>
              Password
            </Text>
            <View
              style={[
                styles.passwordWrap,
                {
                  backgroundColor: theme.inputBg,
                  borderColor: theme.inputBorder,
                },
              ]}
            >
              <TextInput
                style={[styles.passwordInput, { color: theme.text }]}
                value={password}
                onChangeText={(text) => {
                  setPassword(text);
                  if (error) setError(null);
                }}
                placeholder="At least 6 characters"
                placeholderTextColor={theme.textSubtle}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity
                style={styles.eyeButton}
                onPress={() => setShowPassword((prev) => !prev)}
                accessibilityLabel={
                  showPassword ? 'Hide password' : 'Show password'
                }
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={theme.textSubtle}
                />
              </TouchableOpacity>
            </View>

            {error ? (
              <View
                style={[
                  styles.errorBox,
                  { backgroundColor: theme.dangerSoft },
                ]}
              >
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={theme.danger}
                />
                <Text style={[styles.errorText, { color: theme.danger }]}>
                  {error}
                </Text>
              </View>
            ) : null}

            <TouchableOpacity
              style={[
                styles.primaryButton,
                { backgroundColor: theme.primary },
                busy && styles.buttonDisabled,
              ]}
              onPress={handleSubmit}
              disabled={busy}
            >
              {busy ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {mode === 'login' ? 'Log In' : 'Create Account'}
                </Text>
              )}
            </TouchableOpacity>

            {mode === 'login' ? (
              <TouchableOpacity
                style={styles.forgotButton}
                onPress={handleResetPassword}
                disabled={busy}
              >
                <Text style={[styles.forgotText, { color: theme.primaryText }]}>
                  Forgot / Reset Password?
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  logoCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13.5,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  card: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  eyeButton: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
  },
  primaryButton: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 18,
  },
  buttonDisabled: {
    opacity: 0.65,
  },
  primaryButtonText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  forgotButton: {
    marginTop: 14,
    alignItems: 'center',
    paddingVertical: 6,
  },
  forgotText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
});
