import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { google } from 'googleapis';
import type { OAuth2Client } from 'google-auth-library';
import { AppConfig, MappedMetadata } from './types.js';
import { Logger } from './log.js';

const TOKEN_PATH = path.resolve('.tokens/google-oauth.json');

async function loadTokens() {
  try {
    const raw = await fs.promises.readFile(TOKEN_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function saveTokens(tokens: unknown) {
  await fs.promises.mkdir(path.dirname(TOKEN_PATH), { recursive: true });
  await fs.promises.writeFile(TOKEN_PATH, JSON.stringify(tokens, null, 2));
}

async function promptForCode(url: string): Promise<string> {
  const rl = readline.createInterface({ input, output });
  output.write(`Authorize this app by visiting:\n${url}\n`);
  const code = await rl.question('Enter the code from the page: ');
  rl.close();
  return code.trim();
}

export async function authorize(config: AppConfig, logger: Logger): Promise<OAuth2Client> {
  const oauth2Client = new google.auth.OAuth2(
    config.googleClientId,
    config.googleClientSecret,
    config.googleRedirectUri
  );

  const existing = await loadTokens();
  if (existing) {
    oauth2Client.setCredentials(existing);
    return oauth2Client;
  }

  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: ['https://www.googleapis.com/auth/youtube.upload']
  });
  const code = await promptForCode(authUrl);
  const { tokens } = await oauth2Client.getToken(code);
  oauth2Client.setCredentials(tokens);
  await saveTokens(tokens);
  logger.info('Stored Google OAuth tokens', { path: TOKEN_PATH });
  return oauth2Client;
}

export async function uploadVideo(
  filePath: string,
  metadata: MappedMetadata,
  oauthClient: OAuth2Client,
  logger: Logger
): Promise<string> {
  const youtube = google.youtube({ version: 'v3', auth: oauthClient });
  const res = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: metadata.title,
        description: metadata.description,
        tags: metadata.tags,
        categoryId: metadata.categoryId
      },
      status: {
        privacyStatus: metadata.privacyStatus,
        publishAt: metadata.publishAt,
        selfDeclaredMadeForKids: false
      }
    },
    media: {
      body: fs.createReadStream(filePath)
    }
  });
  const id = res.data.id;
  if (!id) {
    throw new Error('YouTube upload response missing video ID');
  }
  logger.info('Uploaded video to YouTube', { id });
  return id;
}
