import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { FacebookVideo, RunStats } from './types.js';

export interface VideoRow {
  fb_id: string;
  yt_id?: string;
  status: string;
  attempts: number;
  checksum?: string;
  payload_json?: string;
  created_at: string;
  updated_at: string;
}

export class StateStore {
  private db: Database.Database;

  constructor(private dbPath: string) {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
    this.db = new Database(dbPath);
    this.migrate();
  }

  private migrate() {
    this.db
      .prepare(`CREATE TABLE IF NOT EXISTS videos (
        fb_id TEXT PRIMARY KEY,
        yt_id TEXT,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        checksum TEXT,
        payload_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`)
      .run();

    this.db
      .prepare(`CREATE TABLE IF NOT EXISTS runs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started_at TEXT NOT NULL,
        completed_at TEXT,
        stats_json TEXT
      )`)
      .run();
  }

  upsertVideo(video: FacebookVideo, status: string = 'discovered') {
    const now = new Date().toISOString();
    this.db
      .prepare(`INSERT INTO videos (fb_id, status, attempts, payload_json, created_at, updated_at)
        VALUES (@id, @status, 0, @payload, @now, @now)
        ON CONFLICT(fb_id) DO UPDATE SET status=excluded.status, payload_json=excluded.payload_json, updated_at=excluded.updated_at`)
      .run({ id: video.id, status, now, payload: JSON.stringify(video) });
  }

  markUploaded(fbId: string, ytId: string) {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE videos SET status='uploaded', yt_id=@ytId, attempts=attempts+1, updated_at=@now WHERE fb_id=@fbId`)
      .run({ fbId, ytId, now });
  }

  markFailed(fbId: string, status: string = 'failed') {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE videos SET status=@status, attempts=attempts+1, updated_at=@now WHERE fb_id=@fbId`)
      .run({ fbId, status, now });
  }

  incrementAttempt(fbId: string) {
    this.db
      .prepare(`UPDATE videos SET attempts=attempts+1, updated_at=@now WHERE fb_id=@fbId`)
      .run({ fbId, now: new Date().toISOString() });
  }

  isProcessed(fbId: string): boolean {
    const row = this.db.prepare(`SELECT status FROM videos WHERE fb_id=@fbId`).get({ fbId });
    return Boolean(row && ['uploaded', 'skipped'].includes(row.status));
  }

  listPending(limit = 500): Array<{ row: VideoRow; video: FacebookVideo | null }> {
    const rows = this.db
      .prepare(`SELECT fb_id, status, payload_json, attempts, yt_id, checksum, created_at, updated_at FROM videos WHERE status NOT IN ('uploaded', 'skipped') LIMIT @limit`)
      .all({ limit }) as Array<VideoRow & { payload_json?: string }>;
    return rows.map((row) => ({
      row,
      video: row.payload_json ? (JSON.parse(row.payload_json) as FacebookVideo) : null
    }));
  }

  startRun(): number {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(`INSERT INTO runs (started_at) VALUES (@now)`)
      .run({ now });
    return Number(result.lastInsertRowid);
  }

  finishRun(id: number, stats: RunStats) {
    const now = new Date().toISOString();
    this.db
      .prepare(`UPDATE runs SET completed_at=@now, stats_json=@stats WHERE id=@id`)
      .run({ id, now, stats: JSON.stringify(stats) });
  }
}
