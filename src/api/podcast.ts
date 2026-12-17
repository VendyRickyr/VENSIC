/**
 * Podcast support using two keyless, free sources:
 *  1. iTunes Search API  — discover shows / get RSS feedUrl
 *  2. The show's own RSS feed — episode list + audio enclosure
 *
 * No API keys, no backend, no scraping of rendered pages.
 */

export type PodcastShow = {
  id: string;
  title: string;
  author: string;
  artwork: string | number | null;
  feedUrl: string | null;
  episodeCount: number;
  genre: string | null;
};

export type PodcastEpisode = {
  id: string;
  title: string;
  description: string;
  audioUrl: string;
  duration: number;
  publishedAt: number;
  artwork: string | number | null;
  /** podcast show this episode belongs to */
  showTitle: string;
  showId: string;
  /** true when the feed exposes a playable video rendition */
  hasVideo: boolean;
  /** detected video sources (empty when audio-only) */
  videoSources: VideoSource[];
  /** mock download sizes in MB */
  downloadSizes?: { audio: number; video: number };
};

export type VideoSource = {
  kind: 'mp4' | 'hls';
  url: string;
  width?: number;
  height?: number;
};

type ItunesResult = {
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  feedUrl?: string;
  trackCount?: number;
  primaryGenreName?: string;
};

/* ------------------------------ Discovery ------------------------------- */

export async function searchShows(term: string, limit = 24): Promise<PodcastShow[]> {
  const q = term.trim();
  if (!q) return [];
  const url = new URL('https://itunes.apple.com/search');
  url.searchParams.set('media', 'podcast');
  url.searchParams.set('entity', 'podcast');
  url.searchParams.set('term', q);
  url.searchParams.set('limit', String(limit));

  const res = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`iTunes request failed (${res.status})`);
  const json = (await res.json()) as { results?: ItunesResult[] };

  return (json.results ?? [])
    .filter((r) => r.collectionId)
    .map((r) => ({
      id: String(r.collectionId),
      title: r.collectionName ?? 'Untitled show',
      author: r.artistName ?? 'Unknown',
      artwork: r.artworkUrl600 ?? r.artworkUrl100 ?? null,
      feedUrl: r.feedUrl ?? null,
      episodeCount: r.trackCount ?? 0,
      genre: r.primaryGenreName ?? null,
    }));
}

/** Top shows for a genre — iTunes charts, free.
 *
 * `country` selects the iTunes storefront. The Indonesian charts are mostly
 * local creators, but genre-filtered charts there still return global shows,
 * so the caller can request genre 0 ("all") to get the local top list.
 */
export async function fetchTopShows(
  limit = 20,
  genreId = 1318,
  country = 'us',
): Promise<PodcastShow[]> {
  // 1318 = Technology. Chart endpoint needs no key.
  const genrePart = genreId > 0 ? `/genre=${genreId}` : '';
  const res = await fetch(
    `https://itunes.apple.com/${country}/rss/toppodcasts/limit=${limit}${genrePart}/json`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) throw new Error(`Charts request failed (${res.status})`);
  const json = (await res.json()) as {
    feed?: { entry?: ItunesEntry | ItunesEntry[] };
  };
  const raw = json.feed?.entry;
  const entries = Array.isArray(raw) ? raw : raw ? [raw] : [];

  return entries.map((e, i) => {
    const id = extractId(e);
    return {
      id: id ?? `chart_${i}`,
      title: extractText(e['im:name']) ?? 'Untitled show',
      author: extractText(e['im:artist']) ?? 'Unknown',
      artwork: e['im:image']?.[e['im:image'].length - 1]?.label ?? null,
      feedUrl: null, // charts don't include feedUrl; resolved via searchShows on open
      episodeCount: 0,
      genre: e.category?.attributes?.label ?? null,
    };
  });
}

type ItunesEntry = {
  'im:name'?: { label?: string };
  'im:artist'?: { label?: string };
  'im:image'?: { label?: string }[];
  id?: { attributes?: { 'im:id'?: string }; label?: string };
  category?: { attributes?: { label?: string } };
};

function extractText(v: { label?: string } | null | undefined): string | null {
  return v?.label ?? null;
}

function extractId(e: ItunesEntry): string | null {
  const imId = e.id?.attributes?.['im:id'];
  if (imId) return imId;
  const label = e.id?.label ?? '';
  const m = label.match(/id(\d+)/);
  return m ? m[1] : null;
}

/** Look up a show by iTunes id to get its feedUrl. */
export async function lookupShow(id: string): Promise<PodcastShow | null> {
  const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { results?: ItunesResult[] };
  const r = json.results?.[0];
  if (!r?.collectionId) return null;
  return {
    id: String(r.collectionId),
    title: r.collectionName ?? 'Untitled show',
    author: r.artistName ?? 'Unknown',
    artwork: r.artworkUrl600 ?? r.artworkUrl100 ?? null,
    feedUrl: r.feedUrl ?? null,
    episodeCount: r.trackCount ?? 0,
    genre: r.primaryGenreName ?? null,
  };
}

/* -------------------------------- RSS ----------------------------------- */

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function tagContent(xml: string, tag: string): string | null {
  // Handles <tag>...</tag> and <tag><![CDATA[...]]></tag>
  const re = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i');
  const m = xml.match(re);
  return m ? m[1].trim() : null;
}

function attr(xml: string, tag: string, name: string): string | null {
  const re = new RegExp(`<${tag}[^>]*\\s${name}="([^"]*)"`, 'i');
  const m = xml.match(re);
  return m ? decodeEntities(m[1]) : null;
}

/** Parse a duration string like "1:02:03", "3600" or "PT1H2M3S". */
function parseDuration(raw: string | null): number {
  if (!raw) return 0;
  const s = raw.trim();
  const iso = s.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (iso) {
    return Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0);
  }
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((p) => Number.isNaN(p))) {
    return Number(s) || 0;
  }
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return Number(s) || 0;
}

/** Detect a video rendition inside one RSS <item> block. */
export function findVideoSources(itemXml: string): VideoSource[] {
  const sources: VideoSource[] = [];

  // 1) Podcasting 2.0 <podcast:alternateEnclosure type="video/...">
  const altRe = /<podcast:alternateEnclosure[^>]*>/gi;
  for (const m of itemXml.matchAll(altRe)) {
    const tagText = m[0];
    const type = (tagText.match(/\btype="([^"]*)"/i)?.[1] ?? '').toLowerCase();
    // Video renditions announce themselves as video/* or application/x-mpegURL (HLS).
    const isVideo = type.startsWith('video/') || type.includes('mpegurl');
    if (!isVideo) continue;

    const heightAttr = Number(tagText.match(/\bheight="(\d+)"/i)?.[1] ?? 0) || undefined;
    // source uri may be an attribute or a child <podcast:source uri="...">
    const inlineUri = tagText.match(/\buri="([^"]*)"/i)?.[1];
    const childUris = [
      ...itemXml
        .slice(m.index ?? 0)
        .matchAll(/<podcast:source[^>]*\buri="([^"]*)"/gi),
    ].map((s) => s[1]);

    for (const uri of [inlineUri, ...childUris].filter(Boolean) as string[]) {
      const clean = decodeEntities(uri);
      if (!clean || sources.some((s) => s.url === clean)) continue;
      sources.push({
        kind: clean.includes('.m3u8') || type.includes('mpegurl') ? 'hls' : 'mp4',
        url: clean,
        height: heightAttr,
      });
      break; // first source per alternateEnclosure
    }
  }

  // 2) Media RSS <media:content medium="video"> or type="video/*"
  for (const m of itemXml.matchAll(/<media:content[^>]*>/gi)) {
    const tagText = m[0];
    const type = (tagText.match(/\btype="([^"]*)"/i)?.[1] ?? '').toLowerCase();
    const medium = (tagText.match(/\bmedium="([^"]*)"/i)?.[1] ?? '').toLowerCase();
    const url = tagText.match(/\burl="([^"]*)"/i)?.[1];
    if (!url) continue;
    if (!type.startsWith('video/') && medium !== 'video') continue;
    const clean = decodeEntities(url);
    if (sources.some((s) => s.url === clean)) continue;
    sources.push({
      kind: clean.includes('.m3u8') ? 'hls' : 'mp4',
      url: clean,
      height: Number(tagText.match(/\bheight="(\d+)"/i)?.[1] ?? 0) || undefined,
    });
  }

  return sources;
}

export async function fetchEpisodes(show: PodcastShow, limit = 40): Promise<PodcastEpisode[]> {
  let feedUrl = show.feedUrl;
  if (!feedUrl) {
    const resolved = await lookupShow(show.id);
    feedUrl = resolved?.feedUrl ?? null;
  }
  if (!feedUrl) return [];

  const res = await fetch(feedUrl, {
    headers: { Accept: 'application/rss+xml, application/xml, text/xml', 'User-Agent': 'VENSIC/1.0' },
  });
  if (!res.ok) throw new Error(`Feed request failed (${res.status})`);
  const xml = await res.text();

  const channelArt = attr(xml, 'itunes:image', 'href');
  // Feed order is not reliable: some feeds are newest-first, others oldest-first.
  // Parse every item, then keep the newest `limit` by publication date.
  const items = xml.split(/<item(?:\s[^>]*)?>/i).slice(1);

  const episodes: PodcastEpisode[] = [];
  items.forEach((item, i) => {
    const body = item.split(/<\/item>/i)[0];
    const audioUrl = attr(body, 'enclosure', 'url');
    if (!audioUrl) return;

    const title = (tagContent(body, 'title') ?? 'Untitled episode').replace(/\s+/g, ' ');
    const descRaw = tagContent(body, 'description') ?? tagContent(body, 'summary') ?? '';
    const pub = tagContent(body, 'pubDate');
    const publishedAt = pub ? Date.parse(pub) : NaN;
    const guid = tagContent(body, 'guid') ?? `${show.id}_${i}`;
    const videoSources = findVideoSources(body);

    episodes.push({
      id: guid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `${show.id}_${i}`,
      title: stripHtml(title),
      description: stripHtml(descRaw).slice(0, 400),
      audioUrl,
      duration: parseDuration(tagContent(body, 'itunes:duration')),
      publishedAt: Number.isNaN(publishedAt) ? 0 : publishedAt,
      artwork: attr(body, 'itunes:image', 'href') ?? channelArt ?? show.artwork,
      showTitle: show.title,
      showId: show.id,
      hasVideo: videoSources.length > 0,
      videoSources,
    });
  });

  // Newest first, whatever order the feed declares, then cap the list.
  episodes.sort((a, b) => b.publishedAt - a.publishedAt);
  return episodes.slice(0, limit);
}

export function formatPublished(ts: number): string {
  if (!ts) return '';
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}
