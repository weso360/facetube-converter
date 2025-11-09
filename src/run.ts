import fs from 'node:fs/promises';
import path from 'node:path';
import PQueue from 'p-queue';
import { parse } from 'csv-parse/sync';
import { AppConfig, CsvOverrideRow, FacebookVideo, FbVideoWithFile, MappedMetadata } from './types.js';
import { Logger } from './log.js';
import { StateStore } from './db.js';
import { discoverVideos, hydrateVideoSource } from './facebook.js';
import { downloadVideo } from './download.js';
import { mapMetadata } from './map.js';
import { authorize, uploadVideo } from './youtube.js';
import { hasFfmpeg, transcodeToMp4 } from './util/ffmpeg.js';
import { parseScheduleInterval } from './util/time.js';

export interface CommonCliOptions {
  since?: string;
  until?: string;
  limit?: number;
  minDuration?: number;
  maxDuration?: number;
  csvPath?: string;
  templatePath?: string;
  tags?: string[];
  shortsMode: 'auto' | 'on' | 'off';
  transcode: boolean;
  schedule?: string;
  concurrency: number;
  logMode: 'pretty' | 'json';
  rps?: number;
  burst?: number;
}

async function loadCsvOverrides(filePath?: string): Promise<Map<string, CsvOverrideRow>> {
  if (!filePath) return new Map();
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    const rows = parse(raw, { columns: true, skip_empty_lines: true }) as CsvOverrideRow[];
    const map = new Map<string, CsvOverrideRow>();
    rows.forEach((row) => {
      if (row.fb_video_id) {
        map.set(row.fb_video_id, row);
      }
    });
    return map;
  } catch (err) {
    throw new Error(`Failed to read overrides CSV ${filePath}: ${(err as Error).message}`);
  }
}

export async function discoverCommand(
  config: AppConfig,
  logger: Logger,
  state: StateStore,
  options: CommonCliOptions
) {
  logger.info('Discovering Facebook videos...');
  const videos = await discoverVideos({
    pageId: config.facebookPageId,
    accessToken: config.facebookAccessToken,
    logger,
    limit: options.limit,
    since: options.since,
    until: options.until,
    minDuration: options.minDuration,
    maxDuration: options.maxDuration
  });
  videos.forEach((video) => state.upsertVideo(video));
  logger.info('Discovery complete', { count: videos.length });
}

async function ensureVideoPayload(
  rowVideo: FacebookVideo | null,
  fbId: string,
  status: string,
  config: AppConfig,
  logger: Logger,
  state: StateStore
): Promise<FacebookVideo | null> {
  if (rowVideo?.source) return rowVideo;
  const hydrated = await hydrateVideoSource(fbId, config.facebookAccessToken, logger);
  if (hydrated) {
    state.upsertVideo(hydrated, status);
  }
  return hydrated;
}

async function prepareFile(
  video: FacebookVideo,
  config: AppConfig,
  logger: Logger,
  shouldTranscode: boolean
): Promise<FbVideoWithFile> {
  const downloaded = await downloadVideo(video, config.downloadsDir, logger);
  if (!shouldTranscode) return downloaded;
  if (!(await hasFfmpeg())) {
    logger.warn('ffmpeg not found, skipping transcode', { videoId: video.id });
    return downloaded;
  }
  const outputPath = await transcodeToMp4(downloaded.filePath, config.downloadsDir);
  return { ...downloaded, filePath: outputPath };
}

async function mapForVideo(
  fbWithFile: FbVideoWithFile,
  override: CsvOverrideRow | undefined,
  config: AppConfig,
  options: CommonCliOptions
): Promise<MappedMetadata> {
  return mapMetadata(
    {
      video: fbWithFile,
      overrides: override,
      cliTags: options.tags,
      shortsMode: options.shortsMode
    },
    config,
    options.templatePath
  );
}

export async function dryRunCommand(
  config: AppConfig,
  logger: Logger,
  state: StateStore,
  options: CommonCliOptions
) {
  const overrides = await loadCsvOverrides(options.csvPath);
  const pending = state.listPending(options.limit ?? 500);
  if (!pending.length) {
    logger.info('No pending videos. Run discover first.');
    return;
  }
  logger.info('Dry-run plan');
  for (const { row, video } of pending) {
    const hydrated = await ensureVideoPayload(video, row.fb_id, row.status, config, logger, state);
    if (!hydrated) {
      logger.warn('Skipping video missing payload', { id: row.fb_id });
      continue;
    }
    const fileStub: FbVideoWithFile = { ...hydrated, filePath: '[pending-download]', checksum: hydrated.id };
    const metadata = await mapForVideo(fileStub, overrides.get(row.fb_id), config, options);
    logger.info('Plan item', {
      fbId: row.fb_id,
      title: metadata.title,
      privacy: metadata.privacyStatus,
      publishAt: metadata.publishAt
    });
  }
}

interface RunStats {
  total: number;
  uploaded: number;
  skipped: number;
  failed: number;
}

export async function runCommand(
  config: AppConfig,
  logger: Logger,
  state: StateStore,
  options: CommonCliOptions
) {
  const overrides = await loadCsvOverrides(options.csvPath);
  const pending = state.listPending(options.limit ?? 500);
  if (!pending.length) {
    logger.info('No pending videos to process. Use fb2yt discover first.');
    return;
  }
  const oauthClient = await authorize(config, logger);
  const stats: RunStats = { total: pending.length, uploaded: 0, skipped: 0, failed: 0 };
  const runId = state.startRun();

  const targetRps = options.rps ?? config.pacingRps;
  const interval = targetRps ? Math.max(1000 / targetRps, 1000) : undefined;
  const intervalCap = options.burst ?? config.pacingBurst;
  const queue = new PQueue({
    concurrency: options.concurrency,
    ...(interval
      ? {
          intervalCap,
          interval
        }
      : {})
  });

  const scheduleInterval = parseScheduleInterval(options.schedule);
  let lastPublishAt = new Date();

  for (const entry of pending) {
    queue.add(async () => {
      const { row, video } = entry;
      if (state.isProcessed(row.fb_id)) {
        stats.skipped += 1;
        return;
      }
      const hydrated = await ensureVideoPayload(video, row.fb_id, row.status, config, logger, state);
      if (!hydrated || !hydrated.source) {
        logger.warn('Video missing source', { id: row.fb_id });
        state.markFailed(row.fb_id, 'missing_source');
        stats.failed += 1;
        return;
      }
      try {
        const file = await prepareFile(hydrated, config, logger, options.transcode);
        const metadata = await mapForVideo(file, overrides.get(row.fb_id), config, options);
        if (!metadata.publishAt && scheduleInterval) {
          lastPublishAt = new Date(lastPublishAt.getTime() + scheduleInterval * 1000);
          metadata.publishAt = lastPublishAt.toISOString();
        }
        const ytId = await uploadVideo(file.filePath, metadata, oauthClient, logger);
        state.markUploaded(row.fb_id, ytId);
        stats.uploaded += 1;
      } catch (err) {
        logger.error('Upload failed', { id: row.fb_id, error: (err as Error).message });
        state.markFailed(row.fb_id, 'error');
        stats.failed += 1;
      }
    });
  }

  try {
    await queue.onIdle();
  } finally {
    state.finishRun(runId, stats);
  }
  logger.info('Run summary', stats);
}
