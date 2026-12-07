export interface IcsSessionInput {
  id: string;
  title: string;
  description: string;
  startsAt: Date;
  endsAt: Date;
  meetingUrl?: string | null;
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function generateIcsEvent(session: IcsSessionInput, now: Date = new Date()): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SkillSwap//Peer Learning//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${session.id}@skillswap.local`,
    `DTSTAMP:${formatIcsUtc(now)}`,
    `DTSTART:${formatIcsUtc(session.startsAt)}`,
    `DTEND:${formatIcsUtc(session.endsAt)}`,
    `SUMMARY:${escapeIcsText(session.title)}`,
    `DESCRIPTION:${escapeIcsText(session.description || 'SkillSwap peer learning session')}`,
  ];

  if (session.meetingUrl) {
    lines.push(`URL:${session.meetingUrl}`);
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');
  return `${lines.join('\r\n')}\r\n`;
}

export function buildGoogleCalendarUrl(session: IcsSessionInput): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: session.title,
    dates: `${formatIcsUtc(session.startsAt)}/${formatIcsUtc(session.endsAt)}`,
    details: [session.description, session.meetingUrl ? `Meeting: ${session.meetingUrl}` : '']
      .filter(Boolean)
      .join('\n\n'),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
