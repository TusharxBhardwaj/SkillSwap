import * as React from 'react';
import * as ProgressPrimitive from '@radix-ui/react-progress';
import { AlertTriangle, Inbox } from 'lucide-react';
import { cn } from '../lib/cn';
import { Button } from './Button';

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-control bg-surface-2', className)} />;
}

export interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
}

export function EmptyState({ title, description, actionLabel, onAction, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-card border border-dashed border-border bg-surface p-8 text-center">
      <div className="mb-3 rounded-pill bg-surface-2 p-3 text-muted" aria-hidden="true">
        {icon ?? <Inbox className="h-6 w-6" strokeWidth={1.5} />}
      </div>
      <h3 className="text-base font-semibold text-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{description}</p>
      {actionLabel && onAction && (
        <Button className="mt-4" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-card border border-danger/40 bg-surface p-8 text-center"
    >
      <div className="mb-3 rounded-pill bg-red-500/10 p-3 text-danger" aria-hidden="true">
        <AlertTriangle className="h-6 w-6" strokeWidth={1.5} />
      </div>
      <h3 className="text-base font-semibold text-text">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted">{message}</p>
      {onRetry && (
        <Button className="mt-4" variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
}

export function ProgressBar({ value, max = 100, label }: ProgressBarProps) {
  const pct = Math.max(0, Math.min(100, Math.round((value / max) * 100)));
  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex justify-between text-xs">
          <span className="font-medium text-text">{label}</span>
          <span className="tabular-nums text-muted">{pct}%</span>
        </div>
      )}
      <ProgressPrimitive.Root
        value={pct}
        aria-label={label ?? 'Progress'}
        className="relative h-2 w-full overflow-hidden rounded-pill bg-surface-2"
      >
        <ProgressPrimitive.Indicator
          style={{ transform: `translateX(-${100 - pct}%)` }}
          className="h-full w-full bg-primary transition-transform duration-base ease-exchange"
        />
      </ProgressPrimitive.Root>
    </div>
  );
}
