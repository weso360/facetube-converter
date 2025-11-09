import { DateTime, Duration } from 'luxon';

export function parseScheduleInterval(input?: string): number | undefined {
  if (!input) return undefined;
  const match = input.trim().match(/^(\d+)([smhd])$/i);
  if (!match) return undefined;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  switch (unit) {
    case 's':
      return value;
    case 'm':
      return value * 60;
    case 'h':
      return value * 3600;
    case 'd':
      return value * 86400;
    default:
      return undefined;
  }
}

export function formatInTimezone(date: Date, timezone: string) {
  return DateTime.fromJSDate(date).setZone(timezone).toISO();
}

export function nextPublishAt(start: Date, intervalSeconds?: number): string | undefined {
  if (!intervalSeconds) return undefined;
  const dt = DateTime.fromJSDate(start).plus(Duration.fromObject({ seconds: intervalSeconds }));
  return dt.toUTC().toISO();
}
