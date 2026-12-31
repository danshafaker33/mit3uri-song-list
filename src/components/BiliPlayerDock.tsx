import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, SyntheticEvent } from 'react';
import {
  Copy,
  ExternalLink,
  Headphones,
  ListMusic,
  Loader2,
  Maximize,
  Maximize2,
  Minimize2,
  Pause,
  PictureInPicture2,
  Play,
  Repeat,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Tv,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PlayerView, PlayMode, Song } from '../types/song';
import {
  formatDuration,
  getBiliAudioProxyUrl,
  getBiliEmbedUrl,
  getBiliVideoProxyUrl,
  getBiliWatchUrl,
} from '../utils/bili';

const VOLUME_STORAGE_KEY = 'my-song-list:volume:v1';
const QUALITY_STORAGE_KEY = 'my-song-list:qn:v1';

type VideoQuality = 64 | 16; // 64 = 720P, 16 = 360P
type ProxyStatus = 'unknown' | 'ok' | 'blocked';

// Cache probe result for the current page session so switching P1-P56 never waits/spins again
let sessionProxyStatus: ProxyStatus = 'unknown';

function detectMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (
    /Android|iPhone|iPad|iPod|Mobile|VivoBrowser|HeyTapBrowser|MiuiBrowser|HuaweiBrowser|UCBrowser|Quark|MQQBrowser|MicroMessenger/i.test(
      ua,
    )
  ) {
    return true;
  }
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
}

function getInitialVolume(): number {
  if (typeof window === 'undefined') return 0.8;
  const raw = window.localStorage.getItem(VOLUME_STORAGE_KEY);
  if (!raw) return 0.8;
  const parsed = Number.parseFloat(raw);
  if (!Number.isFinite(parsed)) return 0.8;
  return Math.min(1, Math.max(0, parsed));
}

function getInitialQuality(): VideoQuality {
  if (typeof window === 'undefined') return 64;
  const raw = window.localStorage.getItem(QUALITY_STORAGE_KEY);
  if (raw === '16') return 16;
  if (raw === '64') return 64;
  return detectMobileDevice() ? 16 : 64;
}

interface TipProps {
  label: string;
  align?: 'center' | 'right';
  children: ReactNode;
}

/**
 * 自定义向上弹出的气泡提示，避免系统原生 title 提示被可爱的自定义鼠标指针遮挡。
 * 使用受控悬停状态 + 点击即收起 + 超时自动消失，避免点击按钮后一直卡住。
 */
function Tip({ label, align = 'center', children }: TipProps) {
  const [open, setOpen] = useState(false);
  const hideTimerRef = useRef<number | null>(null);

  const clearTimer = () => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearTimer();
  }, []);

  const handleEnter = () => {
    clearTimer();
    setOpen(true);
    hideTimerRef.current = window.setTimeout(() => {
      setOpen(false);
      hideTimerRef.current = null;
    }, 2200);
  };

  const handleHide = () => {
    clearTimer();
    setOpen(false);
  };

  const posClass = align === 'right' ? 'right-0' : 'left-1/2 -translate-x-1/2';
  const arrowPosClass = align === 'right' ? 'right-3' : 'left-1/2 -translate-x-1/2';

  return (
    <div
      className="relative inline-flex"
      onMouseEnter={handleEnter}
      onMouseLeave={handleHide}
      onClickCapture={handleHide}
      onBlur={handleHide}
    >
      {children}
      <span
        role="tooltip"
        aria-hidden={!open}
        className={`pointer-events-none transition-all duration-150 absolute bottom-full mb-2.5 ${posClass} px-2.5 py-1 rounded-lg text-[11px] font-medium whitespace-nowrap bg-ink text-base shadow-lg z-[90] ${
          open ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
        }`}
      >
        {label}
        <span
          className={`absolute top-full -mt-1 w-2 h-2 rotate-45 bg-ink ${arrowPosClass}`}
        />
      </span>
    </div>
  );
}

interface BiliPlayerDockProps {
  song: Song | null;
  cutIndex: number;
  playlist: Song[];
  view: PlayerView;
  playMode: PlayMode;
  isPaused: boolean;
  onPausedChange: (paused: boolean) => void;
  onSelectCut: (index: number) => void;
  onSelectSong: (song: Song) => void;
  onPrev: () => void;
  onNext: () => void;
  onChangeView: (view: PlayerView) => void;
  onTogglePlayMode: () => void;
  onCopyTitle: (song: Song) => void;
  onClose: () => void;
}

export function BiliPlayerDock({
  song,
  cutIndex,
  playlist,
  view,
  playMode,
  isPaused,
  onPausedChange,
  onSelectCut,
  onSelectSong,
  onPrev,
  onNext,
  onChangeView,
  onTogglePlayMode,
  onCopyTitle,
  onClose,
}: BiliPlayerDockProps) {
  const [isMobile] = useState<boolean>(detectMobileDevice);
  const [queueOpen, setQueueOpen] = useState(() => !detectMobileDevice());
  const [audioQueueOpen, setAudioQueueOpen] = useState(false);
  const audioQueueRef = useRef<HTMLDivElement>(null);

  // Desktop reuses a single unified <video>; mobile audio mode uses a pure <audio> stream
  // to avoid mobile browser (vivo/Quark/UC/etc.) video hijacking and cut buffering bandwidth ~20x.
  const mediaRef = useRef<HTMLMediaElement | null>(null);
  const videoStageRef = useRef<HTMLDivElement>(null);
  const clickTimerRef = useRef<number | null>(null);
  const [proxyStatus, setProxyStatus] = useState<ProxyStatus>(() => sessionProxyStatus);
  const [mediaFallback, setMediaFallback] = useState(() => sessionProxyStatus === 'blocked');
  const [mediaLoading, setMediaLoading] = useState(false);
  const [nativeDuration, setNativeDuration] = useState<number | null>(null);
  const [volume, setVolume] = useState<number>(getInitialVolume);
  const [isMuted, setIsMuted] = useState(false);
  const [quality, setQuality] = useState<VideoQuality>(getInitialQuality);
  const lastNonZeroVolumeRef = useRef<number>(getInitialVolume() > 0 ? getInitialVolume() : 0.8);
  const pendingResumeSecRef = useRef<number>(0);
  const latestTimeRef = useRef<number>(0);

  // Shared timeline / iframe-fallback state
  const [seekStart, setSeekStart] = useState(0);
  const [seekNonce, setSeekNonce] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [draggingSec, setDraggingSec] = useState<number | null>(null);
  const draggingSecRef = useRef<number | null>(null);
  const prevPausedRef = useRef<boolean>(isPaused);

  const isModal = view === 'modal';
  const isMini = view === 'mini';
  const isAudio = view === 'audio';
  const useNativeMedia = proxyStatus === 'ok' && !mediaFallback;
  const isProbingProxy = proxyStatus === 'unknown' && !mediaFallback;
  const usePureAudioElement = useNativeMedia && isMobile && isAudio;

  const safeCutIndex = song
    ? Math.min(Math.max(0, cutIndex), Math.max(0, song.bvids.length - 1))
    : 0;
  const currentCut = song?.bvids[safeCutIndex];
  const trackKey = song && currentCut ? `${song.id}:${currentCut.bvid}:${currentCut.page ?? 1}` : '';
  const prevTrackKeyRef = useRef<string>(trackKey);
  const prevPureAudioRef = useRef<boolean>(usePureAudioElement);
  const cutDuration =
    useNativeMedia && nativeDuration && nativeDuration > 0
      ? Math.floor(nativeDuration)
      : currentCut?.duration && currentCut.duration > 0
        ? currentCut.duration
        : null;

  // Carry playback timestamp when mobile switches between pure <audio> and <video>
  useLayoutEffect(() => {
    if (prevTrackKeyRef.current !== trackKey) {
      prevTrackKeyRef.current = trackKey;
      prevPureAudioRef.current = usePureAudioElement;
      latestTimeRef.current = 0;
      pendingResumeSecRef.current = 0;
      return;
    }
    if (prevPureAudioRef.current !== usePureAudioElement) {
      prevPureAudioRef.current = usePureAudioElement;
      pendingResumeSecRef.current = latestTimeRef.current;
      if (song && currentCut && useNativeMedia) {
        setMediaLoading(true);
      }
    }
  }, [trackKey, usePureAudioElement, song, currentCut, useNativeMedia]);

  // Persist volume & quality
  useEffect(() => {
    try {
      window.localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
    } catch {
      // Ignore storage errors
    }
    if (volume > 0) {
      lastNonZeroVolumeRef.current = volume;
    }
  }, [volume]);

  useEffect(() => {
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, String(quality));
    } catch {
      // Ignore storage errors
    }
  }, [quality]);

  // Sync media element volume whenever volume / mute / track / element type changes
  useEffect(() => {
    if (mediaRef.current) {
      mediaRef.current.volume = isMuted ? 0 : volume;
      mediaRef.current.muted = isMuted;
    }
  }, [volume, isMuted, useNativeMedia, usePureAudioElement, song?.id, currentCut?.bvid, currentCut?.page, quality]);

  // Reset timeline, fallback & pause state when switching song or cut
  useEffect(() => {
    setSeekStart(0);
    setSeekNonce(0);
    setElapsed(0);
    setNativeDuration(null);
    setMediaFallback(sessionProxyStatus === 'blocked');
    setMediaLoading(sessionProxyStatus !== 'blocked');
    onPausedChange(false);
    setDraggingSec(null);
    draggingSecRef.current = null;
    pendingResumeSecRef.current = 0;
    latestTimeRef.current = 0;
    if (sessionProxyStatus === 'blocked' && isMobile && isAudio) {
      onChangeView('modal');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.id, currentCut?.bvid, currentCut?.page]);

  // One-time fast proxy probe: if the edge node is blocked by Bilibili (e.g. HTTP 412),
  // switch immediately to Bilibili iframe for the whole session without stalling on every cut.
  useEffect(() => {
    if (!song || !currentCut || proxyStatus !== 'unknown') return;
    let cancelled = false;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);
    const probeUrl =
      isMobile && isAudio
        ? getBiliAudioProxyUrl(currentCut)
        : getBiliVideoProxyUrl(currentCut, quality);

    (async () => {
      try {
        const resp = await fetch(probeUrl, {
          headers: { Range: 'bytes=0-1' },
          signal: controller.signal,
        });
        const ct = resp.headers.get('content-type') || '';
        const ok = (resp.ok || resp.status === 206) && /^(audio|video)\//i.test(ct);
        resp.body?.cancel().catch(() => {});
        if (cancelled) return;
        if (ok) {
          sessionProxyStatus = 'ok';
          setProxyStatus('ok');
        } else {
          sessionProxyStatus = 'blocked';
          setProxyStatus('blocked');
          setMediaFallback(true);
          setMediaLoading(false);
          if (isMobile && isAudio) {
            onChangeView('modal');
          }
        }
      } catch {
        if (cancelled) return;
        sessionProxyStatus = 'blocked';
        setProxyStatus('blocked');
        setMediaFallback(true);
        setMediaLoading(false);
        if (isMobile && isAudio) {
          onChangeView('modal');
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timeoutId);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song?.id, currentCut?.bvid, currentCut?.page, proxyStatus, isMobile, isAudio]);

  // Clear pending resume anchor when player closes
  useEffect(() => {
    if (!song) {
      setElapsed(0);
      setSeekStart(0);
      setMediaLoading(false);
      onPausedChange(false);
      pendingResumeSecRef.current = 0;
      latestTimeRef.current = 0;
    }
  }, [song, onPausedChange]);

  // Sync external pause/resume changes (e.g. clicking song card cover) with active native media element
  useEffect(() => {
    const prevPaused = prevPausedRef.current;
    prevPausedRef.current = isPaused;
    if (!song || !currentCut || prevPaused === isPaused) return;

    if (useNativeMedia && mediaRef.current) {
      const el = mediaRef.current;
      if (isPaused) {
        if (!el.paused) el.pause();
      } else if (el.paused && el.readyState >= 1) {
        el.play().catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPaused, useNativeMedia]);

  // Kick-start native media loading/playback on mobile browsers where async mounted elements may stall
  useEffect(() => {
    if (!song || !currentCut || !useNativeMedia || isPaused) return;
    const el = mediaRef.current;
    if (!el) return;
    let cancelled = false;

    if (el.readyState === 0) {
      try {
        el.load();
      } catch {
        // Ignore load errors
      }
    }
    const playPromise = el.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err) => {
        if (!cancelled && err instanceof Error && err.name === 'NotAllowedError') {
          setMediaLoading(false);
          onPausedChange(true);
        }
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey, useNativeMedia, usePureAudioElement, quality]);

  // 8s loading watchdog: never stay stuck spinning on "缓冲中..." on mobile or blocked nodes
  useEffect(() => {
    if (!song || !currentCut || !useNativeMedia || !mediaLoading || isPaused) return;
    const timer = window.setTimeout(() => {
      const el = mediaRef.current;
      if (el && el.readyState >= 2 && !el.paused) {
        setMediaLoading(false);
        return;
      }
      setMediaLoading(false);
      setSeekStart(Math.floor(latestTimeRef.current));
      setSeekNonce((n) => n + 1);
      setMediaFallback(true);
      if (isMobile && isAudio) {
        onChangeView('modal');
      }
    }, 8000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackKey, useNativeMedia, usePureAudioElement, quality, mediaLoading, isPaused, isMobile, isAudio]);

  // Disable fake timer in iframe mode: Bilibili's cross-origin iframe cannot report real playback progress
  useEffect(() => {
    if (!song || !currentCut || !useNativeMedia) return;
    return undefined;
  }, [song?.id, currentCut?.bvid, currentCut?.page, useNativeMedia]);

  // Click-outside or Esc to dismiss upward 分P / queue popover
  useEffect(() => {
    if (!audioQueueOpen) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (audioQueueRef.current && !audioQueueRef.current.contains(e.target as Node)) {
        setAudioQueueOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAudioQueueOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKey);
    };
  }, [audioQueueOpen]);

  // Media Session API for OS keyboard / Bluetooth headphone controls
  useEffect(() => {
    if (!useNativeMedia || !song || !currentCut || !('mediaSession' in navigator)) return;
    const currentLabel = currentCut.label || `版本 ${safeCutIndex + 1}`;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: song.bvids.length > 1 ? currentLabel : song.title,
        artist: song.coverArtist || song.artist,
        album: song.title,
        artwork: [{ src: './mit3uri.webp', sizes: '256x256', type: 'image/webp' }],
      });
      navigator.mediaSession.setActionHandler('play', () => {
        mediaRef.current?.play().catch(() => {});
        onPausedChange(false);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        mediaRef.current?.pause();
        onPausedChange(true);
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => onPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => onNext());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number' && mediaRef.current) {
          mediaRef.current.currentTime = details.seekTime;
          latestTimeRef.current = details.seekTime;
          setElapsed(details.seekTime);
        }
      });
    } catch {
      // Ignore browsers with partial MediaSession support
    }
    return () => {
      try {
        navigator.mediaSession.setActionHandler('play', null);
        navigator.mediaSession.setActionHandler('pause', null);
        navigator.mediaSession.setActionHandler('previoustrack', null);
        navigator.mediaSession.setActionHandler('nexttrack', null);
        navigator.mediaSession.setActionHandler('seekto', null);
      } catch {
        // Ignore
      }
    };
  }, [useNativeMedia, song, currentCut, safeCutIndex, onPrev, onNext, onPausedChange]);

  // Clean up pending single-click delay timer on unmount
  useEffect(() => {
    return () => {
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    if (!song) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isMini) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'Escape' && isModal) {
        if (document.fullscreenElement) return;
        e.preventDefault();
        onChangeView('audio');
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        const delta = e.key === 'ArrowLeft' ? -5 : 5;
        const baseTime =
          useNativeMedia && mediaRef.current && Number.isFinite(mediaRef.current.currentTime)
            ? mediaRef.current.currentTime
            : elapsed;
        const nextTime = cutDuration
          ? Math.min(Math.max(0, baseTime + delta), cutDuration)
          : Math.max(0, baseTime + delta);
        if (useNativeMedia && mediaRef.current) {
          mediaRef.current.currentTime = nextTime;
          latestTimeRef.current = nextTime;
          setElapsed(nextTime);
        } else {
          const sec = Math.floor(nextTime);
          setSeekStart(sec);
          latestTimeRef.current = sec;
          setElapsed(sec);
          setSeekNonce((n) => n + 1);
        }
      } else if (e.key === ' ' && useNativeMedia) {
        e.preventDefault();
        const el = mediaRef.current;
        if (!el) return;
        if (el.paused) {
          el.play().catch(() => {});
          onPausedChange(false);
        } else {
          el.pause();
          onPausedChange(true);
        }
      }
    };

    const handleEnded = () => {
      onNext();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('bilibiliVideoEnded', handleEnded);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('bilibiliVideoEnded', handleEnded);
    };
  }, [song, isModal, isMini, useNativeMedia, elapsed, cutDuration, onChangeView, onPrev, onNext, onPausedChange]);

  useEffect(() => {
    if (!isAudio) {
      setAudioQueueOpen(false);
    }
  }, [isAudio]);

  if (!song || !currentCut || song.bvids.length === 0) return null;

  const commitSeek = (targetSec: number) => {
    const clamped = cutDuration
      ? Math.min(Math.max(0, Math.floor(targetSec)), cutDuration)
      : Math.max(0, Math.floor(targetSec));

    latestTimeRef.current = clamped;
    if (useNativeMedia && mediaRef.current) {
      mediaRef.current.currentTime = clamped;
      setElapsed(clamped);
      if (isPaused) {
        mediaRef.current.play().catch(() => {});
        onPausedChange(false);
      }
    } else {
      setSeekStart(clamped);
      setElapsed(clamped);
      setSeekNonce((n) => n + 1);
      onPausedChange(false);
    }
    setDraggingSec(null);
    draggingSecRef.current = null;
  };

  const togglePause = () => {
    if (useNativeMedia && mediaRef.current) {
      if (isPaused || mediaRef.current.paused) {
        if (mediaRef.current.readyState < 2) {
          setMediaLoading(true);
        }
        mediaRef.current.play().catch((err) => {
          if (err instanceof Error && err.name === 'NotAllowedError') {
            setMediaLoading(false);
            onPausedChange(true);
          }
        });
        onPausedChange(false);
      } else {
        mediaRef.current.pause();
        onPausedChange(true);
      }
      return;
    }

    if (isPaused) {
      setSeekStart(elapsed);
      setSeekNonce((n) => n + 1);
      onPausedChange(false);
    } else {
      onPausedChange(true);
    }
  };

  const handleToggleMute = () => {
    if (isMuted || volume === 0) {
      setIsMuted(false);
      if (volume === 0) {
        setVolume(lastNonZeroVolumeRef.current || 0.8);
      }
    } else {
      setIsMuted(true);
    }
  };

  const handleVolumeChange = (pct: number) => {
    const nextVol = Math.min(1, Math.max(0, pct / 100));
    setVolume(nextVol);
    if (nextVol > 0) {
      setIsMuted(false);
    } else {
      setIsMuted(true);
    }
  };

  const handleSwitchQuality = (nextQn: VideoQuality) => {
    if (nextQn === quality) return;
    const liveTime =
      mediaRef.current && Number.isFinite(mediaRef.current.currentTime)
        ? mediaRef.current.currentTime
        : elapsed;
    pendingResumeSecRef.current = liveTime;
    latestTimeRef.current = liveTime;
    setMediaLoading(true);
    setQuality(nextQn);
  };

  const handleFullscreen = () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const isFs = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
    if (isFs) {
      if (document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
      return;
    }

    const stage = videoStageRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    const vid = (mediaRef.current instanceof HTMLVideoElement
      ? mediaRef.current
      : null) as
      | (HTMLVideoElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
          webkitEnterFullscreen?: () => void;
        })
      | null;

    if (vid?.requestFullscreen) {
      vid.requestFullscreen().catch(() => {
        stage?.requestFullscreen?.().catch(() => {});
      });
    } else if (stage?.requestFullscreen) {
      stage.requestFullscreen().catch(() => {});
    } else if (vid?.webkitRequestFullscreen) {
      vid.webkitRequestFullscreen();
    } else if (vid?.webkitEnterFullscreen) {
      vid.webkitEnterFullscreen();
    }
  };

  // Shared native media handlers for both <audio> (mobile audio mode) and <video>
  const handleMediaLoadedMetadata = (e: SyntheticEvent<HTMLMediaElement>) => {
    const el = e.currentTarget;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setNativeDuration(el.duration);
    }
    el.volume = isMuted ? 0 : volume;
    el.muted = isMuted;
    if (pendingResumeSecRef.current > 0) {
      el.currentTime = Math.min(
        pendingResumeSecRef.current,
        Number.isFinite(el.duration)
          ? Math.max(0, el.duration - 1)
          : pendingResumeSecRef.current,
      );
      pendingResumeSecRef.current = 0;
    }
    if (!isPaused && el.paused) {
      el.play().catch((err) => {
        if (err instanceof Error && err.name === 'NotAllowedError') {
          setMediaLoading(false);
          onPausedChange(true);
        }
      });
    }
  };

  const handleMediaTimeUpdate = (e: SyntheticEvent<HTMLMediaElement>) => {
    if (draggingSecRef.current !== null) return;
    const t = e.currentTarget.currentTime;
    latestTimeRef.current = t;
    if (t > 0 && !e.currentTarget.paused) {
      setMediaLoading(false);
    }
    setElapsed(t);
  };

  const handleMediaEnded = () => {
    if (playlist.length === 1 && song.bvids.length === 1) {
      if (playMode === 'loop' && mediaRef.current) {
        mediaRef.current.currentTime = 0;
        latestTimeRef.current = 0;
        mediaRef.current.play().catch(() => {});
      } else {
        onPausedChange(true);
      }
      return;
    }
    onNext();
  };

  const handleMediaError = () => {
    setMediaLoading(false);
    setSeekStart(Math.floor(latestTimeRef.current || elapsed));
    setSeekNonce((n) => n + 1);
    setMediaFallback(true);
    if (isMobile && isAudio) {
      onChangeView('modal');
    }
  };

  // Delay single click slightly so double-click enters fullscreen instead of being swallowed by pause overlay
  const handleVideoClick = () => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    clickTimerRef.current = window.setTimeout(() => {
      clickTimerRef.current = null;
      togglePause();
    }, 220);
  };

  const handleVideoDoubleClick = () => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    handleFullscreen();
  };

  const effectiveVolPct = isMuted ? 0 : Math.round(volume * 100);
  const VolumeIcon =
    effectiveVolPct === 0 ? VolumeX : effectiveVolPct < 50 ? Volume1 : Volume2;

  const displayTime = draggingSec !== null ? draggingSec : elapsed;
  const progressPct =
    cutDuration && cutDuration > 0
      ? Math.min(100, Math.max(0, (displayTime / cutDuration) * 100))
      : 0;

  const currentPos = playlist.findIndex((s) => s.id === song.id);
  const isMultiPartSolo = playlist.length <= 1 && song.bvids.length > 1;
  const canStepTracks = playlist.length > 1 || song.bvids.length > 1;
  const embedUrl = getBiliEmbedUrl(currentCut, seekStart);
  const audioProxyUrl = getBiliAudioProxyUrl(currentCut);
  const videoProxyUrl = getBiliVideoProxyUrl(currentCut, quality);
  const watchUrl = getBiliWatchUrl(currentCut);
  const currentCutLabel = currentCut.label || `版本 ${safeCutIndex + 1}`;

  const statusBadgeText = isProbingProxy
    ? '检测线路...'
    : isPaused && useNativeMedia
      ? '已暂停'
      : useNativeMedia
        ? mediaLoading
          ? '缓冲中...'
          : usePureAudioElement
            ? '纯音频'
            : quality === 64
              ? '原生 720P'
              : '原生 360P'
        : '外链兼容';

  const renderQueueItems = (onPicked?: () => void) =>
    isMultiPartSolo
      ? song.bvids.map((cut, idx) => {
          const active = idx === safeCutIndex;
          return (
            <button
              key={`${cut.bvid}-${cut.page ?? 1}-${idx}`}
              type="button"
              onClick={() => {
                onSelectCut(idx);
                onPicked?.();
              }}
              className={`w-full text-left px-3 py-2 rounded-xl transition-colors flex items-center gap-2.5 ${
                active
                  ? 'bg-accent-soft text-accent border border-accent/25'
                  : 'hover:bg-surface-hover text-ink border border-transparent'
              }`}
            >
              <span className="text-[11px] font-mono opacity-60 w-5 shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">
                  {cut.label || `版本 ${idx + 1}`}
                </div>
                <div className="text-[11px] text-muted truncate font-mono">
                  {cut.bvid}
                  {cut.page ? ` · P${cut.page}` : ''}
                  {cut.duration ? ` · ${formatDuration(cut.duration)}` : ''}
                </div>
              </div>
              {active && (
                <span
                  className={`inline-flex items-end gap-[2px] h-3 text-accent shrink-0 ${
                    isPaused ? 'opacity-45' : ''
                  }`}
                >
                  <span
                    className="eq-bar"
                    style={isPaused ? { animation: 'none', transform: 'scaleY(0.35)' } : undefined}
                  />
                  <span
                    className="eq-bar"
                    style={isPaused ? { animation: 'none', transform: 'scaleY(0.55)' } : undefined}
                  />
                </span>
              )}
            </button>
          );
        })
      : playlist.map((item, idx) => {
          const active = item.id === song.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSong(item);
                onPicked?.();
              }}
              className={`w-full text-left px-3 py-2 rounded-xl transition-colors flex items-center gap-2.5 ${
                active
                  ? 'bg-accent-soft text-accent border border-accent/25'
                  : 'hover:bg-surface-hover text-ink border border-transparent'
              }`}
            >
              <span className="text-[11px] font-mono opacity-60 w-5 shrink-0">
                {String(idx + 1).padStart(2, '0')}
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium truncate">{item.title}</div>
                <div className="text-[11px] text-muted truncate">
                  {item.artist} · {item.bvids.length} 版本
                </div>
              </div>
              {active && (
                <span
                  className={`inline-flex items-end gap-[2px] h-3 text-accent shrink-0 ${
                    isPaused ? 'opacity-45' : ''
                  }`}
                >
                  <span
                    className="eq-bar"
                    style={isPaused ? { animation: 'none', transform: 'scaleY(0.35)' } : undefined}
                  />
                  <span
                    className="eq-bar"
                    style={isPaused ? { animation: 'none', transform: 'scaleY(0.55)' } : undefined}
                  />
                </span>
              )}
            </button>
          );
        });

  // Shared timeline & volume bar component reused in audio, mini, and modal views
  const renderTimelineAndVolume = (compact?: boolean) => {
    if (!useNativeMedia) {
      return (
        <div className="pt-1.5 border-t border-line/50 text-[11px] text-muted flex items-center gap-1.5">
          {isProbingProxy ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin text-accent shrink-0" />
              <span>正在检测播放线路...</span>
            </>
          ) : (
            <span>
              {isAudio
                ? '当前为 B站外链兼容播放，点击「显示画面」可拖动进度与调节音量'
                : '当前为 B站官方播放器，请在上方画面内点击播放、拖动进度与调节音量'}
            </span>
          )}
        </div>
      );
    }

    return (
      <div
        className={`flex ${
          compact ? 'flex-col gap-1.5' : 'flex-col sm:flex-row sm:items-center gap-2 sm:gap-3'
        } pt-1.5 border-t border-line/50`}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          {cutDuration ? (
            <>
              <span className="text-[11px] font-mono text-muted w-10 text-right shrink-0">
                {formatDuration(displayTime)}
              </span>

              <div className="relative flex-1 flex items-center">
                <input
                  type="range"
                  min={0}
                  max={cutDuration}
                  step={1}
                  value={Math.min(displayTime, cutDuration)}
                  aria-label="播放进度跳转"
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    draggingSecRef.current = val;
                    setDraggingSec(val);
                  }}
                  onPointerUp={(e) => {
                    commitSeek(Number((e.target as HTMLInputElement).value));
                  }}
                  onMouseUp={(e) => {
                    if (draggingSecRef.current !== null) {
                      commitSeek(Number((e.target as HTMLInputElement).value));
                    }
                  }}
                  onTouchEnd={() => {
                    if (draggingSecRef.current !== null) {
                      commitSeek(draggingSecRef.current);
                    }
                  }}
                  onKeyUp={(e) => {
                    if (
                      e.key === 'ArrowLeft' ||
                      e.key === 'ArrowRight' ||
                      e.key === 'Home' ||
                      e.key === 'End'
                    ) {
                      commitSeek(Number((e.target as HTMLInputElement).value));
                    }
                  }}
                  style={{
                    background: `linear-gradient(to right, rgb(var(--accent)) 0%, rgb(var(--accent)) ${progressPct}%, rgb(var(--border-line) / 0.75) ${progressPct}%, rgb(var(--border-line) / 0.75) 100%)`,
                  }}
                  className="audio-progress-slider w-full cursor-pointer"
                />
              </div>

              <span className="text-[11px] font-mono text-muted w-10 shrink-0">
                {formatDuration(cutDuration)}
              </span>

              <Tip label="从头重播">
                <button
                  type="button"
                  onClick={() => commitSeek(0)}
                  aria-label="从头重播"
                  className="p-1 rounded-md text-muted hover:text-accent hover:bg-accent-soft transition-colors shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </Tip>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2 w-full text-[11px] text-muted">
              <span className="font-mono">已播 {formatDuration(displayTime)}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => commitSeek(Math.max(0, elapsed - 15))}
                  className="px-2 py-0.5 rounded-md bg-surface border border-line hover:border-accent/40 hover:text-ink"
                >
                  -15s
                </button>
                <button
                  type="button"
                  onClick={() => commitSeek(elapsed + 15)}
                  className="px-2 py-0.5 rounded-md bg-surface border border-line hover:border-accent/40 hover:text-ink"
                >
                  +15s
                </button>
              </div>
            </div>
          )}
        </div>

        <div
          className={`flex items-center ${
            compact ? 'justify-between' : 'justify-end sm:pl-3 sm:border-l border-line/60'
          } gap-2 shrink-0`}
        >
          <div className="flex items-center gap-1.5">
            <Tip label={effectiveVolPct === 0 ? '取消静音' : '静音'}>
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={effectiveVolPct === 0 ? '取消静音' : '静音'}
                className={`p-1 rounded-md transition-colors ${
                  effectiveVolPct === 0
                    ? 'text-danger bg-danger/10'
                    : 'text-muted hover:text-accent hover:bg-accent-soft'
                }`}
              >
                <VolumeIcon className="w-3.5 h-3.5" />
              </button>
            </Tip>

            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={effectiveVolPct}
              aria-label="音量调节"
              onChange={(e) => handleVolumeChange(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, rgb(var(--accent)) 0%, rgb(var(--accent)) ${effectiveVolPct}%, rgb(var(--border-line) / 0.75) ${effectiveVolPct}%, rgb(var(--border-line) / 0.75) 100%)`,
              }}
              className="audio-progress-slider w-24 sm:w-20 cursor-pointer"
            />

            <span className="text-[11px] font-mono text-muted w-8 text-right shrink-0">
              {effectiveVolPct}%
            </span>
          </div>

          {!compact && !isAudio && (
            <div className="inline-flex items-center rounded-lg border border-line bg-base/80 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => handleSwitchQuality(64)}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 64
                    ? 'bg-accent text-accent-ink font-medium'
                    : 'text-muted hover:text-ink'
                }`}
              >
                720P
              </button>
              <button
                type="button"
                onClick={() => handleSwitchQuality(16)}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  quality === 16
                    ? 'bg-accent text-accent-ink font-medium'
                    : 'text-muted hover:text-ink'
                }`}
              >
                360P
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className={
        isAudio
          ? 'fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-4xl'
          : isMini
            ? 'fixed bottom-4 right-4 z-50 w-[340px] sm:w-[388px] max-w-[calc(100vw-2rem)]'
            : 'fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-sm'
      }
      onClick={(e) => {
        if (isModal && e.target === e.currentTarget) {
          onChangeView('audio');
        }
      }}
    >
      {/* overflow-visible on outer card so custom upward tooltips on the top bar are never clipped */}
      <div
        role="dialog"
        aria-label={`B站播放器 - ${song.title}`}
        className={
          isAudio
            ? 'relative w-full glass-panel rounded-2xl border border-accent/30 shadow-2xl overflow-visible animate-fade-up'
            : isMini
              ? 'relative w-full rounded-2xl bg-surface-elevated border border-line shadow-2xl overflow-visible animate-fade-up'
              : `relative w-full ${
                  queueOpen ? 'max-w-6xl' : 'max-w-4xl'
                } max-h-[92vh] rounded-3xl bg-surface-elevated border border-line shadow-2xl overflow-visible flex flex-col animate-fade-up`
        }
      >
        {/* Modal / Mini Top Bar */}
        {!isAudio && (
          <div
            className={`relative z-20 flex items-center justify-between gap-2 border-b border-line bg-surface/95 ${
              isMini ? 'px-3 py-2 rounded-t-2xl' : 'px-4 sm:px-5 py-3 rounded-t-3xl'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`inline-flex items-end gap-[2px] h-3.5 text-accent shrink-0 ${
                  isPaused ? 'opacity-45' : ''
                }`}
              >
                <span
                  className="eq-bar"
                  style={isPaused ? { animation: 'none', transform: 'scaleY(0.35)' } : undefined}
                />
                <span
                  className="eq-bar"
                  style={isPaused ? { animation: 'none', transform: 'scaleY(0.55)' } : undefined}
                />
                <span
                  className="eq-bar"
                  style={isPaused ? { animation: 'none', transform: 'scaleY(0.4)' } : undefined}
                />
              </span>
              <div className="min-w-0">
                <div
                  className={`font-semibold text-ink truncate ${
                    isMini ? 'text-xs' : 'text-sm sm:text-base'
                  }`}
                >
                  {song.title}
                  {isModal && song.translatedTitle && (
                    <span className="font-normal text-muted ml-1.5 text-xs sm:text-sm">
                      · {song.translatedTitle}
                    </span>
                  )}
                </div>
                {isModal ? (
                  <div className="text-xs text-muted truncate">
                    {song.artist}
                    {song.coverArtist ? ` · 翻唱/UP：${song.coverArtist}` : ''}
                    {song.bvids.length > 1 ? ` · 当前：${currentCutLabel}` : ''}
                    {isMultiPartSolo
                      ? ` · 分P ${safeCutIndex + 1} / ${song.bvids.length}`
                      : currentPos >= 0
                        ? ` · 队列 ${currentPos + 1} / ${playlist.length}`
                        : ''}
                  </div>
                ) : (
                  song.bvids.length > 1 && (
                    <div className="text-[10px] text-muted truncate">{currentCutLabel}</div>
                  )
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {isModal && (
                <>
                  <Tip label="复制歌名">
                    <button
                      type="button"
                      onClick={() => onCopyTitle(song)}
                      aria-label="复制歌名"
                      className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-surface-hover transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </Tip>

                  <Tip label="前往 B站观看 1080P">
                    <a
                      href={watchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="前往 B站原视频"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-sky-500 hover:bg-sky-500/10 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">前往B站</span>
                    </a>
                  </Tip>

                  <Tip label={queueOpen ? '收起播放队列' : '展开播放队列'}>
                    <button
                      type="button"
                      onClick={() => setQueueOpen((v) => !v)}
                      aria-label={queueOpen ? '收起播放队列' : '展开播放队列'}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                        queueOpen
                          ? 'bg-accent-soft text-accent'
                          : 'text-muted hover:text-ink hover:bg-surface-hover'
                      }`}
                    >
                      <ListMusic className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">队列</span>
                    </button>
                  </Tip>
                </>
              )}

              {!(isMobile && !useNativeMedia && !isProbingProxy) && (
                <>
                  <Tip label="收起为底部听歌条（零卡顿）">
                    <button
                      type="button"
                      onClick={() => onChangeView('audio')}
                      aria-label="仅听歌"
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-accent bg-accent-soft/80 hover:bg-accent hover:text-accent-ink transition-colors"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span className={isMini ? 'hidden' : 'hidden sm:inline'}>仅听歌</span>
                    </button>
                  </Tip>

                  <Tip label={isMini ? '展开大窗' : '收起小窗（零卡顿）'}>
                    <button
                      type="button"
                      onClick={() => onChangeView(isMini ? 'modal' : 'mini')}
                      aria-label={isMini ? '展开大窗' : '收起小窗'}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-muted hover:text-ink hover:bg-surface-hover transition-colors"
                    >
                      {isMini ? (
                        <Maximize2 className="w-3.5 h-3.5" />
                      ) : (
                        <>
                          <Minimize2 className="w-3.5 h-3.5" />
                          <span className="hidden sm:inline">收起小窗</span>
                        </>
                      )}
                    </button>
                  </Tip>
                </>
              )}

              <Tip label="关闭播放器" align="right">
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭播放器"
                  className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </Tip>
            </div>
          </div>
        )}

        {/* Main Content: Single persistent media wrapper across ALL 3 views (audio <-> mini <-> modal) */}
        <div
          className={
            isAudio
              ? 'flex flex-col'
              : isMini
                ? 'flex flex-col rounded-b-2xl overflow-hidden'
                : 'flex-1 min-h-0 flex flex-col lg:flex-row rounded-b-3xl overflow-hidden'
          }
        >
          {/* Left / Main column */}
          <div
            className={
              isAudio
                ? 'flex-1 min-w-0 flex flex-col'
                : 'flex-1 min-w-0 flex flex-col bg-surface-elevated'
            }
          >
            {/* Mobile audio mode renders a pure <audio> element (no <video> in DOM, ~2 MB DASH stream) */}
            {/* Desktop keeps a single persistent <video> across audio/mini/modal for 0ms stutter switching */}
            {isProbingProxy ? (
              !isAudio && (
                <div className="relative w-full aspect-video max-h-[66vh] bg-black shrink-0 flex flex-col items-center justify-center gap-2 text-white/80 text-xs">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <span>正在检测播放线路...</span>
                </div>
              )
            ) : usePureAudioElement ? (
              <audio
                ref={(el) => {
                  mediaRef.current = el;
                }}
                key={`audio-${song.id}-${currentCut.bvid}-${currentCut.page ?? 1}`}
                src={audioProxyUrl}
                preload="auto"
                autoPlay={!isPaused}
                onLoadStart={() => setMediaLoading(true)}
                onLoadedMetadata={handleMediaLoadedMetadata}
                onLoadedData={() => setMediaLoading(false)}
                onCanPlay={() => setMediaLoading(false)}
                onCanPlayThrough={() => setMediaLoading(false)}
                onWaiting={() => setMediaLoading(true)}
                onPlaying={() => {
                  setMediaLoading(false);
                  onPausedChange(false);
                }}
                onPause={() => setMediaLoading(false)}
                onTimeUpdate={handleMediaTimeUpdate}
                onEnded={handleMediaEnded}
                onError={handleMediaError}
              />
            ) : (
              <div
                ref={videoStageRef}
                className={
                  isAudio
                    ? 'fixed -left-[9999px] bottom-0 w-[320px] h-[180px] opacity-0 pointer-events-none'
                    : isModal
                      ? 'relative w-full aspect-video max-h-[66vh] bg-black shrink-0 group/video'
                      : 'relative w-full aspect-video bg-black shrink-0 group/video'
                }
              >
                {useNativeMedia ? (
                  <>
                    <video
                      ref={(el) => {
                        mediaRef.current = el;
                      }}
                      key={`video-${song.id}-${currentCut.bvid}-${currentCut.page ?? 1}-${quality}`}
                      src={videoProxyUrl}
                      preload="auto"
                      autoPlay={!isPaused}
                      playsInline
                      controlsList="nodownload"
                      disableRemotePlayback
                      disablePictureInPicture={isMobile}
                      {...({
                        'webkit-playsinline': 'true',
                        'x5-playsinline': 'true',
                        'x5-video-player-type': 'h5-page',
                        'x5-video-orientation': 'portrait',
                      } as Record<string, string>)}
                      onClick={handleVideoClick}
                      onDoubleClick={handleVideoDoubleClick}
                      onLoadStart={() => setMediaLoading(true)}
                      onLoadedMetadata={handleMediaLoadedMetadata}
                      onLoadedData={() => setMediaLoading(false)}
                      onCanPlay={() => setMediaLoading(false)}
                      onCanPlayThrough={() => setMediaLoading(false)}
                      onWaiting={() => setMediaLoading(true)}
                      onPlaying={() => {
                        setMediaLoading(false);
                        onPausedChange(false);
                      }}
                      onPause={() => setMediaLoading(false)}
                      onTimeUpdate={handleMediaTimeUpdate}
                      onEnded={handleMediaEnded}
                      onError={handleMediaError}
                      className="w-full h-full object-contain cursor-pointer"
                    />

                    {/* Subtle overlay when buffering or paused inside video views */}
                    {!isAudio && mediaLoading && !isPaused && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/30 pointer-events-none">
                        <Loader2 className="w-8 h-8 text-white animate-spin" />
                      </div>
                    )}

                    {!isAudio && isPaused && (
                      <button
                        type="button"
                        onClick={handleVideoClick}
                        onDoubleClick={handleVideoDoubleClick}
                        aria-label="继续播放"
                        className="absolute inset-0 flex items-center justify-center bg-black/35 hover:bg-black/45 transition-colors"
                      >
                        <span className="w-14 h-14 rounded-full bg-accent/90 text-accent-ink flex items-center justify-center shadow-glow">
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        </span>
                      </button>
                    )}

                    {/* Fullscreen button on hover in modal/mini */}
                    {!isAudio && (
                      <div className="absolute bottom-2.5 right-2.5 opacity-0 group-hover/video:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleFullscreen();
                          }}
                          aria-label="全屏播放"
                          className="p-2 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition-colors"
                        >
                          <Maximize className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </>
                ) : (
                  <iframe
                    key={`iframe-${song.id}-${currentCut.bvid}-${currentCut.page ?? 1}-${seekNonce}`}
                    src={embedUrl}
                    title={`Bilibili Player - ${song.title} (${currentCut.bvid})`}
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                    referrerPolicy="no-referrer-when-downgrade"
                    className="absolute inset-0 w-full h-full border-0"
                  />
                )}
              </div>
            )}

            {/* Bottom Floating Audio-Only Bar UI */}
            {isAudio && (
              <div className="px-3.5 sm:px-4 pt-2.5 pb-3 space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                  {/* Left: Mit3uri Avatar + Title / Part */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="relative shrink-0 w-10 h-10 rounded-full overflow-hidden ring-2 ring-accent/40 bg-surface">
                      <img
                        src="./mit3uri.webp"
                        alt="三理Mit3uri"
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute inset-0 bg-black/25 flex items-end justify-center gap-[2px] pb-1.5 text-white">
                        <span
                          className="eq-bar !h-2.5 !w-[2px]"
                          style={isPaused ? { animation: 'none', transform: 'scaleY(0.35)' } : undefined}
                        />
                        <span
                          className="eq-bar !h-3 !w-[2px]"
                          style={isPaused ? { animation: 'none', transform: 'scaleY(0.55)' } : undefined}
                        />
                        <span
                          className="eq-bar !h-2 !w-[2px]"
                          style={isPaused ? { animation: 'none', transform: 'scaleY(0.4)' } : undefined}
                        />
                      </span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-xs sm:text-sm font-semibold text-ink truncate">
                          {song.title}
                        </span>
                        <span
                          className={`shrink-0 inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full border ${
                            isPaused
                              ? 'bg-base text-muted border-line'
                              : useNativeMedia
                                ? 'bg-accent-soft text-accent border-accent/25'
                                : 'bg-amber-500/12 text-amber-600 border-amber-500/30'
                          }`}
                        >
                          {(isProbingProxy || (useNativeMedia && mediaLoading && !isPaused)) && (
                            <Loader2 className="w-2.5 h-2.5 animate-spin" />
                          )}
                          <span>{statusBadgeText}</span>
                        </span>
                      </div>
                      <div className="text-[11px] text-muted truncate mt-0.5">
                        {song.bvids.length > 1 ? currentCutLabel : song.artist}
                        {isMultiPartSolo
                          ? ` · 分P ${safeCutIndex + 1} / ${song.bvids.length}`
                          : currentPos >= 0
                            ? ` · 队列 ${currentPos + 1} / ${playlist.length}`
                            : ''}
                      </div>
                    </div>
                  </div>

                  {/* Right: Uniform 32×32 Transport + Drawer + View Switchers */}
                  <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0">
                    <div className="flex items-center gap-1.5">
                      <Tip label={isMultiPartSolo ? '上一P' : '上一首'}>
                        <button
                          type="button"
                          disabled={!canStepTracks}
                          onClick={onPrev}
                          aria-label={isMultiPartSolo ? '上一P' : '上一首'}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-surface hover:bg-surface-hover border border-line text-ink hover:text-accent disabled:opacity-40 transition-colors"
                        >
                          <SkipBack className="w-3.5 h-3.5" />
                        </button>
                      </Tip>

                      {useNativeMedia && (
                        <Tip label={isPaused ? '继续播放' : '暂停播放'}>
                          <button
                            type="button"
                            onClick={togglePause}
                            aria-label={isPaused ? '继续播放' : '暂停播放'}
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-accent text-accent-ink hover:opacity-90 shadow-sm transition-all"
                          >
                            {isPaused ? (
                              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                            ) : (
                              <Pause className="w-3.5 h-3.5 fill-current" />
                            )}
                          </button>
                        </Tip>
                      )}

                      <Tip label={isMultiPartSolo ? '下一P' : '下一首'}>
                        <button
                          type="button"
                          disabled={!canStepTracks}
                          onClick={onNext}
                          aria-label={isMultiPartSolo ? '下一P' : '下一首'}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-accent-soft border border-accent/30 text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-40 transition-colors"
                        >
                          <SkipForward className="w-3.5 h-3.5" />
                        </button>
                      </Tip>

                      <Tip label={playMode === 'loop' ? '当前：顺序循环' : '当前：随机播放'}>
                        <button
                          type="button"
                          onClick={onTogglePlayMode}
                          aria-label={playMode === 'loop' ? '切换随机播放' : '切换顺序循环'}
                          className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${
                            playMode === 'shuffle'
                              ? 'bg-accent-soft border-accent/40 text-accent'
                              : 'bg-surface border-line text-muted hover:text-ink'
                          }`}
                        >
                          {playMode === 'shuffle' ? (
                            <Shuffle className="w-3.5 h-3.5" />
                          ) : (
                            <Repeat className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </Tip>
                    </div>

                    <div className="flex items-center gap-1 pl-1 border-l border-line/70">
                      <div className="relative" ref={audioQueueRef}>
                        <Tip label={isMultiPartSolo ? '展开分P列表' : '展开播放队列'}>
                          <button
                            type="button"
                            onClick={() => setAudioQueueOpen((v) => !v)}
                            aria-expanded={audioQueueOpen}
                            aria-label={isMultiPartSolo ? '选择分P' : '打开播放队列'}
                            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                              audioQueueOpen
                                ? 'bg-accent-soft border-accent/40 text-accent'
                                : 'bg-surface border-line text-ink hover:bg-surface-hover'
                            }`}
                          >
                            <ListMusic className="w-3.5 h-3.5" />
                            <span>{isMultiPartSolo ? '分P' : '队列'}</span>
                          </button>
                        </Tip>

                        {audioQueueOpen && (
                          <div className="absolute bottom-full right-0 mb-3 w-72 sm:w-80 max-h-72 rounded-2xl bg-surface-elevated border border-line shadow-2xl flex flex-col overflow-hidden z-[60] animate-fade-up">
                            <div className="px-3.5 py-2 border-b border-line flex items-center justify-between">
                              <span className="text-xs font-semibold text-ink">
                                {isMultiPartSolo ? '合集分P列表' : '播放队列'}
                              </span>
                              <span className="text-[11px] text-muted">
                                {isMultiPartSolo
                                  ? `${song.bvids.length} 个分P`
                                  : `${playlist.length} 首可播`}
                              </span>
                            </div>
                            <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
                              {renderQueueItems(() => setAudioQueueOpen(false))}
                            </div>
                          </div>
                        )}
                      </div>

                      <Tip label="切换右下角小窗（零卡顿）">
                        <button
                          type="button"
                          onClick={() => onChangeView('mini')}
                          aria-label="切换右下角小窗"
                          className="p-1.5 rounded-lg bg-surface border border-line text-muted hover:text-ink hover:bg-surface-hover transition-colors"
                        >
                          <PictureInPicture2 className="w-3.5 h-3.5" />
                        </button>
                      </Tip>

                      <Tip label="展开视频画面（零卡顿）">
                        <button
                          type="button"
                          onClick={() => onChangeView('modal')}
                          aria-label="显示视频画面"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-surface border border-line text-ink hover:border-accent/40 hover:text-accent transition-colors"
                        >
                          <Tv className="w-3.5 h-3.5" />
                          <span>显示画面</span>
                        </button>
                      </Tip>

                      <Tip label="前往 B站观看 1080P">
                        <a
                          href={watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="前往 B站原视频"
                          className="p-1.5 rounded-lg text-sky-500 hover:bg-sky-500/10 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </Tip>

                      <Tip label="关闭播放器" align="right">
                        <button
                          type="button"
                          onClick={onClose}
                          aria-label="关闭播放器"
                          className="p-1.5 rounded-lg text-muted hover:text-danger hover:bg-danger/10 transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </Tip>
                    </div>
                  </div>
                </div>

                {renderTimelineAndVolume(false)}
              </div>
            )}

            {/* Modal / Mini Unified Controls (synced timeline, volume, pause, quality) */}
            {!isAudio && (
              <div
                className={`bg-surface-elevated border-t border-line ${
                  isMini ? 'px-3 py-2 space-y-2' : 'px-4 sm:px-5 py-3 space-y-2.5'
                }`}
              >
                {/* Version Tabs (hidden when right sidebar already shows >6 parts to avoid clipping) */}
                {isModal && song.bvids.length > 0 && !(queueOpen && song.bvids.length > 6) && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-medium text-muted">
                      {song.bvids.length > 1
                        ? `切换歌切 / 分P（共 ${song.bvids.length} 个）：`
                        : '当前歌切：'}
                    </div>
                    <div
                      className={`flex flex-wrap items-center gap-1.5 ${
                        song.bvids.length > 6 ? 'max-h-24 overflow-y-auto pr-1' : ''
                      }`}
                    >
                      {song.bvids.map((cut, idx) => {
                        const active = idx === safeCutIndex;
                        return (
                          <button
                            key={`${cut.bvid}-${cut.page ?? 1}-${idx}`}
                            type="button"
                            onClick={() => onSelectCut(idx)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition-colors ${
                              active
                                ? 'bg-accent text-accent-ink border-accent font-medium'
                                : 'bg-base/70 border-line text-ink hover:border-accent/40'
                            }`}
                          >
                            <span>{cut.label || `版本 ${idx + 1}`}</span>
                            {song.bvids.length <= 6 && (
                              <span
                                className={`font-mono text-[10px] ${
                                  active ? 'opacity-85' : 'text-muted'
                                }`}
                              >
                                {cut.bvid}
                                {cut.page && cut.page > 1 ? ` P${cut.page}` : ''}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Playback Transport Bar */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Tip label={isMultiPartSolo ? '上一P' : '上一首'}>
                      <button
                        type="button"
                        disabled={!canStepTracks}
                        onClick={onPrev}
                        aria-label={isMultiPartSolo ? '上一P' : '上一首'}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-medium bg-base border border-line text-ink hover:border-accent/40 hover:text-accent disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <SkipBack className="w-3.5 h-3.5" />
                      </button>
                    </Tip>
                    {useNativeMedia && (
                      <Tip label={isPaused ? '继续播放' : '暂停播放'}>
                        <button
                          type="button"
                          onClick={togglePause}
                          aria-label={isPaused ? '继续播放' : '暂停播放'}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-accent text-accent-ink hover:opacity-90 shadow-sm transition-all"
                        >
                          {isPaused ? (
                            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                          ) : (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                      </Tip>
                    )}
                    <Tip label={isMultiPartSolo ? '下一P' : '下一首'}>
                      <button
                        type="button"
                        disabled={!canStepTracks}
                        onClick={onNext}
                        aria-label={isMultiPartSolo ? '下一P' : '下一首'}
                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-xs font-medium bg-accent-soft border border-accent/30 text-accent hover:bg-accent hover:text-accent-ink disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                      </button>
                    </Tip>
                    <Tip label={playMode === 'loop' ? '点击切换随机播放' : '点击切换顺序循环'}>
                      <button
                        type="button"
                        onClick={onTogglePlayMode}
                        aria-label={playMode === 'loop' ? '切换随机播放' : '切换顺序循环'}
                        className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors ${
                          playMode === 'shuffle'
                            ? 'bg-accent-soft border-accent/40 text-accent'
                            : 'bg-base border-line text-muted hover:text-ink'
                        }`}
                      >
                        {playMode === 'shuffle' ? (
                          <Shuffle className="w-3.5 h-3.5" />
                        ) : (
                          <Repeat className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </Tip>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`text-[10px] font-medium px-2 py-0.5 rounded-full border ${
                        isPaused
                          ? 'bg-base text-muted border-line'
                          : useNativeMedia
                            ? 'bg-accent-soft text-accent border-accent/25'
                            : 'bg-amber-500/12 text-amber-600 border-amber-500/30'
                      }`}
                    >
                      {statusBadgeText}
                    </span>

                    {isMini && (
                      <Tip label="前往 B站观看 1080P" align="right">
                        <a
                          href={watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label="前往 B站原视频"
                          className="p-1.5 rounded-lg text-sky-500 hover:bg-sky-500/10 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </Tip>
                    )}
                  </div>
                </div>

                {renderTimelineAndVolume(isMini)}

                {isModal && (useNativeMedia || song.note) && (
                  <div className="text-[11px] text-muted flex flex-wrap items-center justify-between gap-2">
                    {useNativeMedia && (
                      <span className="hidden sm:inline">
                        提示：空格暂停/继续，← / → 快退/快进 5 秒，双击画面全屏
                      </span>
                    )}
                    {song.note && (
                      <span className="truncate max-w-md italic text-ink/70">“{song.note}”</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Queue Panel (on desktop, matches left column height strictly so no empty black bar appears) */}
          {isModal && queueOpen && (
            <aside className="relative w-full lg:w-72 border-t lg:border-t-0 lg:border-l border-line bg-surface max-h-56 lg:max-h-none shrink-0">
              <div className="lg:absolute lg:inset-0 flex flex-col h-full max-h-56 lg:max-h-none">
                <div className="px-4 py-2.5 border-b border-line flex items-center justify-between shrink-0">
                  <span className="text-xs font-semibold text-ink">
                    {isMultiPartSolo ? '合集分P列表' : '播放队列'}
                  </span>
                  <span className="text-[11px] text-muted">
                    {isMultiPartSolo ? `${song.bvids.length} 个分P` : `${playlist.length} 首可播`}
                  </span>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">{renderQueueItems()}</div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
