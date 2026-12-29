export interface ThemePalette {
  mode: 'light' | 'dark';
  bg: string;
  surface: string;
  surfaceSubtle: string;
  surfaceElevated: string;
  railBg: string;
  border: string;
  borderStrong: string;
  foldDivider: string;
  ink: string;
  inkSecondary: string;
  inkMuted: string;
  accent: string;
  accentHover: string;
  accentSoft: string;
  accentInk: string;
  accentText: string;
  amber: string;
  amberSoft: string;
  amberText: string;
  danger: string;
  dangerSoft: string;
  success: string;
  successSoft: string;
  badgeNeutralBg: string;
  badgeNeutralText: string;
}

/**
 * Star White — Warm architectural stone & botanical pine.
 * Zero purple, zero neon, zero glassmorphism.
 */
export const LIGHT_THEME: ThemePalette = {
  mode: 'light',
  bg: '#F7F6F2',
  surface: '#FFFFFF',
  surfaceSubtle: '#EFECE5',
  surfaceElevated: '#FAF9F6',
  railBg: '#F1EFE9',
  border: '#E5E1D8',
  borderStrong: '#D2CCC0',
  foldDivider: '#DDD8CE',
  ink: '#171715',
  inkSecondary: '#54524C',
  inkMuted: '#88857C',
  accent: '#285943',
  accentHover: '#1F4735',
  accentSoft: '#E7F0EB',
  accentInk: '#FFFFFF',
  accentText: '#1F4D39',
  amber: '#B45F27',
  amberSoft: '#F8EFE6',
  amberText: '#924A1B',
  danger: '#B63A3A',
  dangerSoft: '#FAECEC',
  success: '#2E6B4F',
  successSoft: '#E6F1EB',
  badgeNeutralBg: '#ECE9E1',
  badgeNeutralText: '#494740',
};

/**
 * Night Sky — Matte titanium graphite & tactical sage pine.
 * Solid surfaces tuned for iPhone Duo Super Retina XDR OLED.
 */
export const DARK_THEME: ThemePalette = {
  mode: 'dark',
  bg: '#0E100F',
  surface: '#161917',
  surfaceSubtle: '#1E221F',
  surfaceElevated: '#1B1F1C',
  railBg: '#121513',
  border: '#262B27',
  borderStrong: '#363C38',
  foldDivider: '#2C322E',
  ink: '#F2F1EC',
  inkSecondary: '#A09E96',
  inkMuted: '#6D6C65',
  accent: '#3B785B',
  accentHover: '#478B6A',
  accentSoft: '#192921',
  accentInk: '#FFFFFF',
  accentText: '#72B896',
  amber: '#D68952',
  amberSoft: '#2A2018',
  amberText: '#E2A06E',
  danger: '#D85F5F',
  dangerSoft: '#2B1B1B',
  success: '#5EA380',
  successSoft: '#182A21',
  badgeNeutralBg: '#232824',
  badgeNeutralText: '#B6B4AC',
};

export const FONT_SANS =
  "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', sans-serif";

export const FONT_MONO =
  "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, monospace";

export const RADII = {
  xs: 6,
  sm: 8,
  md: 11,
  lg: 14,
  pill: 999,
} as const;
