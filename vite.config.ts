import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const BVID_PATTERN = /^BV[0-9A-Za-z]{10}$/;
const BILI_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const BILI_REFERER = 'https://www.bilibili.com/';
const STREAM_CACHE_TTL_MS = 20 * 60 * 1000;
const COVER_CACHE_TTL_MS = 12 * 60 * 60 * 1000;

interface CachedUrls {
  urls: string[];
  expiresAt: number;
}

interface CachedCover {
  pic: string;
  expiresAt: number;
}

const audioUrlCache = new Map<string, CachedUrls>();
const videoUrlCache = new Map<string, CachedUrls>();
const coverUrlCache = new Map<string, CachedCover>();

async function resolveViewData(
  bvid: string,
  page: number,
): Promise<{ cid: number; pic?: string }> {
  const viewResp = await fetch(
    `https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`,
    { headers: { 'User-Agent': BILI_UA, Referer: BILI_REFERER } },
  );
  if (!viewResp.ok) throw new Error(`view api failed: ${viewResp.status}`);
  const viewJson = (await viewResp.json()) as {
    code?: number;
    data?: { cid?: number; pic?: string; pages?: Array<{ page: number; cid: number }> };
  };
  if (viewJson.code !== 0 || !viewJson.data) {
    throw new Error(`view api code: ${viewJson.code}`);
  }
  const pic = viewJson.data.pic?.replace(/^http:/, 'https:');
  if (pic) {
    coverUrlCache.set(bvid, { pic, expiresAt: Date.now() + COVER_CACHE_TTL_MS });
  }
  const pages = viewJson.data.pages ?? [];
  const targetPage = pages.find((p) => p.page === page) ?? pages[0];
  const cid = targetPage?.cid ?? viewJson.data.cid;
  if (!cid) throw new Error('cid not found');
  return { cid, pic };
}

async function resolveCoverUrl(bvid: string): Promise<string> {
  const cached = coverUrlCache.get(bvid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.pic;
  }
  const { pic } = await resolveViewData(bvid, 1);
  if (!pic) throw new Error('cover pic not found');
  return pic;
}

async function resolveVideoUrls(bvid: string, page: number, qn: number): Promise<string[]> {
  const key = `${bvid}#${page}#v${qn}`;
  const cached = videoUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.urls;
  }

  const { cid } = await resolveViewData(bvid, page);
  const headers = { 'User-Agent': BILI_UA, Referer: BILI_REFERER };

  const playResp = await fetch(
    `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&qn=${qn}&fnval=1&platform=html5&high_quality=1`,
    { headers },
  );
  if (!playResp.ok) throw new Error(`playurl video failed: ${playResp.status}`);
  const playJson = (await playResp.json()) as {
    code?: number;
    data?: {
      durl?: Array<{ url?: string; backup_url?: string[] }>;
    };
  };
  if (playJson.code !== 0) throw new Error(`playurl video code: ${playJson.code}`);

  const durl = playJson.data?.durl?.[0];
  const urls: string[] = [];
  if (durl?.url) urls.push(durl.url);
  if (Array.isArray(durl?.backup_url)) {
    for (const bk of durl.backup_url) {
      if (bk) urls.push(bk);
    }
  }
  if (urls.length === 0) throw new Error('no progressive mp4 streams available');

  videoUrlCache.set(key, { urls, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
  return urls;
}

async function resolveAudioUrls(bvid: string, page: number): Promise<string[]> {
  const key = `${bvid}#${page}`;
  const cached = audioUrlCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.urls;
  }

  const { cid } = await resolveViewData(bvid, page);
  const headers = { 'User-Agent': BILI_UA, Referer: BILI_REFERER };

  const playResp = await fetch(
    `https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16&otype=json`,
    { headers },
  );
  if (!playResp.ok) throw new Error(`playurl api failed: ${playResp.status}`);
  const playJson = (await playResp.json()) as {
    code?: number;
    data?: {
      dash?: {
        audio?: Array<{
          baseUrl?: string;
          backupUrl?: string[];
          bandwidth?: number;
        }>;
      };
    };
  };
  if (playJson.code !== 0) throw new Error(`playurl api code: ${playJson.code}`);

  const audioList = [...(playJson.data?.dash?.audio ?? [])].sort(
    (a, b) => (b.bandwidth ?? 0) - (a.bandwidth ?? 0),
  );
  const urls: string[] = [];
  for (const item of audioList) {
    if (item.baseUrl) urls.push(item.baseUrl);
    if (Array.isArray(item.backupUrl)) {
      for (const bk of item.backupUrl) {
        if (bk) urls.push(bk);
      }
    }
  }
  if (urls.length === 0) throw new Error('no dash audio streams available');

  audioUrlCache.set(key, { urls, expiresAt: Date.now() + STREAM_CACHE_TTL_MS });
  return urls;
}

function sendJsonError(res: ServerResponse, status: number, message: string) {
  if (res.headersSent) return;
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error: message }));
}

function handleBiliMediaProxy(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const reqUrl = req.url ?? '';
  if (!reqUrl.startsWith('/api/bili-audio')) {
    next();
    return;
  }

  const parsed = new URL(reqUrl, 'http://localhost');
  if (parsed.pathname !== '/api/bili-audio') {
    next();
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    sendJsonError(res, 405, 'Method not allowed');
    return;
  }

  const bvid = (parsed.searchParams.get('bvid') ?? '').trim();
  if (!BVID_PATTERN.test(bvid)) {
    sendJsonError(res, 400, 'Invalid bvid');
    return;
  }

  const reqType = parsed.searchParams.get('type');
  const controller = new AbortController();
  const abortHandler = () => controller.abort();
  req.on('close', abortHandler);

  if (reqType === 'cover') {
    (async () => {
      try {
        const pic = await resolveCoverUrl(bvid);
        let upstream: Response | null = null;
        for (const candidate of [`${pic}@480w_300h_1c.webp`, pic]) {
          try {
            const resp = await fetch(candidate, {
              headers: { 'User-Agent': BILI_UA, Referer: BILI_REFERER },
              signal: controller.signal,
            });
            if (resp.ok) {
              upstream = resp;
              break;
            }
            await resp.body?.cancel();
          } catch {
            if (controller.signal.aborted) return;
          }
        }
        if (!upstream) {
          coverUrlCache.delete(bvid);
          sendJsonError(res, 502, 'Failed to fetch cover');
          return;
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', upstream.headers.get('content-type') || 'image/webp');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        const contentLength = upstream.headers.get('content-length');
        if (contentLength) res.setHeader('Content-Length', contentLength);
        if (req.method === 'HEAD' || !upstream.body) {
          res.end();
          return;
        }
        const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
        nodeStream.on('error', () => {
          if (!res.writableEnded) res.end();
        });
        nodeStream.pipe(res);
      } catch (err) {
        if (controller.signal.aborted) return;
        sendJsonError(res, 502, err instanceof Error ? err.message : 'Cover proxy error');
      } finally {
        req.off('close', abortHandler);
      }
    })();
    return;
  }

  const pageRaw = Number.parseInt(parsed.searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const isVideo = reqType === 'video';
  const qnRaw = Number.parseInt(parsed.searchParams.get('qn') ?? '64', 10);
  const qn = qnRaw === 16 ? 16 : 64;

  (async () => {
    try {
      const urls = isVideo
        ? await resolveVideoUrls(bvid, page, qn)
        : await resolveAudioUrls(bvid, page);
      const rangeHeader = req.headers.range;
      let upstream: Response | null = null;

      for (const candidate of urls) {
        const fetchHeaders: Record<string, string> = {
          'User-Agent': BILI_UA,
          Referer: BILI_REFERER,
        };
        if (typeof rangeHeader === 'string' && rangeHeader.trim()) {
          fetchHeaders.Range = rangeHeader;
        }
        try {
          const resp = await fetch(candidate, {
            method: req.method === 'HEAD' ? 'HEAD' : 'GET',
            headers: fetchHeaders,
            signal: controller.signal,
          });
          if (resp.ok || resp.status === 206) {
            upstream = resp;
            break;
          }
          await resp.body?.cancel();
        } catch {
          if (controller.signal.aborted) return;
        }
      }

      if (!upstream) {
        if (isVideo) {
          videoUrlCache.delete(`${bvid}#${page}#v${qn}`);
        } else {
          audioUrlCache.delete(`${bvid}#${page}`);
        }
        sendJsonError(res, 502, 'Failed to fetch upstream Bilibili media');
        return;
      }

      res.statusCode = upstream.status;
      res.setHeader('Content-Type', isVideo ? 'video/mp4' : 'audio/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=600');
      const contentRange = upstream.headers.get('content-range');
      if (contentRange) res.setHeader('Content-Range', contentRange);
      const contentLength = upstream.headers.get('content-length');
      if (contentLength) res.setHeader('Content-Length', contentLength);

      if (req.method === 'HEAD' || !upstream.body) {
        res.end();
        return;
      }

      const nodeStream = Readable.fromWeb(upstream.body as Parameters<typeof Readable.fromWeb>[0]);
      nodeStream.on('error', () => {
        if (!res.writableEnded) res.end();
      });
      nodeStream.pipe(res);
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Proxy error';
      sendJsonError(res, 502, msg);
    } finally {
      req.off('close', abortHandler);
    }
  })();
}

function biliAudioProxyPlugin(): Plugin {
  return {
    name: 'bili-audio-proxy',
    configureServer(server) {
      server.middlewares.use(handleBiliMediaProxy);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleBiliMediaProxy);
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), biliAudioProxyPlugin()],
  server: {
    port: 5173,
    open: false,
  },
});
