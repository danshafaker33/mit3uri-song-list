import { ArrowUpDown, Pin, RotateCcw, Search, Star, X } from 'lucide-react';
import type { Language, SortKey } from '../types/song';
import { LANGUAGES } from '../types/song';

interface FilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedLanguage: Language | '全部';
  onLanguageChange: (lang: Language | '全部') => void;
  languageCounts: Record<string, number>;
  allTags: string[];
  selectedTag: string | null;
  onTagChange: (tag: string | null) => void;
  onlyFiveStar: boolean;
  onToggleFiveStar: () => void;
  onlyPinned: boolean;
  onTogglePinned: () => void;
  sortKey: SortKey;
  onSortChange: (key: SortKey) => void;
  totalCount: number;
  filteredCount: number;
  onResetFilters: () => void;
}

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'default', label: '默认排序（置顶优先）' },
  { value: 'newest', label: '最新收藏' },
  { value: 'rating', label: '喜爱星级' },
  { value: 'title', label: '歌名 A-Z' },
  { value: 'artist', label: '原唱 A-Z' },
];

export function FilterBar({
  search,
  onSearchChange,
  selectedLanguage,
  onLanguageChange,
  languageCounts,
  allTags,
  selectedTag,
  onTagChange,
  onlyFiveStar,
  onToggleFiveStar,
  onlyPinned,
  onTogglePinned,
  sortKey,
  onSortChange,
  totalCount,
  filteredCount,
  onResetFilters,
}: FilterBarProps) {
  const hasActiveFilter =
    Boolean(search.trim()) ||
    selectedLanguage !== '全部' ||
    selectedTag !== null ||
    onlyFiveStar ||
    onlyPinned;

  const visibleLanguages: Language[] = LANGUAGES.filter(
    (lang) => (languageCounts[lang] ?? 0) > 0 || selectedLanguage === lang,
  );

  return (
    <section className="glass-panel rounded-2xl p-4 sm:p-5 shadow-card space-y-3.5">
      {/* Row 1: Search + Quick Toggles + Sort */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="搜索歌名、译名、原唱、UP主、标签或心情备注..."
            className="w-full pl-10 pr-9 py-2 rounded-xl bg-base/80 border border-line text-sm text-ink placeholder:text-muted/80 focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-muted hover:text-ink hover:bg-surface-hover transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleFiveStar}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              onlyFiveStar
                ? 'bg-star/15 border-star/50 text-star'
                : 'bg-surface/80 border-line text-muted hover:text-ink hover:border-accent/30'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${onlyFiveStar ? 'fill-current' : ''}`} />
            <span>仅看 5★ 最爱</span>
          </button>

          <button
            type="button"
            onClick={onTogglePinned}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors ${
              onlyPinned
                ? 'bg-accent-soft border-accent/40 text-accent'
                : 'bg-surface/80 border-line text-muted hover:text-ink hover:border-accent/30'
            }`}
          >
            <Pin className="w-3.5 h-3.5" />
            <span>仅看置顶</span>
          </button>

          <div className="relative inline-flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-muted absolute left-3 pointer-events-none" />
            <select
              value={sortKey}
              onChange={(e) => onSortChange(e.target.value as SortKey)}
              aria-label="排序方式"
              className="pl-8 pr-3 py-2 rounded-xl bg-surface/90 border border-line text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/40 cursor-pointer"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Row 2: Languages + Result Count */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onLanguageChange('全部')}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
              selectedLanguage === '全部'
                ? 'bg-accent text-accent-ink border-accent shadow-sm'
                : 'bg-surface/70 border-line text-muted hover:text-ink hover:border-accent/30'
            }`}
          >
            全部 {totalCount}
          </button>
          {visibleLanguages.map((lang) => {
            const active = selectedLanguage === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => onLanguageChange(active ? '全部' : lang)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-all ${
                  active
                    ? 'bg-accent text-accent-ink border-accent shadow-sm'
                    : 'bg-surface/70 border-line text-muted hover:text-ink hover:border-accent/30'
                }`}
              >
                {lang} <span className="opacity-75">{languageCounts[lang] ?? 0}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <span>
            当前显示 <strong className="text-ink font-semibold">{filteredCount}</strong> / {totalCount} 首
          </span>
          {hasActiveFilter && (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 text-accent hover:underline"
            >
              <RotateCcw className="w-3 h-3" />
              <span>重置</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 3: Custom Tags */}
      {allTags.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-line/60">
          <span className="text-[11px] text-muted mr-1">标签：</span>
          {allTags.map((tag) => {
            const active = selectedTag === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => onTagChange(active ? null : tag)}
                className={`px-2.5 py-0.5 rounded-full text-xs border transition-colors ${
                  active
                    ? 'bg-accent-soft border-accent/50 text-accent font-medium'
                    : 'bg-base/60 border-line/70 text-muted hover:text-ink hover:border-accent/30'
                }`}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
