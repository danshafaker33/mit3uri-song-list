import { useMemo, useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Tag,
} from 'lucide-react';
import type { Language, Song } from '../types/song';

interface StatsOverviewProps {
  songs: Song[];
  selectedLanguage: Language | '全部';
  selectedTag: string | null;
  onSelectLanguage: (lang: Language | '全部') => void;
  onSelectTag: (tag: string | null) => void;
  onSelectArtistSearch: (artist: string) => void;
}

const LANG_COLORS: Record<Language, string> = {
  华语: '#6366f1',
  英语: '#0ea5e9',
  日语: '#ec4899',
  韩语: '#8b5cf6',
  粤语: '#f59e0b',
  其他: '#10b981',
};

export function StatsOverview({
  songs,
  selectedLanguage,
  selectedTag,
  onSelectLanguage,
  onSelectTag,
  onSelectArtistSearch,
}: StatsOverviewProps) {
  const [expanded, setExpanded] = useState(true);
  const [triviaIndex, setTriviaIndex] = useState(0);

  const stats = useMemo(() => {
    const langMap = new Map<Language, number>();
    const artistMap = new Map<string, number>();
    const tagMap = new Map<string, number>();
    let totalCuts = 0;
    let fiveStarCount = 0;
    let pinnedCount = 0;
    let mostCutsSong: Song | null = null;
    let longestNoteSong: Song | null = null;
    let newestSong: Song | null = null;

    for (const song of songs) {
      langMap.set(song.language, (langMap.get(song.language) ?? 0) + 1);
      artistMap.set(song.artist, (artistMap.get(song.artist) ?? 0) + 1);
      for (const tag of song.tags) {
        tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
      }
      totalCuts += song.bvids.length;
      if (song.rating === 5) fiveStarCount += 1;
      if (song.pinned) pinnedCount += 1;

      if (!mostCutsSong || song.bvids.length > mostCutsSong.bvids.length) {
        mostCutsSong = song;
      }
      if (
        song.note &&
        (!longestNoteSong || song.note.length > (longestNoteSong.note?.length ?? 0))
      ) {
        longestNoteSong = song;
      }
      if (!newestSong || song.addedAt > newestSong.addedAt) {
        newestSong = song;
      }
    }

    const langBreakdown = Array.from(langMap.entries()).sort((a, b) => b[1] - a[1]);
    const topArtists = Array.from(artistMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
    const topTags = Array.from(tagMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const trivia: string[] = [];
    if (songs.length === 0) {
      trivia.push('歌单还是空的，点击右上角「添加歌曲」收藏你的第一首 B站歌切吧。');
    } else {
      trivia.push(`歌单共收录 ${songs.length} 首曲目、${totalCuts} 个 B站歌切版本，其中 ${fiveStarCount} 首是你的 5★ 最爱。`);
      if (topArtists[0]) {
        trivia.push(`目前最常收藏的原唱是「${topArtists[0][0]}」（共 ${topArtists[0][1]} 首）。`);
      }
      if (mostCutsSong && mostCutsSong.bvids.length > 1) {
        trivia.push(`《${mostCutsSong.title}》是你收藏版本最多的歌，共有 ${mostCutsSong.bvids.length} 个 B站歌切！`);
      }
      if (langBreakdown[0]) {
        const pct = Math.round((langBreakdown[0][1] / songs.length) * 100);
        trivia.push(`「${langBreakdown[0][0]}」曲目占比最高，占了全部收藏的 ${pct}%。`);
      }
      if (newestSong) {
        trivia.push(`最近收藏的是《${newestSong.title}》（${newestSong.addedAt}）。`);
      }
      if (pinnedCount > 0) {
        trivia.push(`你置顶了 ${pinnedCount} 首压箱底循环曲目。`);
      }
      if (longestNoteSong) {
        trivia.push(`写下最长听歌心情的是《${longestNoteSong.title}》（${longestNoteSong.note?.length ?? 0} 字）。`);
      }
    }

    return {
      totalCuts,
      fiveStarCount,
      langBreakdown,
      topArtists,
      topTags,
      trivia,
    };
  }, [songs]);

  const currentTrivia = stats.trivia[triviaIndex % stats.trivia.length];

  return (
    <section className="glass-panel rounded-2xl shadow-card overflow-hidden">
      <div className="flex items-center justify-between px-4 sm:px-5 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <BarChart3 className="w-4 h-4 text-accent" />
          <span>歌单概览</span>
          <span className="text-xs font-normal text-muted hidden sm:inline">
            点击语种、原唱或标签可快速筛选
          </span>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="inline-flex items-center gap-1 text-xs text-muted hover:text-ink transition-colors px-2 py-1 rounded-lg hover:bg-surface-hover"
        >
          <span>{expanded ? '收起' : '展开'}</span>
          {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {expanded && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 px-4 sm:px-5 pb-4 pt-1">
          {/* Card 1: Language Breakdown */}
          <div className="rounded-xl bg-base/60 border border-line/70 p-3.5">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-xs font-semibold text-ink">语种分布</span>
              <span className="text-[11px] text-muted">{stats.langBreakdown.length} 个语种</span>
            </div>

            {songs.length > 0 ? (
              <>
                <div className="h-2.5 rounded-full overflow-hidden flex bg-line/40 mb-3">
                  {stats.langBreakdown.map(([lang, count]) => (
                    <button
                      key={lang}
                      type="button"
                      title={`${lang}: ${count} 首`}
                      onClick={() =>
                        onSelectLanguage(selectedLanguage === lang ? '全部' : lang)
                      }
                      style={{
                        width: `${(count / songs.length) * 100}%`,
                        backgroundColor: LANG_COLORS[lang],
                      }}
                      className="h-full transition-opacity hover:opacity-80"
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {stats.langBreakdown.map(([lang, count]) => {
                    const active = selectedLanguage === lang;
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => onSelectLanguage(active ? '全部' : lang)}
                        className={`inline-flex items-center gap-1.5 text-xs px-2 py-0.5 rounded-full border transition-colors ${
                          active
                            ? 'bg-accent-soft border-accent/40 text-accent font-medium'
                            : 'bg-surface/80 border-line/70 text-ink hover:border-accent/30'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: LANG_COLORS[lang] }}
                        />
                        <span>{lang}</span>
                        <span className="text-muted">{count}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <p className="text-xs text-muted">暂无数据</p>
            )}
          </div>

          {/* Card 2: Top Artists & Tags */}
          <div className="rounded-xl bg-base/60 border border-line/70 p-3.5 space-y-2.5">
            <div>
              <div className="text-xs font-semibold text-ink mb-1.5">常听原唱</div>
              <div className="flex flex-wrap gap-1.5">
                {stats.topArtists.length > 0 ? (
                  stats.topArtists.map(([artist, count]) => (
                    <button
                      key={artist}
                      type="button"
                      onClick={() => onSelectArtistSearch(artist)}
                      className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-surface/80 border border-line/70 text-ink hover:border-accent/40 hover:text-accent transition-colors"
                    >
                      <span className="max-w-[9rem] truncate">{artist}</span>
                      {count > 1 && <span className="text-muted text-[11px]">{count}</span>}
                    </button>
                  ))
                ) : (
                  <span className="text-xs text-muted">暂无</span>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1 text-xs font-semibold text-ink mb-1.5">
                <Tag className="w-3 h-3 text-accent-2" />
                <span>热门标签</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {stats.topTags.length > 0 ? (
                  stats.topTags.map(([tag, count]) => {
                    const active = selectedTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => onSelectTag(active ? null : tag)}
                        className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border transition-colors ${
                          active
                            ? 'bg-accent text-accent-ink border-accent'
                            : 'bg-surface/80 border-line/70 text-muted hover:text-ink hover:border-accent/30'
                        }`}
                      >
                        <span>#{tag}</span>
                        <span className="opacity-70 text-[11px]">{count}</span>
                      </button>
                    );
                  })
                ) : (
                  <span className="text-xs text-muted">暂无标签</span>
                )}
              </div>
            </div>
          </div>

          {/* Card 3: Did You Know Trivia */}
          <div className="rounded-xl bg-gradient-to-br from-accent-soft/80 to-base/70 border border-accent/20 p-3.5 flex flex-col justify-between gap-2">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
                  <img
                    src="./assets/emoticons/emoticon_glasses.webp"
                    alt="三理表情"
                    className="w-6 h-6 rounded-full object-cover shadow-sm"
                  />
                  <span>你知道吗？</span>
                </span>
                {stats.trivia.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setTriviaIndex((i) => i + 1)}
                    className="inline-flex items-center gap-1 text-[11px] text-accent hover:opacity-80 transition-opacity px-2 py-0.5 rounded-full bg-surface/70 border border-accent/20"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>换一条</span>
                  </button>
                )}
              </div>
              <p className="text-xs sm:text-[13px] text-ink leading-relaxed">
                {currentTrivia}
              </p>
            </div>
            <div className="text-[11px] text-muted">
              5★ 最爱 {stats.fiveStarCount} 首 · 共 {stats.totalCuts} 个 B站歌切
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
