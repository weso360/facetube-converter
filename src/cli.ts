#!/usr/bin/env node
import { Command } from 'commander';
import path from 'node:path';
import { loadConfig } from './env.js';
import { Logger } from './log.js';
import { StateStore } from './db.js';
import { CommonCliOptions, discoverCommand, dryRunCommand, runCommand } from './run.js';

function buildOptions(opts: any): CommonCliOptions {
  return {
    since: opts.since,
    until: opts.until,
    limit: opts.limit ? Number(opts.limit) : undefined,
    minDuration: opts.minDuration ? Number(opts.minDuration) : undefined,
    maxDuration: opts.maxDuration ? Number(opts.maxDuration) : undefined,
    csvPath: opts.csv,
    templatePath: opts.template,
    tags: opts.tags ? String(opts.tags).split(',').map((t: string) => t.trim()).filter(Boolean) : undefined,
    shortsMode: (opts.shorts || 'auto') as 'auto' | 'on' | 'off',
    transcode: Boolean(opts.transcode),
    schedule: opts.schedule,
    concurrency: opts.concurrency ? Number(opts.concurrency) : 1,
    logMode: (opts.log || 'pretty') as 'pretty' | 'json',
    rps: opts.rps ? Number(opts.rps) : undefined,
    burst: opts.burst ? Number(opts.burst) : undefined
  };
}

async function runAction(action: (config: ReturnType<typeof loadConfig>, logger: Logger, state: StateStore, options: CommonCliOptions) => Promise<void>, opts: any) {
  const config = loadConfig();
  const logger = new Logger(opts.log || 'pretty');
  const state = new StateStore(path.join(config.dataDir, 'state.db'));
  await action(config, logger, state, buildOptions(opts));
}

const program = new Command();
program
  .name('fb2yt')
  .description('Facebook backlog uploader for YouTube');

program
  .command('discover')
  .description('Discover videos from Facebook and store them locally')
  .option('--since <iso>')
  .option('--until <iso>')
  .option('--limit <n>')
  .option('--min-duration <seconds>')
  .option('--max-duration <seconds>')
  .option('--log <mode>', 'pretty|json', 'pretty')
  .action((opts) => runAction(discoverCommand, opts));

program
  .command('dry-run')
  .description('Plan uploads without performing them')
  .option('--limit <n>')
  .option('--csv <path>')
  .option('--template <path>')
  .option('--tags <csv>')
  .option('--shorts <mode>', 'auto')
  .option('--schedule <interval>')
  .option('--log <mode>', 'pretty|json', 'pretty')
  .action((opts) => runAction(dryRunCommand, opts));

program
  .command('run')
  .description('Download and upload videos to YouTube')
  .option('--limit <n>')
  .option('--csv <path>')
  .option('--template <path>')
  .option('--tags <csv>')
  .option('--shorts <mode>', 'auto')
  .option('--schedule <interval>')
  .option('--concurrency <n>', 'Concurrent uploads', '1')
  .option('--transcode', 'Enable ffmpeg transcode')
  .option('--rps <value>', 'Requests per second throttle')
  .option('--burst <n>', 'Throttle burst tokens')
  .option('--log <mode>', 'pretty|json', 'pretty')
  .action((opts) => runAction(runCommand, opts));

program.parseAsync();
