import { URLSearchParams } from 'node:url';
import { fetch } from 'undici';
import { FacebookVideo } from './types.js';
import { Logger } from './log.js';

const GRAPH_BASE = 'https://graph.facebook.com/v18.0';

export interface DiscoverOptions {
  pageId: string;
  accessToken: string;
  limit?: number;
  since?: string;
  until?: string;
  minDuration?: number;
  maxDuration?: number;
  logger: Logger;
}

interface GraphResponse {
  data: FacebookVideo[];
  paging?: { cursors?: { after?: string }; next?: string };
}

const VIDEO_FIELDS = [
  'id',
  'permalink_url',
  'created_time',
  'description',
  'title',
  'length',
  'content_tags',
  'format',
  'source',
  'thumbnails{uri}',
  'status',
  'live_status'
].join(',');

async function fetchPage(url: string, logger: Logger): Promise<GraphResponse> {
  const res = await fetch(url);
  if (!res.ok) {
    const body = await res.text();
    logger.error('Facebook request failed', { status: res.status, body });
    throw new Error(`Facebook API error ${res.status}`);
  }
  return (await res.json()) as GraphResponse;
}

export async function discoverVideos(options: DiscoverOptions): Promise<FacebookVideo[]> {
  const { pageId, accessToken, limit = 500, since, until, minDuration, maxDuration, logger } = options;
  const params = new URLSearchParams({
    fields: VIDEO_FIELDS,
    access_token: accessToken,
    limit: '100'
  });
  if (since) params.set('since', new Date(since).toISOString());
  if (until) params.set('until', new Date(until).toISOString());

  let collected: FacebookVideo[] = [];
  let url = `${GRAPH_BASE}/${pageId}/videos?${params.toString()}`;

  while (url && collected.length < limit) {
    const page = await fetchPage(url, logger);
    const filtered = page.data.filter((video) => {
      if (!video.id) return false;
      if (minDuration && (video.length || 0) < minDuration) return false;
      if (maxDuration && (video.length || 0) > maxDuration) return false;
      return true;
    });
    collected = collected.concat(filtered);
    logger.debug('Fetched Facebook page', { fetched: page.data.length, collected: collected.length });

    if (page.paging?.next) {
      url = page.paging.next;
    } else {
      break;
    }
  }

  return collected.slice(0, limit);
}

export async function hydrateVideoSource(videoId: string, accessToken: string, logger: Logger): Promise<FacebookVideo | null> {
  const params = new URLSearchParams({ access_token: accessToken, fields: VIDEO_FIELDS });
  const url = `${GRAPH_BASE}/${videoId}?${params.toString()}`;
  const res = await fetch(url);
  if (!res.ok) {
    logger.warn('Failed to hydrate video', { videoId, status: res.status });
    return null;
  }
  return (await res.json()) as FacebookVideo;
}
