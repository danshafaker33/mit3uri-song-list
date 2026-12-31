import { useState } from 'react';
import {
  Copy,
  Edit3,
  Film,
  Headphones,
  Pin,
  Play,
  Plus,
  Quote,
  RotateCcw,
  Star,
  Trash2,
  Tv,
} from 'lucide-react';
import type { Song } from '../types/song';
import { getBiliCoverProxyUrl } from '../utils/bili';

interface SongListProps {
  songs: Song[];
  totalSongsCount: number;
  currentSongId: string | null;
  isPaused: boolean;
  onPlay: (song: Song) => void;
  onWatchVideo: (song: Song) => void;
  onCopy: (song: Song) => void;
  onTogglePin: (id: string) => void;
  onSetRating: (id: string, rating: 1 | 2 | 3 | 4 | 5) => void;
  onEdit: (song: Song) => void;
  onDelete: (song: Song) => void;
  onTagClick: (tag: string) => void;
  onResetFilters: () => void;
  onOpenAdd: () => void;
}

export function SongList({
  songs,
  totalSongsCount,
  currentSongId,
  isPaused,
  onPlay,
  onWatchVideo,
  onCopy,
  onTogglePin,
  onSetRating,
  onEdit,
  onDelete,
  onTagClick,
  onResetFilters,
  onOpenAdd,
}: SongListProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (songs.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-10 sm:p-14 text-center shadow-card">
        <div className="w-20 h-20 mx-auto rounded-2xl overflow-hidden bg-accent-soft flex items-center justify-center mb-4 shadow-sm">
          <img
            src="./assets/emoticons/emoticon_oops.webp"
            alt="没有找到歌曲"
            className="w-full h-full object-cover"
          />
        </div>
        <h3 className="text-lg font-semibold text-ink">
          {totalSongsCount === 0 ? '歌单还是空的' : '没有找到符合条件的歌曲'}
        </h3>
        <p className="text-sm text-muted mt-1.5 mb-5">
          {totalSongsCount === 0
            ? '点击下方按钮添加你的第一首 B站歌切或翻唱收藏吧'
            : '试试调整搜索词、清空标签筛选，或者直接添加一首新歌'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {totalSongsCount > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-surface border border-line text-ink hover:bg-surface-hover transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>重置筛选</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-semibold bg-gradient-to-r from-accent to-accent-2 text-accent-ink shadow-glow hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>添加歌曲</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <section className="space-y-3" aria-label="歌曲列表">
      <div className="flex items-center justify-between px-1">
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
          <img
            src="./assets/emoticons/emoticon_surprise.webp"
            alt="三理表情"
            className="w-7 h-7 rounded-full object-cover shadow-sm"
          />
          <span>精选歌单</span>
          <span className="text-xs font-normal text-muted hidden sm:inline">
            点击封面或歌名默认进入后台听歌模式
          </span>
        </div>
        <span className="text-xs text-muted">共 {songs.length} 首</span>
      </div>

      {songs.map((song) => {
        const isPlaying = currentSongId === song.id;
        const isCurrentPaused = isPlaying && isPaused;
        const canPlay = song.bvids.length > 0;
        const isConfirmingDelete = confirmDeleteId === song.id;
        const coverSrc = canPlay ? getBiliCoverProxyUrl(song.bvids[0]) : './mit3uri.webp';

        return (
          <article
            key={song.id}
            className={`glass-panel rounded-2xl p-4 sm:p-5 transition-all duration-200 hover:shadow-soft group ${
              isPlaying
                ? 'ring-2 ring-accent/70 bg-accent-soft/35'
                : 'hover:border-accent/40'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start gap-3.5 sm:gap-4">
              {/* Left: Bilibili Video Cover Preview Thumbnail */}
              <div className="flex items-end justify-between sm:block shrink-0 gap-3">
                <button
                  type="button"
                  disabled={!canPlay}
                  onClick={() => onPlay(song)}
                  aria-label={
                    !canPlay
                      ? `暂无歌切：${song.title}`
                      : isCurrentPaused
                        ? `继续听歌：${song.title}`
                        : isPlaying
                          ? `暂停听歌：${song.title}`
                          : `听歌：${song.title}`
                  }
                  className={`relative w-32 h-20 sm:w-40 sm:h-[6rem] rounded-xl overflow-hidden border border-line/70 shadow-sm shrink-0 group/cover transition-all ${
                    isPlaying
                      ? isCurrentPaused
                        ? 'ring-2 ring-accent/45'
                        : 'ring-2 ring-accent shadow-glow'
                      : canPlay
                        ? 'hover:shadow-md hover:border-accent/50'
                        : 'opacity-75 cursor-not-allowed'
                  }`}
                >
                  <img
                    src={coverSrc}
                    alt={`${song.title} 封面预览`}
                    loading="lazy"
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (!img.dataset.fallback) {
                        img.dataset.fallback = '1';
                        img.src = './mit3uri.webp';
                      }
                    }}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover/cover:scale-105"
                  />

                  {/* Subtle dark scrim + centered frosted play/equalizer icon */}
                  <span
                    className={`absolute inset-0 flex items-center justify-center transition-colors ${
                      isPlaying
                        ? 'bg-black/25'
                        : canPlay
                          ? 'bg-black/0 group-hover/cover:bg-black/30'
                          : 'bg-black/20'
                    }`}
                  >
                    <span
                      className={`w-10 h-10 rounded-full flex items-center justify-center backdrop-blur-md border transition-transform ${
                        isPlaying
                          ? isCurrentPaused
                            ? 'bg-black/55 border-white/40 text-white/90 group-hover/cover:scale-105 group-hover/cover:bg-accent/85'
                            : 'bg-accent/90 border-white/40 text-accent-ink shadow-glow'
                          : 'bg-black/45 border-white/40 text-white group-hover/cover:scale-110 group-hover/cover:bg-accent/90'
                      }`}
                    >
                      {isPlaying ? (
                        <span
                          className="inline-flex items-end gap-[3px] h-4"
                          aria-label={isCurrentPaused ? '已暂停' : '正在播放'}
                        >
                          <span
                            className="eq-bar"
                            style={isCurrentPaused ? { animation: 'none', transform: 'scaleY(0.35)' } : undefined}
                          />
                          <span
                            className="eq-bar"
                            style={isCurrentPaused ? { animation: 'none', transform: 'scaleY(0.55)' } : undefined}
                          />
                          <span
                            className="eq-bar"
                            style={isCurrentPaused ? { animation: 'none', transform: 'scaleY(0.4)' } : undefined}
                          />
                        </span>
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" />
                      )}
                    </span>
                  </span>
                </button>

                {/* Mobile quick star display */}
                <div className="flex sm:hidden items-center gap-0.5">
                  {([1, 2, 3, 4, 5] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onSetRating(song.id, n)}
                      aria-label={`评分为 ${n} 星`}
                      className="p-0.5"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          n <= song.rating ? 'text-star fill-star' : 'text-line'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              {/* Middle: Song Details */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  {song.pinned && (
                    <span
                      title="已置顶"
                      className="inline-flex items-center gap-0.5 text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent-soft text-accent border border-accent/25"
                    >
                      <Pin className="w-3 h-3" />
                      置顶
                    </span>
                  )}
                  <h2
                    onClick={() => canPlay && onPlay(song)}
                    className={`text-base sm:text-lg font-semibold text-ink tracking-tight ${
                      canPlay ? 'cursor-pointer hover:text-accent transition-colors' : ''
                    }`}
                  >
                    {song.title}
                  </h2>
                  {song.translatedTitle && (
                    <span className="text-sm text-muted">· {song.translatedTitle}</span>
                  )}

                  {/* Desktop clickable 1-5 stars */}
                  <div className="hidden sm:inline-flex items-center gap-0.5 ml-1">
                    {([1, 2, 3, 4, 5] as const).map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onSetRating(song.id, n)}
                        aria-label={`评分为 ${n} 星`}
                        className="p-0.5 hover:scale-110 transition-transform"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            n <= song.rating
                              ? 'text-star fill-star'
                              : 'text-line hover:text-star/60'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Metadata pills */}
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 mt-1.5 text-xs text-muted">
                  <span className="font-medium text-ink/85">{song.artist}</span>
                  {song.coverArtist && (
                    <span className="px-2 py-0.5 rounded-md bg-base/80 border border-line/70">
                      翻唱/UP：{song.coverArtist}
                    </span>
                  )}
                  <span className="px-2 py-0.5 rounded-md bg-accent-soft/70 text-accent font-medium">
                    {song.language}
                  </span>
                  {canPlay ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/10 text-sky-500 font-medium border border-sky-500/20">
                      <Film className="w-3 h-3" />
                      {song.bvids.length} 个歌切
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-md bg-line/40 text-muted">
                      暂无歌切
                    </span>
                  )}
                  <span className="opacity-80">{song.addedAt}</span>
                </div>

                {/* Tags */}
                {song.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {song.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onTagClick(tag)}
                        className="text-[11px] px-2 py-0.5 rounded-full bg-base/75 border border-line/70 text-muted hover:text-accent hover:border-accent/40 transition-colors"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}

                {/* Personal Mood Note */}
                {song.note && (
                  <div className="mt-2.5 flex items-start gap-2 text-xs sm:text-[13px] text-ink/85 bg-base/55 border border-line/60 rounded-xl px-3 py-2 leading-relaxed">
                    <Quote className="w-3.5 h-3.5 text-accent/70 shrink-0 mt-0.5" />
                    <span>{song.note}</span>
                  </div>
                )}
              </div>

              {/* Right: Quick Action Buttons (default: 听歌, secondary: 看视频) */}
              <div className="flex sm:flex-col items-center sm:items-end justify-end gap-1.5 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-line/50">
                <div className="flex flex-wrap items-center justify-end gap-1">
                  {canPlay && (
                    <>
                      <button
                        type="button"
                        onClick={() => onPlay(song)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors border ${
                          isCurrentPaused
                            ? 'bg-base text-muted border-line hover:text-accent hover:border-accent/40'
                            : 'bg-accent-soft text-accent border-transparent hover:bg-accent hover:text-accent-ink'
                        }`}
                      >
                        <Headphones className="w-3.5 h-3.5" />
                        <span>{isCurrentPaused ? '已暂停' : isPlaying ? '听歌中' : '听歌'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onWatchVideo(song)}
                        aria-label={`看视频：${song.title}`}
                        className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-surface border border-line text-muted hover:text-ink hover:border-accent/40 transition-colors"
                      >
                        <Tv className="w-3.5 h-3.5" />
                        <span className="hidden md:inline">看视频</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onCopy(song)}
                    aria-label={`复制 ${song.title}`}
                    className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-hover border border-transparent hover:border-line transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(song.id)}
                    aria-label={song.pinned ? '取消置顶' : '置顶歌曲'}
                    className={`p-1.5 rounded-lg border transition-colors ${
                      song.pinned
                        ? 'text-accent bg-accent-soft border-accent/25'
                        : 'text-muted hover:text-ink hover:bg-surface-hover border-transparent hover:border-line'
                    }`}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(song)}
                    aria-label={`编辑 ${song.title}`}
                    className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-hover border border-transparent hover:border-line transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  {!isConfirmingDelete ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(song.id)}
                      aria-label={`删除 ${song.title}`}
                      className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 border border-transparent hover:border-danger/25 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <div className="inline-flex items-center gap-1 ml-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDelete(song);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1 rounded-lg text-[11px] font-medium bg-danger text-white hover:opacity-90 transition-opacity"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded-lg text-[11px] text-muted hover:text-ink bg-surface border border-line"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
