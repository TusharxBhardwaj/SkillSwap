import * as React from 'react';
import { cn } from '../lib/cn';

const SIZE_MAP = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-16 w-16',
  xl: 'h-24 w-24',
} as const;

export interface BrandLogoProps {
  size?: keyof typeof SIZE_MAP;
  className?: string;
  alt?: string;
}

/**
 * Renders the SkillSwap logo mark from /brand/logo.svg with an inline SVG fallback.
 */
export function BrandLogo({ size = 'md', className, alt = 'SkillSwap' }: BrandLogoProps) {
  const [failed, setFailed] = React.useState(false);

  if (failed) {
    return (
      <svg
        viewBox="0 0 128 128"
        fill="none"
        aria-label={alt}
        className={cn(SIZE_MAP[size], 'shrink-0 rounded-control', className)}
      >
        <rect width="128" height="128" rx="28" fill="#0B1F3A" />
        <g stroke="#7CC4FF" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round">
          <line x1="64" y1="22" x2="64" y2="106" />
          <line x1="27.6" y1="43" x2="100.4" y2="85" />
          <line x1="100.4" y1="43" x2="27.6" y2="85" />
        </g>
        <g stroke="#FFFFFF" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="53,33 64,22 75,33" />
          <polyline points="53,95 64,106 75,95" />
          <polyline points="32,54 27.6,43 39,39" />
          <polyline points="89,89 100.4,85 96,74" />
          <polyline points="89,39 100.4,43 96,54" />
          <polyline points="32,74 27.6,85 39,89" />
        </g>
        <circle cx="64" cy="64" r="10" fill="#FFFFFF" stroke="#1A73C8" strokeWidth="4" />
      </svg>
    );
  }

  return (
    <img
      src="/brand/logo.svg"
      alt={alt}
      onError={() => setFailed(true)}
      className={cn(SIZE_MAP[size], 'shrink-0 rounded-control object-contain', className)}
    />
  );
}

export function SnowflakeSpinner({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={cn('h-4 w-4 animate-spin', className)}
    >
      <g stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="3.34" y1="7" x2="20.66" y2="17" />
        <line x1="20.66" y1="7" x2="3.34" y2="17" />
        <polyline points="9.5,4.5 12,2 14.5,4.5" />
        <polyline points="9.5,19.5 12,22 14.5,19.5" />
        <polyline points="5.5,9.5 3.34,7 6.5,6.2" />
        <polyline points="17.5,17.8 20.66,17 18.5,14.5" />
        <polyline points="17.5,6.2 20.66,7 18.5,9.5" />
        <polyline points="5.5,14.5 3.34,17 6.5,17.8" />
      </g>
    </svg>
  );
}
