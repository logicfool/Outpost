export type ThemePreference = 'navy' | 'dark' | 'light' | 'system';
export type ThemeMode = Exclude<ThemePreference, 'system'>;
export interface Palette {
  background: string;
  surface: string;
  raised: string;
  border: string;
  ink: string;
  muted: string;
  subtle: string;
  accent: string;
  mint: string;
  danger: string;
  violet: string;
  gold: string;
  blue: string;
}
export const PALETTES: Record<ThemeMode, Palette> = {
  navy: {
    background: '#05070C',
    surface: '#151823',
    raised: '#232636',
    border: '#FFFFFF14',
    ink: '#F5F5F7',
    muted: '#AEAEB2',
    subtle: '#8E8E93',
    accent: '#DF3142',
    danger: '#FF453A',
    mint: '#32D74B',
    violet: '#BF5AF2',
    gold: '#FFD60A',
    blue: '#64D2FF',
  },
  dark: {
    background: '#000000',
    surface: '#1C1C1E',
    raised: '#2C2C2E',
    border: '#FFFFFF14',
    ink: '#F5F5F7',
    muted: '#AEAEB2',
    subtle: '#8E8E93',
    accent: '#DF3142',
    danger: '#FF453A',
    mint: '#32D74B',
    violet: '#BF5AF2',
    gold: '#FFD60A',
    blue: '#64D2FF',
  },
  light: {
    background: '#F2F2F7',
    surface: '#FFFFFF',
    raised: '#F2F2F7',
    border: '#00000012',
    ink: '#1C1C1E',
    muted: '#3C3C43',
    subtle: '#6E6E74',
    accent: '#D70015',
    danger: '#D70015',
    mint: '#248A3D',
    violet: '#8944AB',
    gold: '#8A6D00',
    blue: '#0A84FF',
  },
};
export function themePreference(value: unknown): ThemePreference {
  return ['navy', 'dark', 'light', 'system'].includes(String(value))
    ? (value as ThemePreference)
    : 'navy';
}
export function resolveTheme(preference: unknown, system?: string | null): ThemeMode {
  const p = themePreference(preference);
  return p === 'system' ? (system === 'light' ? 'light' : 'dark') : p;
}

export type AccentPreference = 'red' | 'orange' | 'green' | 'blue' | 'purple' | 'pink';
export const ACCENT_ORDER: AccentPreference[] = ['red', 'orange', 'green', 'blue', 'purple', 'pink'];
export const ACCENT_COLORS: Record<AccentPreference, { dark: string; light: string }> = {
  red: { dark: '#DF3142', light: '#D70015' },
  orange: { dark: '#FF9F0A', light: '#C93400' },
  green: { dark: '#32D74B', light: '#248A3D' },
  blue: { dark: '#64A9FF', light: '#007AFF' },
  purple: { dark: '#BF5AF2', light: '#8944AB' },
  pink: { dark: '#FF375F', light: '#D30F45' },
};
export function accentPreference(value: unknown): AccentPreference {
  return ACCENT_ORDER.includes(value as AccentPreference) ? (value as AccentPreference) : 'red';
}
export function accentColor(mode: ThemeMode, preference: unknown): string {
  const colors = ACCENT_COLORS[accentPreference(preference)];
  return mode === 'light' ? colors.light : colors.dark;
}
