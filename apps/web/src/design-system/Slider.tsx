import * as React from 'react';
import * as SliderPrimitive from '@radix-ui/react-slider';

export interface SliderProps {
  label?: string;
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  valueLabel?: string;
}

export function Slider({
  label,
  value,
  onValueChange,
  min = 1,
  max = 5,
  step = 1,
  valueLabel,
}: SliderProps) {
  const id = React.useId();
  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between text-sm">
          <label htmlFor={id} className="font-medium text-text">
            {label}
          </label>
          <span className="font-mono text-xs tabular-nums text-muted">{valueLabel ?? value}</span>
        </div>
      )}
      <SliderPrimitive.Root
        id={id}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(vals) => {
          const next = vals[0];
          if (next !== undefined) onValueChange(next);
        }}
        className="relative flex h-5 w-full touch-none select-none items-center"
      >
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-pill bg-surface-2">
          <SliderPrimitive.Range className="absolute h-full bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          aria-label={label ?? 'Slider'}
          className="block h-4 w-4 rounded-pill border-2 border-primary bg-surface shadow-sm transition-transform duration-fast hover:scale-110"
        />
      </SliderPrimitive.Root>
    </div>
  );
}
