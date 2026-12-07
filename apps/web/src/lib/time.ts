export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function formatInTimeZone(
  utcIso: string | Date,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  },
): string {
  const date = typeof utcIso === 'string' ? new Date(utcIso) : utcIso;
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid date provided to formatInTimeZone');
  }
  return new Intl.DateTimeFormat('en-US', {
    ...options,
    timeZone,
  }).format(date);
}

/**
 * Returns the UTC offset in minutes for an IANA time zone at a specific UTC instant.
 * Positive values are ahead of UTC (e.g. Asia/Kolkata -> +330),
 * negative values are behind UTC (e.g. America/New_York EST -> -300, EDT -> -240).
 */
export function getTimeZoneOffsetMinutes(utcInstant: Date, timeZone: string): number {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(utcInstant);
  const map: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = Number(part.value);
    }
  }

  const asUtcMs = Date.UTC(
    map.year ?? 0,
    (map.month ?? 1) - 1,
    map.day ?? 1,
    map.hour ?? 0,
    map.minute ?? 0,
    map.second ?? 0,
  );

  return Math.round((asUtcMs - utcInstant.getTime()) / 60000);
}

/**
 * Converts a local wall-clock date/time (YYYY-MM-DD, HH:mm) in a given IANA zone to a UTC Date.
 */
export function zonedWallTimeToUtc(
  dateStr: string,
  timeStr: string,
  timeZone: string,
): Date {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const [hStr, minStr] = timeStr.split(':');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  const hour = Number(hStr);
  const minute = Number(minStr);

  const naiveUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const firstOffset = getTimeZoneOffsetMinutes(naiveUtc, timeZone);
  const candidate = new Date(naiveUtc.getTime() - firstOffset * 60000);
  const secondOffset = getTimeZoneOffsetMinutes(candidate, timeZone);
  if (secondOffset !== firstOffset) {
    return new Date(naiveUtc.getTime() - secondOffset * 60000);
  }
  return candidate;
}
