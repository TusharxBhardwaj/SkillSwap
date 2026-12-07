import * as AvatarPrimitive from '@radix-ui/react-avatar';
import { cn } from '../lib/cn';

export interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  presence?: 'online' | 'offline';
  className?: string;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function Avatar({ src, name, size = 'md', presence, className }: AvatarProps) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-14 w-14 text-base',
  };

  return (
    <div className={cn('relative inline-flex shrink-0', className)}>
      <AvatarPrimitive.Root
        className={cn(
          'inline-flex items-center justify-center overflow-hidden rounded-pill border border-border bg-primary-soft font-medium text-primary-soft-text select-none',
          sizes[size],
        )}
      >
        {src && (
          <AvatarPrimitive.Image
            src={src}
            alt={name}
            className="h-full w-full object-cover"
          />
        )}
        <AvatarPrimitive.Fallback delayMs={100}>{getInitials(name)}</AvatarPrimitive.Fallback>
      </AvatarPrimitive.Root>
      {presence && (
        <span
          role="img"
          aria-label={presence === 'online' ? 'Online' : 'Offline'}
          className={cn(
            'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-pill ring-2 ring-surface',
            presence === 'online' ? 'bg-success' : 'bg-muted',
          )}
        />
      )}
    </div>
  );
}
