import React, { createContext, useContext } from 'react';

export type ThemeMode = 'light' | 'dark';

export interface ThemePalette {
  mode: ThemeMode;
  bg: string;
  surface: string;
  surfaceAlt: string;
  surfacePaused: string;
  border: string;
  borderDone: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  accent: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  dangerBorder: string;
  warning: string;
  warningSoft: string;
  inputBg: string;
  inputBorder: string;
  trackBg: string;
  backdrop: string;
}

export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bg: '#F4F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  surfacePaused: '#F1F5F9',
  border: '#E5EAF2',
  borderDone: '#DCFCE7',
  text: '#0F172A',
  textMuted: '#4F637A',
  textSubtle: '#64748B',
  primary: '#2563EB',
  primarySoft: '#EFF6FF',
  primaryText: '#1D4ED8',
  accent: '#06B6D4',
  success: '#16A34A',
  successSoft: '#DCFCE7',
  danger: '#DC2626',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  inputBg: '#F8FAFC',
  inputBorder: '#CBD5E1',
  trackBg: '#E2E8F0',
  backdrop: 'rgba(15, 23, 42, 0.48)',
};

export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bg: '#090D16',
  surface: '#111827',
  surfaceAlt: '#0F172A',
  surfacePaused: '#161D2B',
  border: '#1E293B',
  borderDone: '#14532D',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  textSubtle: '#64748B',
  primary: '#0EA5E9',
  primarySoft: '#0C2538',
  primaryText: '#38BDF8',
  accent: '#22D3EE',
  success: '#22C55E',
  successSoft: '#052E16',
  danger: '#F87171',
  dangerSoft: '#2A1215',
  dangerBorder: '#7F1D1D',
  warning: '#FBBF24',
  warningSoft: '#2B210B',
  inputBg: '#0B1220',
  inputBorder: '#334155',
  trackBg: '#1E293B',
  backdrop: 'rgba(0, 0, 0, 0.72)',
};

interface ThemeContextValue {
  theme: ThemePalette;
  isDark: boolean;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: LIGHT_THEME,
  isDark: false,
  toggleTheme: () => undefined,
});

export const ThemeProvider: React.FC<{
  mode: ThemeMode;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ mode, onToggle, children }) => {
  const theme = mode === 'dark' ? DARK_THEME : LIGHT_THEME;
  return (
    <ThemeContext.Provider
      value={{ theme, isDark: mode === 'dark', toggleTheme: onToggle }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
