export type Language = '华语' | '英语' | '日语' | '韩语' | '粤语' | '其他';

export const LANGUAGES: Language[] = ['华语', '英语', '日语', '韩语', '粤语', '其他'];

export interface BiliCut {
  bvid: string;
  page?: number;
  label?: string;
  duration?: number; // seconds
}

export interface Song {
  id: string;
  title: string;
  translatedTitle?: string;
  artist: string;
  coverArtist?: string;
  language: Language;
  tags: string[];
  rating: 1 | 2 | 3 | 4 | 5;
  note?: string;
  addedAt: string; // YYYY-MM-DD
  bvids: BiliCut[];
  pinned?: boolean;
}

export interface SiteProfile {
  title: string;
  subtitle: string;
  badgeText: string;
}

export type SortKey = 'default' | 'newest' | 'rating' | 'title' | 'artist';

export type PlayMode = 'loop' | 'shuffle';

export type PlayerView = 'modal' | 'mini' | 'audio';

export type ThemeId = 'shining' | 'meteor' | 'lab' | 'cyber' | 'camera' | 'sakura';

export interface ToastMessage {
  id: number;
  text: string;
  kind?: 'info' | 'success' | 'error';
}
