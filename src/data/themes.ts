import type { ThemeId } from '../types/song';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  description: string;
  isDark: boolean;
  banner: string;
  swatches: [string, string, string]; // base, accent, accent-2/ink
}

export const THEMES: ThemeMeta[] = [
  {
    id: 'shining',
    name: '星光舞台',
    description: '薰衣草紫与星光洋红',
    isDark: false,
    banner: './assets/theme/header_shining.webp',
    swatches: ['#C8B4F0', '#C850A0', '#3B1568'],
  },
  {
    id: 'meteor',
    name: '夜空流星',
    description: '深邃夜空与流星金光',
    isDark: true,
    banner: './assets/theme/header_meteor.webp',
    swatches: ['#151922', '#FDD835', '#ECEFF1'],
  },
  {
    id: 'lab',
    name: '梦境实验',
    description: '浅蓝天幕与柔粉微光',
    isDark: false,
    banner: './assets/theme/header_lab.webp',
    swatches: ['#DCEAF7', '#E28A99', '#4B5870'],
  },
  {
    id: 'cyber',
    name: '赛博梦核',
    description: '靛蓝霓虹青与电光紫',
    isDark: true,
    banner: './assets/theme/header_dream.webp',
    swatches: ['#0C0D45', '#00F3FF', '#D600FF'],
  },
  {
    id: 'camera',
    name: '时间定格',
    description: '柔光兰粉与暖褐相纸',
    isDark: false,
    banner: './assets/theme/header_camera.webp',
    swatches: ['#FAE7F7', '#FF80AB', '#5D4037'],
  },
  {
    id: 'sakura',
    name: '春日物语',
    description: '淡紫花影与樱花粉黛',
    isDark: false,
    banner: './assets/theme/header_sakura.webp',
    swatches: ['#F7F1FD', '#8E6AD8', '#FDA0BE'],
  },
];

export const THEME_STORAGE_KEY = 'my-song-list:theme:v1';

const LEGACY_THEME_MAP: Record<string, ThemeId> = {
  starlight: 'shining',
  midnight: 'meteor',
  forest: 'lab',
};

export function getInitialTheme(): ThemeId {
  if (typeof window === 'undefined') return 'shining';
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (!saved) return 'shining';
  if (saved in LEGACY_THEME_MAP) {
    return LEGACY_THEME_MAP[saved];
  }
  if (THEMES.some((t) => t.id === saved)) {
    return saved as ThemeId;
  }
  return 'shining';
}
