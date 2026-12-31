import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Database,
  Palette,
  Plus,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { THEMES } from '../data/themes';
import type { SiteProfile, ThemeId } from '../types/song';

interface HeaderProps {
  profile: SiteProfile;
  songCount: number;
  cutCount: number;
  theme: ThemeId;
  onThemeChange: (id: ThemeId) => void;
  onShufflePlay: () => void;
  onOpenAdd: () => void;
  onOpenDataManager: () => void;
}

const SOCIAL_LINKS = [
  {
    name: 'B站个人空间',
    url: 'https://space.bilibili.com/2030198123',
    icon: './assets/icons/bilibili_logo_padded.png',
    pillClass: 'bg-sky-500/10 text-ink border-sky-500/35 hover:bg-sky-500/20 hover:border-sky-500/55',
  },
  {
    name: '直播间',
    url: 'https://live.bilibili.com/1967216004',
    icon: './assets/icons/bilibili_logo_padded.png',
    pillClass: 'bg-pink-500/10 text-ink border-pink-500/35 hover:bg-pink-500/20 hover:border-pink-500/55',
  },
];

export function Header({
  profile,
  songCount,
  cutCount,
  theme,
  onThemeChange,
  onShufflePlay,
  onOpenAdd,
  onOpenDataManager,
}: HeaderProps) {
  const [themeOpen, setThemeOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!themeOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setThemeOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setThemeOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [themeOpen]);

  const currentTheme = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  return (
    <header className="glass-panel rounded-3xl shadow-soft relative z-30 overflow-visible">
      {/* Top Illustrated Hero Banner */}
      <div className="relative h-48 sm:h-64 md:h-72 rounded-t-3xl overflow-hidden bg-base">
        <img
          src={currentTheme.banner}
          alt={`三理Mit3uri - ${currentTheme.name} 主题头图`}
          className="w-full h-full object-cover object-top transition-opacity duration-500 select-none"
        />
        {/* Smooth gradient fade into surface card below */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(to bottom, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0) 60%, rgb(var(--bg-surface) / 0.85) 94%, rgb(var(--bg-surface) / 0.98) 100%)',
          }}
        />
        {/* Top-left subtle theme indicator badge */}
        <div className="absolute top-3.5 left-3.5 sm:top-4 sm:left-4 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface/80 backdrop-blur-md border border-line/70 text-[11px] font-medium text-ink shadow-sm">
          <Sparkles className="w-3 h-3 text-accent" />
          <span>{currentTheme.name}</span>
        </div>
      </div>

      {/* Content Area beneath Banner */}
      <div className="px-5 sm:px-7 pb-5 sm:pb-6 pt-0 relative space-y-4">
        {/* Row 1: Overlapping Mit3uri Avatar + Full-width Title & Subtitle */}
        <div className="flex flex-col sm:flex-row sm:items-end gap-3.5 sm:gap-5 -mt-12 sm:-mt-16">
          <div className="shrink-0 w-20 h-20 sm:w-28 sm:h-28 rounded-full ring-4 ring-surface shadow-soft overflow-hidden bg-surface mit3uri-avatar">
            <img
              src="./mit3uri.webp"
              alt="三理Mit3uri 头像"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex-1 min-w-0 sm:pb-1">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-0.5 rounded-full bg-accent-soft text-accent border border-accent/20">
                <Sparkles className="w-3 h-3" />
                {profile.badgeText}
              </span>
              <span className="text-xs text-muted">
                已精选 <strong className="text-ink font-semibold">{songCount}</strong> 首 ·{' '}
                <strong className="text-ink font-semibold">{cutCount}</strong> 个 B站歌切
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink break-words">
              {profile.title}
            </h1>
            <p className="text-xs sm:text-sm text-muted mt-1 leading-relaxed">
              {profile.subtitle}
            </p>
          </div>
        </div>

        {/* Row 2: Official Social Pills (left) + Action Bar (right) */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pt-2 border-t border-line/60">
          <div className="flex flex-wrap items-center gap-2">
            {SOCIAL_LINKS.map((link) => (
              <a
                key={link.name}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-transform hover:scale-105 ${link.pillClass}`}
              >
                <img
                  src={link.icon}
                  alt={link.name}
                  className="w-3.5 h-3.5 object-contain"
                />
                <span>{link.name}</span>
              </a>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Theme Switcher (6 official Mit3uri themes) */}
            <div className="relative" ref={popoverRef}>
              <button
                type="button"
                onClick={() => setThemeOpen((v) => !v)}
                aria-expanded={themeOpen}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-surface hover:bg-surface-hover border border-line text-ink transition-colors shadow-sm"
              >
                <Palette className="w-4 h-4 text-accent" />
                <span>{currentTheme.name}</span>
                <span className="flex items-center -space-x-1 ml-0.5">
                  {currentTheme.swatches.map((hex, i) => (
                    <span
                      key={i}
                      className="w-2.5 h-2.5 rounded-full border border-black/15"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </span>
              </button>

              {themeOpen && (
                <div className="absolute left-0 sm:left-auto sm:right-0 mt-2 w-64 rounded-2xl bg-surface-elevated border border-line shadow-soft p-2 z-50 animate-fade-up">
                  <div className="px-2.5 py-1.5 text-xs font-medium text-muted">
                    三理专属主题（6 套皮肤）
                  </div>
                  <div className="space-y-1">
                    {THEMES.map((item) => {
                      const active = item.id === theme;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onThemeChange(item.id);
                            setThemeOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                            active
                              ? 'bg-accent-soft text-accent font-medium'
                              : 'hover:bg-surface-hover text-ink'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="flex items-center -space-x-1 shrink-0">
                              {item.swatches.map((hex, idx) => (
                                <span
                                  key={idx}
                                  className="w-3.5 h-3.5 rounded-full border border-black/15 shadow-sm"
                                  style={{ backgroundColor: hex }}
                                />
                              ))}
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm leading-tight truncate">{item.name}</div>
                              <div className="text-[11px] text-muted truncate">
                                {item.description}
                              </div>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 text-accent" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onShufflePlay}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-surface hover:bg-surface-hover border border-line text-ink transition-colors shadow-sm"
            >
              <Shuffle className="w-4 h-4 text-accent-2" />
              <span>随便听听</span>
            </button>

            <button
              type="button"
              onClick={onOpenDataManager}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium bg-surface hover:bg-surface-hover border border-line text-ink transition-colors shadow-sm"
            >
              <Database className="w-4 h-4 text-muted" />
              <span>数据管理</span>
            </button>

            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-accent to-accent-2 text-accent-ink hover:opacity-95 active:scale-[0.98] transition-all shadow-glow"
            >
              <Plus className="w-4 h-4" />
              <span>添加歌曲</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
