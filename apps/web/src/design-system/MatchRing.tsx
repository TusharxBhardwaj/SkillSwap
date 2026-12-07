import { cn } from '../lib/cn';

export interface MatchRingProps {
  score: number;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export function MatchRing({ score, size = 'md', label }: MatchRingProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const dims = size === 'sm' ? 44 : size === 'lg' ? 72 : 56;
  const stroke = size === 'sm' ? 4 : 5;
  const radius = (dims - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const tone = clamped >= 75 ? 'text-primary' : clamped >= 50 ? 'text-accent' : 'text-muted';

  return (
    <div
      className="inline-flex flex-col items-center gap-1"
      aria-label={label ?? `Match score ${clamped}%`}
    >
      <div className="relative inline-flex items-center justify-center" style={{ width: dims, height: dims }}>
        <svg width={dims} height={dims} className="-rotate-90" aria-hidden="true">
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            fill="none"
            stroke="var(--surface-2)"
            strokeWidth={stroke}
          />
          <circle
            cx={dims / 2}
            cy={dims / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={cn(tone, 'transition-all duration-base ease-exchange')}
          />
        </svg>
        <span
          className={cn(
            'absolute font-semibold tabular-nums text-text',
            size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm',
          )}
        >
          {clamped}%
        </span>
      </div>
      {label && <span className="text-xs text-muted">{label}</span>}
    </div>
  );
}
