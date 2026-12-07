import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

export interface StepItem {
  id: string;
  label: string;
}

export interface StepperProps {
  steps: StepItem[];
  currentIndex: number;
}

export function Stepper({ steps, currentIndex }: StepperProps) {
  return (
    <nav aria-label="Progress steps">
      <ol className="flex items-center gap-2">
        {steps.map((step, idx) => {
          const done = idx < currentIndex;
          const active = idx === currentIndex;
          return (
            <li key={step.id} className="flex flex-1 items-center gap-2">
              <div
                aria-current={active ? 'step' : undefined}
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-pill border text-xs font-semibold tabular-nums',
                  done
                    ? 'border-primary bg-primary text-primary-foreground'
                    : active
                      ? 'border-primary bg-primary-soft text-primary-soft-text'
                      : 'border-border bg-surface text-muted',
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" strokeWidth={2} /> : idx + 1}
              </div>
              <span
                className={cn(
                  'hidden text-xs font-medium sm:inline',
                  active || done ? 'text-text' : 'text-muted',
                )}
              >
                {step.label}
              </span>
              {idx < steps.length - 1 && <div className="h-px flex-1 bg-border" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
