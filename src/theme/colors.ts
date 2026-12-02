import type { Status } from '@/lib/types';

export interface Palette {
  dark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  elevated: string;
  border: string;
  text: string;
  textMuted: string;
  textFaint: string;
  primary: string;
  onPrimary: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warn: string;
  warnSoft: string;
  danger: string;
  dangerSoft: string;
  overlay: string;
  star: string;
  status: Record<Status, { fg: string; bg: string }>;
}

export const light: Palette = {
  dark: false,
  bg: '#F6F4F2',
  surface: '#FFFFFF',
  surfaceAlt: '#EEEBE8',
  elevated: '#FFFFFF',
  border: '#E3DFDB',
  text: '#16131A',
  textMuted: '#625C66',
  textFaint: '#A09AA3',
  primary: '#E0393E',
  onPrimary: '#FFFFFF',
  primarySoft: '#FDE6E6',
  accent: '#E08A00',
  accentSoft: '#FFF1D9',
  success: '#12905F',
  successSoft: '#DDF4E9',
  warn: '#C4850F',
  warnSoft: '#FBF0D9',
  danger: '#D93A3A',
  dangerSoft: '#FCE6E6',
  overlay: 'rgba(16,12,20,0.5)',
  star: '#F5A524',
  status: {
    want: { fg: '#2F6FE4', bg: '#E4EDFF' },
    watching: { fg: '#C77700', bg: '#FFF0D6' },
    watched: { fg: '#12905F', bg: '#DDF4E9' },
    dropped: { fg: '#7C7480', bg: '#EEEBEF' },
  },
};

export const dark: Palette = {
  dark: true,
  bg: '#0A0A0E',
  surface: '#15141B',
  surfaceAlt: '#1F1D26',
  elevated: '#1B1A22',
  border: '#2A2833',
  text: '#F4F2F6',
  textMuted: '#A7A2AE',
  textFaint: '#6A6573',
  primary: '#FF5A5F',
  onPrimary: '#FFFFFF',
  primarySoft: '#3A1A1D',
  accent: '#FFB547',
  accentSoft: '#3A2C14',
  success: '#43D3A4',
  successSoft: '#10302A',
  warn: '#F2B850',
  warnSoft: '#3A2E15',
  danger: '#FF6B6B',
  dangerSoft: '#3A1D1D',
  overlay: 'rgba(0,0,0,0.65)',
  star: '#FFC24B',
  status: {
    want: { fg: '#7EA8FF', bg: '#18243D' },
    watching: { fg: '#FFB547', bg: '#3A2C14' },
    watched: { fg: '#43D3A4', bg: '#10302A' },
    dropped: { fg: '#9A94A0', bg: '#24222A' },
  },
};

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };

/** Poster placeholder gradients (offline titles have no artwork). */
export const POSTER_TINTS: [string, string][] = [
  ['#3B1C32', '#E0393E'],
  ['#14213D', '#3A86FF'],
  ['#1B3A2F', '#2BB673'],
  ['#3A2414', '#F59E0B'],
  ['#2A1B3D', '#8B5CF6'],
  ['#0F2E33', '#14B8A6'],
  ['#3D1420', '#EC4899'],
  ['#232323', '#9CA3AF'],
];
