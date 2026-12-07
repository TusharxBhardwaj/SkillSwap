import * as React from 'react';
import * as CheckboxPrimitive from '@radix-ui/react-checkbox';
import { Check } from 'lucide-react';
import { cn } from '../lib/cn';

export interface CheckboxProps {
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  error?: string;
}

export function Checkbox({ label, checked, onCheckedChange, disabled, error }: CheckboxProps) {
  const id = React.useId();
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2.5">
        <CheckboxPrimitive.Root
          id={id}
          checked={checked}
          disabled={disabled}
          onCheckedChange={(val) => onCheckedChange(val === true)}
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-[4px] border bg-surface transition-colors duration-fast data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:opacity-50',
            error ? 'border-danger' : 'border-border',
          )}
        >
          <CheckboxPrimitive.Indicator className="text-primary-foreground">
            <Check className="h-3.5 w-3.5" strokeWidth={2} />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
        <label htmlFor={id} className="cursor-pointer select-none text-sm text-text">
          {label}
        </label>
      </div>
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
