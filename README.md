# fb2yt — Facebook backlog uploader for YouTube

A production-oriented Node.js/TypeScript CLI that migrates historical Facebook Page videos to YouTube with throttling, scheduling, metadata mapping, deduplication, and a resumable queue backed by SQLite.

## Features
- Facebook Graph API discovery with pagination, filters, and CSV overrides
- Download + optional ffmpeg transcode to YouTube-friendly MP4
- Metadata templating (Handlebars), Shorts auto detection, CSV overrides
- Token-bucket throttled YouTube uploads with OAuth Installed App flow
- SQLite checkpointing for resume/dedupe, dry-run planning, scheduling helpers

## Prerequisites
- Node.js 20+
- pnpm (recommended) or npm
- Facebook Page access token with scopes `pages_show_list pages_read_engagement pages_read_user_content pages_manage_metadata`
- Google Cloud project with YouTube Data API enabled
- (Optional) `ffmpeg` on the `PATH` for transcoding

## Setup
```bash
pnpm install
cp .env.example .env
```
Fill in the environment variables:

### Facebook Page token
1. Create/choose a Facebook App and add the Page management permissions listed above.
2. Generate a **Page Access Token** with the scopes and copy it into `FACEBOOK_PAGE_ACCESS_TOKEN`.
3. Ensure the Page you target is owned by the token; only owned videos expose downloadable `source` URLs.

### Google OAuth (YouTube)
1. In Google Cloud Console, enable **YouTube Data API v3**.
2. Create OAuth credentials of type **Desktop app**.
3. Copy `client_id`, `client_secret`, and set `GOOGLE_REDIRECT_URI` (default `http://localhost:5173/oauth2callback`).
4. On first `fb2yt run`, the CLI prints an auth URL; paste the code back to store tokens under `.tokens/google-oauth.json`.

## Usage
Run `pnpm fb2yt --help` for all options. Common flows:

```bash
# Discover backlog (stores metadata in SQLite)
pnpm fb2yt discover --since 2022-01-01

# Inspect mappings without uploads
pnpm fb2yt dry-run --limit 20 --csv config/mappings.sample.csv

# Upload queue with scheduling and single concurrency
pnpm fb2yt run --schedule 2h --concurrency 1 --csv config/mappings.sample.csv
```

### Flags & modes
- `--since/--until` ISO filters, `--min-duration/--max-duration` duration gates
- `--csv config/mappings.csv` to override metadata (columns: `fb_video_id,title_override,description_override,tags,privacy,publish_at`)
- `--tags "tag1,tag2"` merges CLI tags with Facebook `content_tags` and defaults
- `--shorts auto|on|off` auto-detects Shorts when `<60s`; embed marker `FB_VIDEO_ID: {id}` for dedupe
- `--schedule 2h` assigns rolling publish times; per-row `publish_at` overrides still respected
- `--rps/--burst` adjust throttle (default 1 upload/min)
- `--transcode` forces ffmpeg normalization to mp4/h264/aac

### Resume & dedupe
- SQLite database under `data/state.db` tracks `videos` (status, yt_id, checksum) and `runs`
- Re-running `fb2yt run` picks up `status NOT IN ('uploaded','skipped')`
- Description tag `FB_VIDEO_ID:` plus DB prevents re-uploads; external scripts can search for the marker

### Safety tips
- YouTube uploads cost 1600 quota units each; with 10k daily quota, keep runs ≤6 uploads/day or request more quota
- Use dry-run to confirm mappings, privacy, and schedules before consuming quota
- Combine `--schedule` with `--concurrency=1` to stay within policy
- Keep `TIMEZONE` env to your region for human-readable summaries (internally stored as UTC)

### Shorts rule
With `--shorts auto`, items shorter than 60 seconds (per Facebook `length`) are flagged as Shorts. Force behavior with `--shorts on|off`.

## Project structure
```
fb2yt/
  src/        TypeScript sources (CLI, services, utils)
  config/     Templates and CSV mappings
  data/       SQLite DB + run history
  docs/       Supplementary docs (limits, quotas)
  fixtures/   Test fixtures for unit specs
  tests/      Vitest unit tests
```

## Testing
```bash
pnpm test
```

Tests cover metadata mapping defaults, CSV overrides, Shorts detection, and scheduler interval handling.

## Dedup & resume details
- Before processing, the CLI checks SQLite; if a Facebook ID is marked `uploaded` or `skipped`, it is ignored
- On upload, the resulting YouTube ID is stored
- Failures increment `attempts` and keep status `failed` so the next run retries

## Limits & quotas
See [`docs/limits.md`](docs/limits.md) for recommended pacing and quota planning.
