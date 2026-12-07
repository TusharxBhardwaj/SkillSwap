import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-pill px-2.5 py-0.5 text-xs font-medium',
  {
    variants: {
      variant: {
        neutral: 'bg-surface-2 text-text',
        primary: 'bg-primary-soft text-primary-soft-text',
        accent: 'bg-accent-soft text-accent-foreground dark:text-accent',
        success: 'bg-emerald-500/10 text-success',
        warning: 'bg-amber-500/10 text-warning',
        danger: 'bg-red-500/10 text-danger',
        info: 'bg-blue-500/10 text-info',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
}

export function Chip({ className, selected = false, type = 'button', ...props }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-pill border px-3 py-1 text-xs font-medium transition-colors duration-fast ease-exchange',
        selected
          ? 'border-primary bg-primary-soft text-primary-soft-text'
          : 'border-border bg-surface text-muted hover:bg-surface-2 hover:text-text',
        className,
      )}
      {...props}
    />
  );
}
