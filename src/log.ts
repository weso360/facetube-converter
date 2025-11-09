import { LogLevel, LogMode } from './types.js';

const levelWeights: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40
};

export class Logger {
  constructor(
    private mode: LogMode = 'pretty',
    private level: LogLevel = process.env.LOG_LEVEL as LogLevel || 'info'
  ) {}

  private shouldLog(level: LogLevel): boolean {
    return levelWeights[level] >= levelWeights[this.level];
  }

  private format(level: LogLevel, message: string, extra?: Record<string, unknown>) {
    if (this.mode === 'json') {
      return JSON.stringify({
        ts: new Date().toISOString(),
        level,
        message,
        ...extra
      });
    }
    const extraStr = extra ? ` ${JSON.stringify(extra)}` : '';
    return `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}${extraStr}`;
  }

  log(level: LogLevel, message: string, extra?: Record<string, unknown>) {
    if (!this.shouldLog(level)) return;
    const line = this.format(level, message, extra);
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  debug(message: string, extra?: Record<string, unknown>) {
    this.log('debug', message, extra);
  }

  info(message: string, extra?: Record<string, unknown>) {
    this.log('info', message, extra);
  }

  warn(message: string, extra?: Record<string, unknown>) {
    this.log('warn', message, extra);
  }

  error(message: string, extra?: Record<string, unknown>) {
    this.log('error', message, extra);
  }
}
