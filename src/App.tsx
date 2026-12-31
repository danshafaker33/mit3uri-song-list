import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BiliPlayerDock } from './components/BiliPlayerDock';
import { DataManagerModal } from './components/DataManagerModal';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { SongFormModal } from './components/SongFormModal';
import { SongList } from './components/SongList';
import { StatsOverview } from './components/StatsOverview';
import { Toast } from './components/Toast';
import { getInitialTheme, THEME_STORAGE_KEY, THEMES } from './data/themes';
import { useSongStore } from './hooks/useSongStore';
import type {
  Language,
  PlayerView,
  PlayMode,
  Song,
  SortKey,
  ThemeId,
  ToastMessage,
} from './types/song';

export function App() {
  const {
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
  } = useSongStore();

  // Theme state
  const [theme, setTheme] = useState<ThemeId>(getInitialTheme);
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Set custom 三理Mit3uri cursors using BASE_URL so both dev and subpath deploys work
  useEffect(() => {
    const root = document.documentElement;
    const base = import.meta.env.BASE_URL;
    root.style.setProperty('--cursor-normal', `url("${base}assets/cursor/normal.png?v=2"), auto`);
    root.style.setProperty('--cursor-pointer', `url("${base}assets/cursor/pointer_new.png"), pointer`);
    root.style.setProperty('--cursor-text', `url("${base}assets/cursor/text_new.png"), text`);

    // Preload all 6 theme banner artworks for smooth switching
    for (const t of THEMES) {
      const img = new Image();
      img.src = t.banner;
    }
  }, []);

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [selectedLanguage, setSelectedLanguage] = useState<Language | '全部'>('全部');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [onlyFiveStar, setOnlyFiveStar] = useState(false);
  const [onlyPinned, setOnlyPinned] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('default');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [dataManagerOpen, setDataManagerOpen] = useState(false);

  // Player state (defaults to background audio-only listening)
  const [currentSongId, setCurrentSongId] = useState<string | null>(null);
  const [cutIndex, setCutIndex] = useState(0);
  const [playerView, setPlayerView] = useState<PlayerView>('audio');
  const [playMode, setPlayMode] = useState<PlayMode>('loop');
  const [isPaused, setIsPaused] = useState(false);

  // Toast
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: ToastMessage['kind'] = 'info') => {
    setToast({ id: Date.now(), text, kind });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Derived data
  const totalCutCount = useMemo(
    () => songs.reduce((sum, s) => sum + s.bvids.length, 0),
    [songs],
  );

  const languageCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of songs) {
      counts[s.language] = (counts[s.language] ?? 0) + 1;
    }
    return counts;
  }, [songs]);

  const allTags = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of songs) {
      for (const t of s.tags) {
        map.set(t, (map.get(t) ?? 0) + 1);
      }
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
      .map(([tag]) => tag);
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = songs.filter((song) => {
      if (selectedLanguage !== '全部' && song.language !== selectedLanguage) return false;
      if (selectedTag && !song.tags.includes(selectedTag)) return false;
      if (onlyFiveStar && song.rating !== 5) return false;
      if (onlyPinned && !song.pinned) return false;
      if (q) {
        const hay = [
          song.title,
          song.translatedTitle ?? '',
          song.artist,
          song.coverArtist ?? '',
          song.language,
          song.note ?? '',
          song.tags.join(' '),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortKey === 'default') {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        return b.addedAt.localeCompare(a.addedAt);
      }
      if (sortKey === 'newest') {
        return b.addedAt.localeCompare(a.addedAt);
      }
      if (sortKey === 'rating') {
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.addedAt.localeCompare(a.addedAt);
      }
      if (sortKey === 'title') {
        return a.title.localeCompare(b.title, 'zh-CN');
      }
      return a.artist.localeCompare(b.artist, 'zh-CN');
    });
    return sorted;
  }, [songs, search, selectedLanguage, selectedTag, onlyFiveStar, onlyPinned, sortKey]);

  const playablePlaylist = useMemo(
    () => filteredSongs.filter((s) => s.bvids.length > 0),
    [filteredSongs],
  );

  // Full song reference even if filtered out while playing
  const currentSong = useMemo(() => {
    if (!currentSongId) return null;
    const found = songs.find((s) => s.id === currentSongId) ?? null;
    return found && found.bvids.length > 0 ? found : null;
  }, [songs, currentSongId]);

  const resetFilters = useCallback(() => {
    setSearch('');
    setSelectedLanguage('全部');
    setSelectedTag(null);
    setOnlyFiveStar(false);
    setOnlyPinned(false);
  }, []);

  // Playback handlers (default to background native audio listening)
  const handlePlaySong = useCallback(
    (song: Song, preferredView: PlayerView = 'audio') => {
      if (song.bvids.length === 0) {
        showToast('这首歌还没有绑定 B站歌切链接', 'error');
        return;
      }
      if (currentSongId === song.id) {
        if (preferredView === 'audio' && playerView === 'audio') {
          setIsPaused((p) => !p);
        } else {
          setPlayerView(preferredView);
          setIsPaused(false);
        }
        return;
      }
      setCurrentSongId(song.id);
      setCutIndex(0);
      setPlayerView(preferredView);
      setIsPaused(false);
    },
    [currentSongId, playerView, showToast],
  );

  const handleSelectQueueSong = useCallback((song: Song) => {
    setCurrentSongId(song.id);
    setCutIndex(0);
    setIsPaused(false);
  }, []);

  const handleShufflePlay = useCallback(() => {
    const pool = playablePlaylist.length > 0 ? playablePlaylist : songs.filter((s) => s.bvids.length > 0);
    if (pool.length === 0) {
      showToast('当前没有可播放的 B站歌切', 'error');
      return;
    }
    if (pool.length === 1 && pool[0].bvids.length > 1) {
      const onlySong = pool[0];
      const candidates = onlySong.bvids
        .map((_, idx) => idx)
        .filter((idx) => (currentSongId === onlySong.id ? idx !== cutIndex : true));
      const randomIdx = candidates[Math.floor(Math.random() * candidates.length)];
      const cutLabel = onlySong.bvids[randomIdx].label || `P${randomIdx + 1}`;
      setCurrentSongId(onlySong.id);
      setCutIndex(randomIdx);
      setIsPaused(false);
      if (!currentSongId) setPlayerView('audio');
      showToast(`随便听听：为你播放 ${cutLabel}`, 'success');
      return;
    }
    const candidates = pool.length > 1 ? pool.filter((s) => s.id !== currentSongId) : pool;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    setCurrentSongId(chosen.id);
    setCutIndex(0);
    setIsPaused(false);
    if (!currentSongId) setPlayerView('audio');
    showToast(`随便听听：为你播放《${chosen.title}》`, 'success');
  }, [playablePlaylist, songs, currentSongId, cutIndex, showToast]);

  const handleNext = useCallback(() => {
    if (playablePlaylist.length === 0) return;
    if (playablePlaylist.length === 1 && currentSong && currentSong.bvids.length > 1) {
      const total = currentSong.bvids.length;
      if (playMode === 'shuffle') {
        const candidates = currentSong.bvids
          .map((_, idx) => idx)
          .filter((idx) => idx !== cutIndex);
        setCutIndex(candidates[Math.floor(Math.random() * candidates.length)]);
      } else {
        setCutIndex((prev) => (prev + 1) % total);
      }
      return;
    }
    if (playMode === 'shuffle' && playablePlaylist.length > 1) {
      const others = playablePlaylist.filter((s) => s.id !== currentSongId);
      const nextSong = others[Math.floor(Math.random() * others.length)];
      setCurrentSongId(nextSong.id);
      setCutIndex(0);
      return;
    }
    const idx = playablePlaylist.findIndex((s) => s.id === currentSongId);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % playablePlaylist.length;
    setCurrentSongId(playablePlaylist[nextIdx].id);
    setCutIndex(0);
  }, [playablePlaylist, currentSong, currentSongId, cutIndex, playMode]);

  const handlePrev = useCallback(() => {
    if (playablePlaylist.length === 0) return;
    if (playablePlaylist.length === 1 && currentSong && currentSong.bvids.length > 1) {
      const total = currentSong.bvids.length;
      setCutIndex((prev) => (prev - 1 + total) % total);
      return;
    }
    const idx = playablePlaylist.findIndex((s) => s.id === currentSongId);
    const prevIdx =
      idx < 0
        ? playablePlaylist.length - 1
        : (idx - 1 + playablePlaylist.length) % playablePlaylist.length;
    setCurrentSongId(playablePlaylist[prevIdx].id);
    setCutIndex(0);
  }, [playablePlaylist, currentSong, currentSongId]);

  const handleCopyTitle = useCallback(
    async (song: Song) => {
      const text = song.title;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已复制《${text}》到剪贴板`, 'success');
      } catch {
        // Fallback copy method
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
        showToast(`已复制《${text}》到剪贴板`, 'success');
      }
    },
    [showToast],
  );

  const handleSaveSong = useCallback(
    (data: Omit<Song, 'id' | 'addedAt'>, editingId: string | null) => {
      if (editingId) {
        updateSong(editingId, data);
        showToast(`已更新《${data.title}》`, 'success');
      } else {
        addSong(data);
        showToast(`已收藏《${data.title}》`, 'success');
      }
    },
    [addSong, updateSong, showToast],
  );

  const handleDeleteSong = useCallback(
    (song: Song) => {
      deleteSong(song.id);
      if (currentSongId === song.id) {
        setCurrentSongId(null);
        setIsPaused(false);
      }
      showToast(`已移除《${song.title}》`, 'info');
    },
    [deleteSong, currentSongId, showToast],
  );

  return (
    <>
      {/* Ambient blurred gradient background */}
      <div className="ambient-bg" aria-hidden="true">
        <div className="ambient-orb ambient-orb-1" />
        <div className="ambient-orb ambient-orb-2" />
        <div className="ambient-orb ambient-orb-3" />
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-9 space-y-5 pb-28">
        <Header
          profile={profile}
          songCount={songs.length}
          cutCount={totalCutCount}
          theme={theme}
          onThemeChange={setTheme}
          onShufflePlay={handleShufflePlay}
          onOpenAdd={() => {
            setEditingSong(null);
            setFormOpen(true);
          }}
          onOpenDataManager={() => setDataManagerOpen(true)}
        />

        <StatsOverview
          songs={songs}
          selectedLanguage={selectedLanguage}
          selectedTag={selectedTag}
          onSelectLanguage={setSelectedLanguage}
          onSelectTag={setSelectedTag}
          onSelectArtistSearch={(artist) => setSearch(artist)}
        />

        <FilterBar
          search={search}
          onSearchChange={setSearch}
          selectedLanguage={selectedLanguage}
          onLanguageChange={setSelectedLanguage}
          languageCounts={languageCounts}
          allTags={allTags}
          selectedTag={selectedTag}
          onTagChange={setSelectedTag}
          onlyFiveStar={onlyFiveStar}
          onToggleFiveStar={() => setOnlyFiveStar((v) => !v)}
          onlyPinned={onlyPinned}
          onTogglePinned={() => setOnlyPinned((v) => !v)}
          sortKey={sortKey}
          onSortChange={setSortKey}
          totalCount={songs.length}
          filteredCount={filteredSongs.length}
          onResetFilters={resetFilters}
        />

        <SongList
          songs={filteredSongs}
          totalSongsCount={songs.length}
          currentSongId={currentSong?.id ?? null}
          isPaused={isPaused}
          onPlay={(song) => handlePlaySong(song, 'audio')}
          onWatchVideo={(song) => handlePlaySong(song, 'modal')}
          onCopy={handleCopyTitle}
          onTogglePin={(id) => togglePin(id)}
          onSetRating={(id, rating) => setRating(id, rating)}
          onEdit={(song) => {
            setEditingSong(song);
            setFormOpen(true);
          }}
          onDelete={handleDeleteSong}
          onTagClick={(tag) => setSelectedTag((prev) => (prev === tag ? null : tag))}
          onResetFilters={resetFilters}
          onOpenAdd={() => {
            setEditingSong(null);
            setFormOpen(true);
          }}
        />

        <footer className="pt-4 pb-2 text-center text-xs text-muted space-y-1">
          <p>
            三理Mit3uri 粉丝自制个人精选歌单 · 视觉素材与灵感源自{' '}
            <a
              href="https://mit3uri.live/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              mit3uri.live
            </a>{' '}
            （开源仓库{' '}
            <a
              href="https://github.com/mit3urifans/mit3uri-song-list"
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent hover:underline"
            >
              mit3urifans/mit3uri-song-list
            </a>
            ）
          </p>
          <p>零服务器纯静态部署 · 支持多版本 B站歌切切换 · 点击「数据管理」导出 JSON 永久保存</p>
        </footer>
      </div>

      {/* Single persistent Bilibili iframe player (modal <-> mini-player <-> audio-only bar) */}
      <BiliPlayerDock
        song={currentSong}
        cutIndex={cutIndex}
        playlist={playablePlaylist}
        view={playerView}
        playMode={playMode}
        isPaused={isPaused}
        onPausedChange={setIsPaused}
        onSelectCut={setCutIndex}
        onSelectSong={handleSelectQueueSong}
        onPrev={handlePrev}
        onNext={handleNext}
        onChangeView={setPlayerView}
        onTogglePlayMode={() =>
          setPlayMode((m) => (m === 'loop' ? 'shuffle' : 'loop'))
        }
        onCopyTitle={handleCopyTitle}
        onClose={() => {
          setCurrentSongId(null);
          setIsPaused(false);
        }}
      />

      <SongFormModal
        open={formOpen}
        editingSong={editingSong}
        existingTags={allTags}
        onClose={() => setFormOpen(false)}
        onSave={handleSaveSong}
      />

      <DataManagerModal
        open={dataManagerOpen}
        profile={profile}
        songCount={songs.length}
        onClose={() => setDataManagerOpen(false)}
        onExportJson={exportSongsJson}
        onImportSongs={importSongs}
        onUpdateProfile={updateProfile}
        onResetDefaults={resetToDefaults}
        onClearAll={clearAllSongs}
        onToast={showToast}
      />

      <Toast toast={toast} />
    </>
  );
}

export default App;
