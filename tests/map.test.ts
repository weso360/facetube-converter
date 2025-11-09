import { describe, expect, it } from 'vitest';
import { mapMetadata } from '../src/map.js';
import { AppConfig, FbVideoWithFile } from '../src/types.js';

const config: AppConfig = {
  facebookPageId: 'page',
  facebookAccessToken: 'token',
  googleClientId: 'client',
  googleClientSecret: 'secret',
  googleRedirectUri: 'http://localhost',
  defaultPrivacy: 'public',
  defaultCategoryId: 22,
  defaultTags: ['Romans'],
  pacingRps: 0.016,
  pacingBurst: 1,
  timezone: 'UTC',
  dataDir: 'data',
  downloadsDir: 'downloads'
};

const baseVideo: FbVideoWithFile = {
  id: 'vid_1',
  title: 'Romans 8',
  description: 'Sunday sermon',
  permalink_url: 'https://fb',
  length: 120,
  content_tags: ['Faith'],
  filePath: '/tmp/vid.mp4',
  checksum: 'abc',
  source: 'https://video'
};

describe('mapMetadata', () => {
  it('merges tags and renders description', async () => {
    const mapped = await mapMetadata({ video: baseVideo, shortsMode: 'off' }, config);
    expect(mapped.title).toBe('Romans 8');
    expect(mapped.tags).toContain('Faith');
    expect(mapped.tags).toContain('Romans');
    expect(mapped.description).toContain('FB_VIDEO_ID: vid_1');
    expect(mapped.isShort).toBe(false);
  });

  it('respects overrides and shorts auto', async () => {
    const mapped = await mapMetadata(
      {
        video: { ...baseVideo, length: 30, title: undefined },
        overrides: {
          fb_video_id: 'vid_1',
          title_override: 'Override',
          tags: 'One,Two',
          privacy: 'unlisted',
          publish_at: '2024-01-01T00:00:00Z'
        },
        shortsMode: 'auto'
      },
      config
    );
    expect(mapped.title).toBe('Override');
    expect(mapped.privacyStatus).toBe('unlisted');
    expect(mapped.publishAt).toBe('2024-01-01T00:00:00Z');
    expect(mapped.tags).toContain('One');
    expect(mapped.isShort).toBe(true);
  });
});
