import { describe, expect, it } from 'vitest';
import { scheduleBatch } from '../src/scheduler.js';
import { parseScheduleInterval } from '../src/util/time.js';

describe('scheduler', () => {
  it('rolls intervals', () => {
    const interval = parseScheduleInterval('2h');
    expect(interval).toBe(7200);
    const slots = scheduleBatch(3, { scheduleEvery: interval, timezone: 'UTC' }, new Date('2024-01-01T00:00:00Z'));
    expect(slots.length).toBe(3);
    expect(slots[0]).toBe('2024-01-01T02:00:00.000Z');
  });
});
