import type { BiliCut } from '../types/song';

const BVID_REGEX = /(BV[0-9A-Za-z]{10})/;

/**
 * 解析 B站视频链接或裸 BV 号，支持：
 * - BV1hHTuzyEge
 * - https://www.bilibili.com/video/BV1hHTuzyEge/?p=2
 * - https://m.bilibili.com/video/BV1hHTuzyEge?p=3
 */
export function parseBiliInput(raw: string): { bvid: string; page?: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const match = trimmed.match(BVID_REGEX);
  if (!match) return null;

  const bvid = match[1];
  let page: number | undefined;

  try {
    const urlStr = trimmed.startsWith('http') ? trimmed : `https://www.bilibili.com/video/${trimmed}`;
    const url = new URL(urlStr);
    const pParam = url.searchParams.get('p');
    if (pParam) {
      const parsed = Number.parseInt(pParam, 10);
      if (Number.isFinite(parsed) && parsed > 1) {
        page = parsed;
      }
    }
  } catch {
    const pMatch = trimmed.match(/[?&]p=(\d+)/i);
    if (pMatch) {
      const parsed = Number.parseInt(pMatch[1], 10);
      if (Number.isFinite(parsed) && parsed > 1) {
        page = parsed;
      }
    }
  }

  return page ? { bvid, page } : { bvid };
}

export function getBiliEmbedUrl(cut: BiliCut, startSeconds?: number): string {
  const page = cut.page && cut.page > 0 ? cut.page : 1;
  const base = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(cut.bvid)}&page=${page}&high_quality=1&danmaku=0&autoplay=1`;
  if (startSeconds && Number.isFinite(startSeconds) && startSeconds > 0) {
    return `${base}&t=${Math.floor(startSeconds)}`;
  }
  return base;
}

export function getBiliWatchUrl(cut: BiliCut): string {
  const base = `https://www.bilibili.com/video/${encodeURIComponent(cut.bvid)}`;
  return cut.page && cut.page > 1 ? `${base}/?p=${cut.page}` : `${base}/`;
}

export function getBiliAudioProxyUrl(cut: BiliCut): string {
  const page = cut.page && cut.page > 0 ? cut.page : 1;
  return `/api/bili-audio?bvid=${encodeURIComponent(cut.bvid)}&page=${page}`;
}

export function getBiliVideoProxyUrl(cut: BiliCut, qn: 64 | 16 = 64): string {
  const page = cut.page && cut.page > 0 ? cut.page : 1;
  return `/api/bili-audio?bvid=${encodeURIComponent(cut.bvid)}&page=${page}&type=video&qn=${qn}`;
}

export function getBiliCoverProxyUrl(cut: BiliCut): string {
  return `/api/bili-audio?bvid=${encodeURIComponent(cut.bvid)}&type=cover`;
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
