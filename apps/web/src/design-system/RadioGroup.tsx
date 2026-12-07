import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

export interface RadioGroupProps {
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: RadioOption[];
}

export function RadioGroup({ label, value, onValueChange, options }: RadioGroupProps) {
  const groupId = React.useId();
  return (
    <div className="space-y-2" role="radiogroup" aria-labelledby={label ? groupId : undefined}>
      {label && (
        <span id={groupId} className="block text-sm font-medium text-text">
          {label}
        </span>
      )}
      <RadioGroupPrimitive.Root value={value} onValueChange={onValueChange} className="space-y-2">
        {options.map((opt) => {
          const itemId = `${groupId}-${opt.value}`;
          return (
            <div key={opt.value} className="flex items-start gap-2.5">
              <RadioGroupPrimitive.Item
                id={itemId}
                value={opt.value}
                className="mt-0.5 flex h-4 w-4 items-center justify-center rounded-pill border border-border bg-surface data-[state=checked]:border-primary"
              >
                <RadioGroupPrimitive.Indicator className="h-2 w-2 rounded-pill bg-primary" />
              </RadioGroupPrimitive.Item>
              <label htmlFor={itemId} className="cursor-pointer space-y-0.5 text-sm">
                <span className="block font-medium text-text">{opt.label}</span>
                {opt.description && <span className="block text-xs text-muted">{opt.description}</span>}
              </label>
            </div>
          );
        })}
      </RadioGroupPrimitive.Root>
    </div>
  );
}
