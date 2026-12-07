import { cn } from '../lib/cn';

export interface WeekCalendarEvent {
  id: string;
  weekday: number; // 0 = Sun .. 6 = Sat
  timeLabel: string;
  title: string;
  status?: 'confirmed' | 'requested';
}

export interface WeekCalendarProps {
  events: WeekCalendarEvent[];
  onSelectEvent?: (event: WeekCalendarEvent) => void;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function WeekCalendar({ events, onSelectEvent }: WeekCalendarProps) {
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-7" role="region" aria-label="Weekly schedule">
      {DAYS.map((day, dayIndex) => {
        const dayEvents = events.filter((e) => e.weekday === dayIndex);
        return (
          <div key={day} className="min-h-[120px] rounded-card border border-border bg-surface p-2.5">
            <div className="mb-2 border-b border-border pb-1 text-xs font-semibold text-muted">
              {day}
            </div>
            {dayEvents.length === 0 ? (
              <p className="text-xs text-muted/70">No sessions</p>
            ) : (
              <ul className="space-y-1.5">
                {dayEvents.map((ev) => (
                  <li key={ev.id}>
                    <button
                      type="button"
                      onClick={() => onSelectEvent?.(ev)}
                      className={cn(
                        'w-full rounded-control border px-2 py-1.5 text-left text-xs transition-colors duration-fast',
                        ev.status === 'requested'
                          ? 'border-accent/40 bg-accent-soft text-text'
                          : 'border-primary/30 bg-primary-soft text-text',
                      )}
                    >
                      <span className="block font-mono text-[11px] tabular-nums text-muted">
                        {ev.timeLabel}
                      </span>
                      <span className="block truncate font-medium">{ev.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
