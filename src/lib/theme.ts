export type ThemeId = 'apple-white' | 'obsidian-violet' | 'warm-sand';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  shortLabel: string;
  swatchPrimary: string;
  swatchAccent: string;
  isDark: boolean;
}

export const THEME_OPTIONS: ThemeMeta[] = [
  {
    id: 'apple-white',
    name: 'Apple Health Crisp White',
    shortLabel: 'Crisp White',
    swatchPrimary: '#FBFBFD',
    swatchAccent: '#10B981',
    isDark: false,
  },
  {
    id: 'obsidian-violet',
    name: 'Obsidian Glass & Electric Violet',
    shortLabel: 'Obsidian',
    swatchPrimary: '#09090B',
    swatchAccent: '#8B5CF6',
    isDark: true,
  },
  {
    id: 'warm-sand',
    name: 'Warm Sand & Botanical Terracotta',
    shortLabel: 'Warm Sand',
    swatchPrimary: '#F5F2EB',
    swatchAccent: '#C85A32',
    isDark: false,
  },
];

const THEME_STORAGE_KEY = 'bookverse_theme';

export function getStoredTheme(): ThemeId {
  if (typeof window === 'undefined') return 'apple-white';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'apple-white' || saved === 'obsidian-violet' || saved === 'warm-sand') {
      return saved;
    }
  } catch {
    // Ignore storage issues
  }
  return 'apple-white';
}

export function applyThemeToDocument(themeId: ThemeId) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', themeId);
  if (themeId === 'obsidian-violet') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage issues
  }
}
