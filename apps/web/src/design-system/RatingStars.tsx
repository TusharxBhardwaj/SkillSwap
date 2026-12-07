import { Star } from 'lucide-react';
import { cn } from '../lib/cn';

export interface RatingStarsProps {
  rating: number;
  max?: number;
  interactive?: boolean;
  onChange?: (rating: number) => void;
  showValue?: boolean;
}

export function RatingStars({
  rating,
  max = 5,
  interactive = false,
  onChange,
  showValue = false,
}: RatingStarsProps) {
  return (
    <div
      className="inline-flex items-center gap-1"
      role={interactive ? 'radiogroup' : 'img'}
      aria-label={`Rating ${rating} out of ${max}`}
    >
      {Array.from({ length: max }, (_, idx) => {
        const starVal = idx + 1;
        const filled = starVal <= Math.round(rating);
        if (interactive && onChange) {
          return (
            <button
              key={starVal}
              type="button"
              role="radio"
              aria-checked={starVal === Math.round(rating)}
              aria-label={`${starVal} star${starVal === 1 ? '' : 's'}`}
              onClick={() => onChange(starVal)}
              className="rounded-control p-0.5 transition-transform duration-fast hover:scale-110"
            >
              <Star
                className={cn(
                  'h-4 w-4',
                  filled ? 'fill-accent text-accent' : 'text-border',
                )}
                strokeWidth={1.5}
              />
            </button>
          );
        }
        return (
          <Star
            key={starVal}
            className={cn('h-4 w-4', filled ? 'fill-accent text-accent' : 'text-border')}
            strokeWidth={1.5}
            aria-hidden="true"
          />
        );
      })}
      {showValue && (
        <span className="ml-1 text-xs font-medium tabular-nums text-muted">
          {rating.toFixed(1)}
        </span>
      )}
    </div>
  );
}
