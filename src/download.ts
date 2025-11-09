import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fetch } from 'undici';
import { FacebookVideo, FbVideoWithFile } from './types.js';
import { hashFile, hashBuffer } from './util/hash.js';
import { Logger } from './log.js';

export async function downloadVideo(video: FacebookVideo, dir: string, logger: Logger): Promise<FbVideoWithFile> {
  if (!video.source) {
    throw new Error(`Video ${video.id} missing source URL`);
  }
  await mkdir(dir, { recursive: true });
  const target = path.join(dir, `${video.id}.mp4`);
  if (fs.existsSync(target)) {
    const checksum = await hashFile(target);
    logger.debug('Reusing downloaded file', { id: video.id });
    return { ...video, filePath: target, checksum };
  }

  const res = await fetch(video.source);
  if (!res.ok) {
    throw new Error(`Failed to download video ${video.id}`);
  }
  const arrayBuffer = await res.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  await writeFile(target, buffer);
  const checksum = hashBuffer(buffer);
  logger.info('Downloaded video', { id: video.id, size: buffer.length });
  return { ...video, filePath: target, checksum };
}
