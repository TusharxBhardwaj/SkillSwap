import { describe, expect, it } from 'vitest';
import {
  formatInTimeZone,
  getTimeZoneOffsetMinutes,
  isValidTimeZone,
  zonedWallTimeToUtc,
} from './time';

describe('time helpers and DST boundaries', () => {
  it('validates IANA time zones', () => {
    expect(isValidTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidTimeZone('America/New_York')).toBe(true);
    expect(isValidTimeZone('Invalid/Zone')).toBe(false);
  });

  it('computes offsets across DST for America/New_York and Europe/London, and constant +330 for Asia/Kolkata', () => {
    const winter = new Date('2026-01-15T12:00:00Z');
    const summer = new Date('2026-07-15T12:00:00Z');

    expect(getTimeZoneOffsetMinutes(winter, 'America/New_York')).toBe(-300);
    expect(getTimeZoneOffsetMinutes(summer, 'America/New_York')).toBe(-240);

    expect(getTimeZoneOffsetMinutes(winter, 'Europe/London')).toBe(0);
    expect(getTimeZoneOffsetMinutes(summer, 'Europe/London')).toBe(60);

    expect(getTimeZoneOffsetMinutes(winter, 'Asia/Kolkata')).toBe(330);
    expect(getTimeZoneOffsetMinutes(summer, 'Asia/Kolkata')).toBe(330);
  });

  it('converts local wall time to UTC across spring-forward and fall-back DST dates', () => {
    // 2026-03-08 is US spring-forward; 10:00 EDT is 14:00 UTC
    const afterSpring = zonedWallTimeToUtc('2026-03-08', '10:00', 'America/New_York');
    expect(afterSpring.toISOString()).toBe('2026-03-08T14:00:00.000Z');

    // 2026-11-01 is US fall-back; 10:00 EST is 15:00 UTC
    const afterFall = zonedWallTimeToUtc('2026-11-01', '10:00', 'America/New_York');
    expect(afterFall.toISOString()).toBe('2026-11-01T15:00:00.000Z');

    // Asia/Kolkata 18:30 is always 13:00 UTC
    const ist = zonedWallTimeToUtc('2026-07-15', '18:30', 'Asia/Kolkata');
    expect(ist.toISOString()).toBe('2026-07-15T13:00:00.000Z');
  });

  it('formats UTC instants in target time zone', () => {
    const formatted = formatInTimeZone('2026-07-15T13:00:00.000Z', 'Asia/Kolkata', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    expect(formatted).toBe('18:30');
  });
});
