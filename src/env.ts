import { config as loadDotenv } from 'dotenv';
import path from 'node:path';
import { AppConfig } from './types.js';

loadDotenv();

const requiredEnv = [
  'FACEBOOK_PAGE_ID',
  'FACEBOOK_PAGE_ACCESS_TOKEN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_REDIRECT_URI'
];

function assertEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var ${name}`);
  }
  return value;
}

export function loadConfig(): AppConfig {
  requiredEnv.forEach(assertEnv);

  return {
    facebookPageId: assertEnv('FACEBOOK_PAGE_ID'),
    facebookAccessToken: assertEnv('FACEBOOK_PAGE_ACCESS_TOKEN'),
    googleClientId: assertEnv('GOOGLE_CLIENT_ID'),
    googleClientSecret: assertEnv('GOOGLE_CLIENT_SECRET'),
    googleRedirectUri: assertEnv('GOOGLE_REDIRECT_URI'),
    defaultPrivacy: (process.env.DEFAULT_PRIVACY || 'public') as AppConfig['defaultPrivacy'],
    defaultCategoryId: Number(process.env.DEFAULT_CATEGORY_ID || 22),
    defaultTags: (process.env.DEFAULT_TAGS || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean),
    pacingRps: Number(process.env.PACING_RPS || 0.016),
    pacingBurst: Number(process.env.PACING_BURST || 1),
    timezone: process.env.TIMEZONE || 'UTC',
    dataDir: path.resolve('data'),
    downloadsDir: path.resolve('downloads')
  };
}
