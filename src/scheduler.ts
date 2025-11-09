import { DateTime } from 'luxon';
import { SchedulerConfig } from './types.js';

export function scheduleBatch(count: number, config: SchedulerConfig, start?: Date): string[] {
  const times: string[] = [];
  if (!config.scheduleEvery) {
    return times;
  }
  const base = DateTime.fromJSDate(start ?? new Date()).toUTC();
  for (let i = 1; i <= count; i++) {
    times.push(base.plus({ seconds: config.scheduleEvery * i }).toISO());
  }
  return times;
}
