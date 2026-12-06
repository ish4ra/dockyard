import type { ColorScheme, StyleId, ThemeId } from '@/types/schema';

export interface ThemeTokens {
  bg: string;
  surface: string;
  card: string;
  cardGlass: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accent2: string;
  accentText: string;
  glow: string;
}

export interface ThemeDefinition {
  id: ThemeId;
  code: string;
  name: string;
  description: string;
  dark: ThemeTokens;
  light: ThemeTokens;
}

export interface StyleDefinition {
  id: StyleId;
  code: string;
  name: string;
  description: string;
  radius: string;
  radiusSm: string;
  pad: string;
  gap: string;
  glass: boolean;
  shadow: string;
  monoMeta: boolean;
}

export const THEMES: Record<ThemeId, ThemeDefinition> = {
  harbor: {
    id: 'harbor',
    code: 'T1',
    name: 'Midnight Harbor',
    description: 'Deep nautical navy with electric sky & teal accents',
    dark: {
      bg: '#070C17',
      surface: '#0B1222',
      card: '#0E1629',
      cardGlass: 'rgba(14, 22, 41, 0.72)',
      border: '#1E2B45',
      text: '#F1F5F9',
      muted: '#94A3B8',
      accent: '#38BDF8',
      accent2: '#2DD4BF',
      accentText: '#04121D',
      glow:
        'radial-gradient(circle at 12% 8%, rgba(56,189,248,0.18), transparent 44%), radial-gradient(circle at 88% 12%, rgba(45,212,191,0.13), transparent 42%)',
    },
    light: {
      bg: '#F2F6FC',
      surface: '#E9F0FA',
      card: '#FFFFFF',
      cardGlass: 'rgba(255, 255, 255, 0.76)',
      border: '#D5E1F0',
      text: '#0F172A',
      muted: '#52637A',
      accent: '#0284C7',
      accent2: '#0D9488',
      accentText: '#FFFFFF',
      glow:
        'radial-gradient(circle at 12% 8%, rgba(2,132,199,0.12), transparent 45%), radial-gradient(circle at 88% 12%, rgba(13,148,136,0.10), transparent 42%)',
    },
  },
  emerald: {
    id: 'emerald',
    code: 'T2',
    name: 'Obsidian Emerald',
    description: 'Pitch charcoal obsidian paired with crisp emerald mint',
    dark: {
      bg: '#080C0B',
      surface: '#0D1311',
      card: '#111916',
      cardGlass: 'rgba(17, 25, 22, 0.74)',
      border: '#1E2D27',
      text: '#ECFDF5',
      muted: '#8DA89D',
      accent: '#34D399',
      accent2: '#A7F3D0',
      accentText: '#042016',
      glow:
        'radial-gradient(circle at 14% 10%, rgba(52,211,153,0.16), transparent 45%), radial-gradient(circle at 85% 15%, rgba(16,185,129,0.11), transparent 42%)',
    },
    light: {
      bg: '#F3F8F5',
      surface: '#E8F2EC',
      card: '#FFFFFF',
      cardGlass: 'rgba(255, 255, 255, 0.78)',
      border: '#D2E4DB',
      text: '#0C1E17',
      muted: '#4B6B5D',
      accent: '#059669',
      accent2: '#10B981',
      accentText: '#FFFFFF',
      glow: 'radial-gradient(circle at 14% 10%, rgba(5,150,105,0.11), transparent 45%)',
    },
  },
  beacon: {
    id: 'beacon',
    code: 'T3',
    name: 'Slate & Beacon',
    description: 'Carbon graphite minimalism lit by warm signal amber',
    dark: {
      bg: '#0C0E12',
      surface: '#12151B',
      card: '#161A22',
      cardGlass: 'rgba(22, 26, 34, 0.76)',
      border: '#272D38',
      text: '#F3F4F6',
      muted: '#9CA3AF',
      accent: '#F59E0B',
      accent2: '#FB923C',
      accentText: '#1A1102',
      glow:
        'radial-gradient(circle at 12% 8%, rgba(245,158,11,0.15), transparent 44%), radial-gradient(circle at 90% 10%, rgba(251,146,60,0.09), transparent 40%)',
    },
    light: {
      bg: '#F6F6F4',
      surface: '#ECECE8',
      card: '#FFFFFF',
      cardGlass: 'rgba(255, 255, 255, 0.80)',
      border: '#DEDED8',
      text: '#14161A',
      muted: '#5C616B',
      accent: '#D97706',
      accent2: '#EA580C',
      accentText: '#FFFFFF',
      glow: 'radial-gradient(circle at 12% 8%, rgba(217,119,6,0.11), transparent 44%)',
    },
  },
  nordic: {
    id: 'nordic',
    code: 'T4',
    name: 'Nordic Frost',
    description: 'Calm low-fatigue frost blues built for long research sessions',
    dark: {
      bg: '#11151E',
      surface: '#161C28',
      card: '#1B2231',
      cardGlass: 'rgba(27, 34, 49, 0.74)',
      border: '#2B3549',
      text: '#E6EDF8',
      muted: '#93A4C1',
      accent: '#7AA2F7',
      accent2: '#7DCFFF',
      accentText: '#0A1224',
      glow:
        'radial-gradient(circle at 15% 10%, rgba(122,162,247,0.16), transparent 45%), radial-gradient(circle at 86% 12%, rgba(125,207,255,0.11), transparent 40%)',
    },
    light: {
      bg: '#F3F6FB',
      surface: '#E8EEF8',
      card: '#FFFFFF',
      cardGlass: 'rgba(255, 255, 255, 0.80)',
      border: '#D5DFEE',
      text: '#151D2E',
      muted: '#556582',
      accent: '#3B6FD8',
      accent2: '#0284C7',
      accentText: '#FFFFFF',
      glow: 'radial-gradient(circle at 15% 10%, rgba(59,111,216,0.10), transparent 45%)',
    },
  },
  cosmic: {
    id: 'cosmic',
    code: 'T5',
    name: 'Cosmic Dusk',
    description: 'Void indigo canvas with luminous violet & sky highlights',
    dark: {
      bg: '#0A0914',
      surface: '#100E1F',
      card: '#151228',
      cardGlass: 'rgba(21, 18, 40, 0.72)',
      border: '#282347',
      text: '#F3F0FF',
      muted: '#A39DC4',
      accent: '#A78BFA',
      accent2: '#38BDF8',
      accentText: '#120926',
      glow:
        'radial-gradient(circle at 14% 8%, rgba(167,139,250,0.19), transparent 46%), radial-gradient(circle at 88% 12%, rgba(56,189,248,0.13), transparent 42%)',
    },
    light: {
      bg: '#F6F5FC',
      surface: '#ECE9F8',
      card: '#FFFFFF',
      cardGlass: 'rgba(255, 255, 255, 0.78)',
      border: '#DDD8F0',
      text: '#18142E',
      muted: '#5D5680',
      accent: '#7C3AED',
      accent2: '#0284C7',
      accentText: '#FFFFFF',
      glow: 'radial-gradient(circle at 14% 8%, rgba(124,58,237,0.12), transparent 46%)',
    },
  },
};

export const STYLES: Record<StyleId, StyleDefinition> = {
  glass: {
    id: 'glass',
    code: 'S1',
    name: 'Glass Deck',
    description: 'Frosted translucent glass surfaces with subtle ambient glow',
    radius: '14px',
    radiusSm: '9px',
    pad: '15px',
    gap: '14px',
    glass: true,
    shadow: '0 8px 30px rgba(0, 0, 0, 0.20)',
    monoMeta: false,
  },
  precision: {
    id: 'precision',
    code: 'S2',
    name: 'Precision Grid',
    description: 'Crisp matte surfaces with razor-sharp 1px structural borders',
    radius: '10px',
    radiusSm: '7px',
    pad: '13px',
    gap: '12px',
    glass: false,
    shadow: 'none',
    monoMeta: false,
  },
  bento: {
    id: 'bento',
    code: 'S3',
    name: 'Bento Soft',
    description: 'Airy elevated cards with generous padding and soft corners',
    radius: '18px',
    radiusSm: '12px',
    pad: '17px',
    gap: '16px',
    glass: false,
    shadow: '0 10px 28px rgba(0, 0, 0, 0.16)',
    monoMeta: false,
  },
  compact: {
    id: 'compact',
    code: 'S4',
    name: 'Compact Dev',
    description: 'High-density power-user grid with monospace telemetry',
    radius: '6px',
    radiusSm: '4px',
    pad: '10px',
    gap: '9px',
    glass: false,
    shadow: 'none',
    monoMeta: true,
  },
};

export const SEARCH_ENGINES = [
  { id: 'ddg', name: 'DuckDuckGo', urlTemplate: 'https://duckduckgo.com/?q=%s', shortcut: '!d' },
  { id: 'google', name: 'Google', urlTemplate: 'https://www.google.com/search?q=%s', shortcut: '!g' },
  { id: 'github', name: 'GitHub', urlTemplate: 'https://github.com/search?q=%s', shortcut: '!gh' },
  { id: 'youtube', name: 'YouTube', urlTemplate: 'https://www.youtube.com/results?search_query=%s', shortcut: '!yt' },
  { id: 'mdn', name: 'MDN Docs', urlTemplate: 'https://developer.mozilla.org/en-US/search?q=%s', shortcut: '!mdn' },
  { id: 'wiki', name: 'Wikipedia', urlTemplate: 'https://en.wikipedia.org/w/index.php?search=%s', shortcut: '!w' },
];

export function getThemeTokens(themeId: ThemeId, colorScheme: ColorScheme): ThemeTokens {
  const def = THEMES[themeId] ?? THEMES.harbor;
  return colorScheme === 'light' ? def.light : def.dark;
}

export function applyAppearanceToDocument(
  themeId: ThemeId,
  styleId: StyleId,
  colorScheme: ColorScheme,
): void {
  if (typeof document === 'undefined') return;
  const pal = getThemeTokens(themeId, colorScheme);
  const st = STYLES[styleId] ?? STYLES.glass;
  const root = document.documentElement;

  root.dataset.theme = themeId;
  root.dataset.style = styleId;
  root.dataset.scheme = colorScheme;

  root.style.setProperty('--dy-bg', pal.bg);
  root.style.setProperty('--dy-surface', pal.surface);
  root.style.setProperty('--dy-card', st.glass ? pal.cardGlass : pal.card);
  root.style.setProperty('--dy-card-solid', pal.card);
  root.style.setProperty('--dy-border', pal.border);
  root.style.setProperty('--dy-text', pal.text);
  root.style.setProperty('--dy-muted', pal.muted);
  root.style.setProperty('--dy-accent', pal.accent);
  root.style.setProperty('--dy-accent-2', pal.accent2);
  root.style.setProperty('--dy-accent-text', pal.accentText);
  root.style.setProperty('--dy-glow', st.glass ? pal.glow : 'none');

  root.style.setProperty('--dy-radius', st.radius);
  root.style.setProperty('--dy-radius-sm', st.radiusSm);
  root.style.setProperty('--dy-pad', st.pad);
  root.style.setProperty('--dy-gap', st.gap);
  root.style.setProperty('--dy-shadow', st.shadow);
  root.style.setProperty('--dy-blur', st.glass ? '16px' : '0px');
}
