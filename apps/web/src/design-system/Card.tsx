import * as React from 'react';
import { cn } from '../lib/cn';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
}

export function Card({ className, interactive = false, ...props }: CardProps) {
  return (
    <div
      className={cn(
        'rounded-card border border-border bg-surface p-5 transition-shadow duration-fast ease-exchange',
        interactive && 'hover:shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

export interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: React.ReactNode;
}

export function StatCard({ label, value, helper, icon }: StatCardProps) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted">{label}</p>
          <p className="text-2xl font-semibold tabular-nums text-text">{value}</p>
          {helper && <p className="text-xs text-muted">{helper}</p>}
        </div>
        {icon && (
          <div className="rounded-control bg-surface-2 p-2 text-primary" aria-hidden="true">
            {icon}
          </div>
        )}
      </div>
    </Card>
  );
}
