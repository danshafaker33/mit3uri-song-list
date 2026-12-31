import { useCallback, useEffect, useState } from 'react';
import defaultSongsRaw from '../data/defaultSongs.json';
import type { BiliCut, Language, SiteProfile, Song } from '../types/song';
import { LANGUAGES } from '../types/song';
import { parseBiliInput } from '../utils/bili';

const LEGACY_SONGS_STORAGE_KEY = 'my-song-list:songs:v1';
const SONGS_STORAGE_KEY = 'my-song-list:songs:v2';
const PROFILE_STORAGE_KEY = 'my-song-list:profile:v1';

export const DEFAULT_PROFILE: SiteProfile = {
  title: '三理Mit3uri · 私藏歌单',
  subtitle: '只收藏三理的B站歌切与翻唱 · 6 套专属主题随心切换',
  badgeText: '三理Mit3uri 精选集',
};

const DEFAULT_SONGS: Song[] = defaultSongsRaw as Song[];

function todayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function generateSongId(): string {
  return `song-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function normalizeCuts(raw: unknown): BiliCut[] {
  if (!Array.isArray(raw)) return [];
  const cuts: BiliCut[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const parsed = parseBiliInput(item);
      if (parsed) cuts.push(parsed);
    } else if (item && typeof item === 'object' && 'bvid' in item) {
      const obj = item as { bvid?: unknown; page?: unknown; label?: unknown; duration?: unknown };
      const parsed = typeof obj.bvid === 'string' ? parseBiliInput(obj.bvid) : null;
      if (!parsed) continue;
      const pageNum = typeof obj.page === 'number' && obj.page > 1 ? Math.floor(obj.page) : parsed.page;
      const label = typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : undefined;
      const duration =
        typeof obj.duration === 'number' && Number.isFinite(obj.duration) && obj.duration > 0
          ? Math.floor(obj.duration)
          : undefined;
      cuts.push({
        bvid: parsed.bvid,
        ...(pageNum ? { page: pageNum } : {}),
        ...(label ? { label } : {}),
        ...(duration ? { duration } : {}),
      });
    }
  }
  return cuts;
}

export function sanitizeImportedSongs(raw: unknown): Song[] {
  if (!Array.isArray(raw)) {
    throw new Error('JSON 顶层必须是歌曲数组 [...]');
  }
  const result: Song[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    const artist = typeof obj.artist === 'string' ? obj.artist.trim() : '';
    if (!title || !artist) continue;

    const rawLang = typeof obj.language === 'string' ? obj.language.trim() : '';
    const language: Language = LANGUAGES.includes(rawLang as Language) ? (rawLang as Language) : '其他';

    const ratingNum = typeof obj.rating === 'number' ? Math.round(obj.rating) : 4;
    const rating = Math.min(5, Math.max(1, ratingNum)) as 1 | 2 | 3 | 4 | 5;

    const tags = Array.isArray(obj.tags)
      ? Array.from(
          new Set(
            obj.tags
              .filter((t): t is string => typeof t === 'string')
              .map((t) => t.trim())
              .filter(Boolean),
          ),
        )
      : [];

    const addedAt =
      typeof obj.addedAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(obj.addedAt.trim())
        ? obj.addedAt.trim()
        : todayDateString();

    result.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : generateSongId(),
      title,
      ...(typeof obj.translatedTitle === 'string' && obj.translatedTitle.trim()
        ? { translatedTitle: obj.translatedTitle.trim() }
        : {}),
      artist,
      ...(typeof obj.coverArtist === 'string' && obj.coverArtist.trim()
        ? { coverArtist: obj.coverArtist.trim() }
        : {}),
      language,
      tags,
      rating,
      ...(typeof obj.note === 'string' && obj.note.trim() ? { note: obj.note.trim() } : {}),
      addedAt,
      bvids: normalizeCuts(obj.bvids),
      pinned: Boolean(obj.pinned),
    });
  }
  return result;
}

function backfillDefaultDurations(stored: Song[]): Song[] {
  const defaultAnthology = DEFAULT_SONGS.find((s) => s.id === 'mit3uri-millennium-20260409');
  if (!defaultAnthology) return stored;
  const durationMap = new Map<string, number>();
  for (const cut of defaultAnthology.bvids) {
    if (cut.duration) {
      durationMap.set(`${cut.bvid}#${cut.page ?? 1}`, cut.duration);
    }
  }
  return stored.map((song) => {
    if (song.id !== defaultAnthology.id) return song;
    return {
      ...song,
      bvids: song.bvids.map((cut) => {
        if (cut.duration && cut.duration > 0) return cut;
        const found = durationMap.get(`${cut.bvid}#${cut.page ?? 1}`);
        return found ? { ...cut, duration: found } : cut;
      }),
    };
  });
}

function loadSongsFromStorage(): Song[] {
  if (typeof window === 'undefined') return DEFAULT_SONGS;
  try {
    // Clear old starter sample list so only the user's new entry shows immediately
    if (window.localStorage.getItem(LEGACY_SONGS_STORAGE_KEY) !== null) {
      window.localStorage.removeItem(LEGACY_SONGS_STORAGE_KEY);
    }
    const raw = window.localStorage.getItem(SONGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SONGS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_SONGS;
    return backfillDefaultDurations(parsed as Song[]);
  } catch {
    return DEFAULT_SONGS;
  }
}

function loadProfileFromStorage(): SiteProfile {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<SiteProfile>;
    // Upgrade the previous generic default profile to 三理Mit3uri branding
    if (!parsed.title || parsed.title.trim() === '我的私藏歌单') {
      return DEFAULT_PROFILE;
    }
    const rawSubtitle = typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : '';
    const subtitle =
      !rawSubtitle || rawSubtitle === '只收藏我最爱的三理 B站歌切与翻唱 · 6 套专属主题随心切换'
        ? DEFAULT_PROFILE.subtitle
        : rawSubtitle;
    return {
      title: parsed.title.trim(),
      subtitle,
      badgeText:
        typeof parsed.badgeText === 'string' && parsed.badgeText.trim()
          ? parsed.badgeText
          : DEFAULT_PROFILE.badgeText,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function useSongStore() {
  const [songs, setSongs] = useState<Song[]>(loadSongsFromStorage);
  const [profile, setProfile] = useState<SiteProfile>(loadProfileFromStorage);

  useEffect(() => {
    try {
      window.localStorage.setItem(SONGS_STORAGE_KEY, JSON.stringify(songs));
    } catch {
      // Ignore quota errors in restricted browsing contexts
    }
  }, [songs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  const addSong = useCallback((input: Omit<Song, 'id' | 'addedAt'> & { addedAt?: string }) => {
    const created: Song = {
      ...input,
      id: generateSongId(),
      addedAt: input.addedAt ?? todayDateString(),
    };
    setSongs((prev) => [created, ...prev]);
    return created;
  }, []);

  const updateSong = useCallback((id: string, patch: Partial<Omit<Song, 'id'>>) => {
    setSongs((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);

  const deleteSong = useCallback((id: string) => {
    setSongs((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const togglePin = useCallback((id: string) => {
    setSongs((prev) => prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s)));
  }, []);

  const setRating = useCallback((id: string, rating: 1 | 2 | 3 | 4 | 5) => {
    setSongs((prev) => prev.map((s) => (s.id === id ? { ...s, rating } : s)));
  }, []);

  const importSongs = useCallback((incoming: Song[], mode: 'replace' | 'merge') => {
    if (mode === 'replace') {
      setSongs(incoming);
      return incoming.length;
    }
    let addedCount = 0;
    setSongs((prev) => {
      const existingKeys = new Set(prev.map((s) => `${s.title.toLowerCase()}::${s.artist.toLowerCase()}`));
      const existingIds = new Set(prev.map((s) => s.id));
      const toAdd: Song[] = [];
      for (const item of incoming) {
        const key = `${item.title.toLowerCase()}::${item.artist.toLowerCase()}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        const safeId = existingIds.has(item.id) ? generateSongId() : item.id;
        existingIds.add(safeId);
        toAdd.push({ ...item, id: safeId });
      }
      addedCount = toAdd.length;
      return [...toAdd, ...prev];
    });
    return addedCount;
  }, []);

  const exportSongsJson = useCallback(() => {
    const content = JSON.stringify(songs, null, 2);
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'songs.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [songs]);

  const resetToDefaults = useCallback(() => {
    setSongs(DEFAULT_SONGS);
  }, []);

  const clearAllSongs = useCallback(() => {
    setSongs([]);
  }, []);

  const updateProfile = useCallback((patch: Partial<SiteProfile>) => {
    setProfile((prev) => ({ ...prev, ...patch }));
  }, []);

  return {
    songs,
    profile,
    addSong,
    updateSong,
    deleteSong,
    togglePin,
    setRating,
    importSongs,
    exportSongsJson,
    resetToDefaults,
    clearAllSongs,
    updateProfile,
  };
}
