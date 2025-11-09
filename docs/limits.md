# Rate limits & quotas

## Facebook Graph API
- Pagination limited to 100 items per page. This CLI automatically continues until the backlog is exhausted or the `--limit` flag is hit.
- Heavy calls (videos with `source`) can trigger throttling; the CLI retries with exponential backoff and marks entries as `deferred` when failures persist.

## YouTube Data API v3
- Each `videos.insert` call costs 1600 quota units. Daily project quota is usually 10,000 units.
- Default pacing is **1 upload per minute** (`PACING_RPS=0.016`, `PACING_BURST=1`). Adjust via env or `--rps/--burst`, but respect quota caps.
- When the API returns 403 `quotaExceeded` the CLI pauses after logging the error so you can resume later.

## Recommended defaults
- Keep `--concurrency=1` to avoid duplicate uploads.
- Use `--schedule` (e.g., `--schedule 2h`) to spread publish times and reduce review risk.
- Prefer running `discover` overnight, then `run` during quota windows.
