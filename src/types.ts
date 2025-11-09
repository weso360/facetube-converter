export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LogMode = 'pretty' | 'json';

export interface AppConfig {
  facebookPageId: string;
  facebookAccessToken: string;
  googleClientId: string;
  googleClientSecret: string;
  googleRedirectUri: string;
  defaultPrivacy: 'public' | 'unlisted' | 'private';
  defaultCategoryId: number;
  defaultTags: string[];
  pacingRps: number;
  pacingBurst: number;
  timezone: string;
  dataDir: string;
  downloadsDir: string;
}

export interface FacebookVideo {
  id: string;
  permalink_url?: string;
  created_time?: string;
  description?: string;
  title?: string;
  length?: number;
  content_tags?: string[];
  format?: Array<{ embed_html?: string; filter?: string }>;
  source?: string;
  thumbnails?: Array<{ uri: string }>;
  status?: string;
  live_status?: string;
}

export interface FbVideoWithFile extends FacebookVideo {
  filePath: string;
  checksum: string;
}

export interface CsvOverrideRow {
  fb_video_id: string;
  title_override?: string;
  description_override?: string;
  tags?: string;
  privacy?: 'public' | 'unlisted' | 'private';
  publish_at?: string;
}

export interface VideoMapInput {
  video: FbVideoWithFile;
  overrides?: CsvOverrideRow;
  cliTags?: string[];
  shortsMode: 'auto' | 'on' | 'off';
}

export interface MappedMetadata {
  title: string;
  description: string;
  tags: string[];
  privacyStatus: 'public' | 'unlisted' | 'private';
  categoryId: string;
  publishAt?: string;
  isShort?: boolean;
}

export interface SchedulerConfig {
  scheduleEvery?: number; // seconds
  timezone: string;
}

export interface RunStats {
  total: number;
  uploaded: number;
  skipped: number;
  failed: number;
}

export interface QueueItem {
  fbVideo: FacebookVideo;
  override?: CsvOverrideRow;
}
