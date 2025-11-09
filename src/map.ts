import fs from 'node:fs/promises';
import Handlebars from 'handlebars';
import { AppConfig, MappedMetadata, VideoMapInput } from './types.js';

const DEFAULT_TEMPLATE = `{{fb_description}}

Originally posted on Facebook: {{fb_permalink_url}}
#Romans #Faith {{#each tags}}{{this}} {{/each}}`;

function truncate(input: string, length: number) {
  if (input.length <= length) return input;
  return `${input.slice(0, length - 1)}…`;
}

async function loadTemplate(templatePath?: string) {
  if (templatePath) {
    try {
      const file = await fs.readFile(templatePath, 'utf8');
      return Handlebars.compile(file);
    } catch {
      // fall back
    }
  }
  return Handlebars.compile(DEFAULT_TEMPLATE);
}

export async function mapMetadata(
  input: VideoMapInput,
  config: AppConfig,
  templatePath?: string
): Promise<MappedMetadata> {
  const { video, overrides, cliTags = [], shortsMode } = input;
  const template = await loadTemplate(templatePath);
  const baseTitle = overrides?.title_override || video.title || (video.description ? truncate(video.description, 90) : `FB Video ${video.id}`);
  const descriptionFromFb = overrides?.description_override || video.description || '';
  const mergedTags = Array.from(
    new Set([
      ...(video.content_tags || []),
      ...cliTags,
      ...(overrides?.tags ? overrides.tags.split(',').map((t) => t.trim()).filter(Boolean) : []),
      ...config.defaultTags
    ])
  ).slice(0, 500);

  const privacy = overrides?.privacy || config.defaultPrivacy;
  const context = {
    fb_description: descriptionFromFb,
    fb_permalink_url: video.permalink_url || '',
    tags: mergedTags,
    id: video.id
  };
  const description = `${template(context)}\nFB_VIDEO_ID: ${video.id}`;

  let publishAt: string | undefined = overrides?.publish_at;
  const categoryId = String(config.defaultCategoryId);

  let isShort = shortsMode === 'on';
  if (shortsMode === 'auto') {
    const duration = video.length || 0;
    isShort = duration > 0 && duration < 60;
  }
  if (shortsMode === 'off') {
    isShort = false;
  }

  return {
    title: baseTitle,
    description,
    tags: mergedTags,
    privacyStatus: privacy,
    categoryId,
    publishAt,
    isShort
  };
}
