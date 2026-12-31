export const config = {
  runtime: 'edge',
};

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

export default async function handler(request: Request): Promise<Response> {
  const reqUrl = new URL(request.url);
  const bvid = (reqUrl.searchParams.get('bvid') ?? '').trim();

  if (!BVID_PATTERN.test(bvid)) {
    return new Response(JSON.stringify({ error: 'Invalid bvid' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }

  const reqType = reqUrl.searchParams.get('type');
  if (reqType === 'cover') {
    try {
      const pic = await resolveCoverUrl(bvid);
      for (const candidate of [`${pic}@480w_300h_1c.webp`, pic]) {
        try {
          const resp = await fetch(candidate, {
            headers: { 'User-Agent': BILI_UA, Referer: BILI_REFERER },
          });
          if (resp.ok) {
            const resHeaders = new Headers();
            resHeaders.set('Content-Type', resp.headers.get('content-type') || 'image/webp');
            resHeaders.set('Cache-Control', 'public, max-age=86400');
            return new Response(resp.body, { status: 200, headers: resHeaders });
          }
          await resp.body?.cancel();
        } catch {
          // Try fallback url
        }
      }
      coverUrlCache.delete(bvid);
      return new Response(JSON.stringify({ error: 'Failed to fetch cover' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err instanceof Error ? err.message : 'Cover proxy error' }),
        { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8' } },
      );
    }
  }

  const pageRaw = Number.parseInt(reqUrl.searchParams.get('page') ?? '1', 10);
  const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1;
  const isVideo = reqType === 'video';
  const qnRaw = Number.parseInt(reqUrl.searchParams.get('qn') ?? '64', 10);
  const qn = qnRaw === 16 ? 16 : 64;

  try {
    const urls = isVideo
      ? await resolveVideoUrls(bvid, page, qn)
      : await resolveAudioUrls(bvid, page);
    const rangeHeader = request.headers.get('range');
    let upstream: Response | null = null;

    for (const candidate of urls) {
      const fetchHeaders: Record<string, string> = {
        'User-Agent': BILI_UA,
        Referer: BILI_REFERER,
      };
      if (rangeHeader) fetchHeaders.Range = rangeHeader;
      try {
        const resp = await fetch(candidate, { headers: fetchHeaders });
        if (resp.ok || resp.status === 206) {
          upstream = resp;
          break;
        }
        await resp.body?.cancel();
      } catch {
        // Try next backup URL
      }
    }

    if (!upstream) {
      if (isVideo) {
        videoUrlCache.delete(`${bvid}#${page}#v${qn}`);
      } else {
        audioUrlCache.delete(`${bvid}#${page}`);
      }
      return new Response(JSON.stringify({ error: 'Failed to fetch upstream Bilibili media' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }

    const resHeaders = new Headers();
    resHeaders.set('Content-Type', isVideo ? 'video/mp4' : 'audio/mp4');
    resHeaders.set('Accept-Ranges', 'bytes');
    resHeaders.set('Cache-Control', 'public, max-age=600');
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) resHeaders.set('Content-Range', contentRange);
    const contentLength = upstream.headers.get('content-length');
    if (contentLength) resHeaders.set('Content-Length', contentLength);

    return new Response(upstream.body, {
      status: upstream.status,
      headers: resHeaders,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Proxy error';
    return new Response(JSON.stringify({ error: message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    });
  }
}
