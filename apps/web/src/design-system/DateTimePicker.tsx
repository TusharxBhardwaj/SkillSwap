import * as React from 'react';
import { CalendarClock } from 'lucide-react';
import { getBrowserTimeZone } from '../lib/time';

export interface DateTimePickerProps {
  label?: string;
  date: string;
  time: string;
  timeZone?: string;
  onDateChange: (date: string) => void;
  onTimeChange: (time: string) => void;
  error?: string;
}

export function DateTimePicker({
  label,
  date,
  time,
  timeZone = getBrowserTimeZone(),
  onDateChange,
  onTimeChange,
  error,
}: DateTimePickerProps) {
  const id = React.useId();
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between">
          <label htmlFor={`${id}-date`} className="text-sm font-medium text-text">
            {label}
          </label>
          <span className="inline-flex items-center gap-1 text-xs text-muted">
            <CalendarClock className="h-3.5 w-3.5" strokeWidth={1.5} />
            {timeZone}
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 gap-2">
        <input
          id={`${id}-date`}
          type="date"
          value={date}
          onChange={(e) => onDateChange(e.target.value)}
          aria-label="Date"
          className="h-10 rounded-control border border-border bg-surface px-3 text-sm text-text"
        />
        <input
          id={`${id}-time`}
          type="time"
          value={time}
          onChange={(e) => onTimeChange(e.target.value)}
          aria-label="Time"
          className="h-10 rounded-control border border-border bg-surface px-3 text-sm text-text"
        />
      </div>
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
