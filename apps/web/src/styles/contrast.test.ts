import { describe, expect, it } from 'vitest';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
  ) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Design token WCAG 2.1 AA contrast (>= 4.5:1)', () => {
  const pairs: Array<{ name: string; fg: string; bg: string }> = [
    // Light theme (White-coded Glacier / Snow palette)
    { name: 'Light: Logo Navy text on Mist bg', fg: '#0b1f3a', bg: '#f7fafd' },
    { name: 'Light: Logo Navy text on Snow surface', fg: '#0b1f3a', bg: '#ffffff' },
    { name: 'Light: Muted Ink on Snow surface', fg: '#4a5d78', bg: '#ffffff' },
    { name: 'Light: Muted Ink on Mist bg', fg: '#4a5d78', bg: '#f7fafd' },
    { name: 'Light: Snow foreground on Link Blue primary', fg: '#ffffff', bg: '#1a73c8' },
    { name: 'Light: Logo Navy on primary-soft', fg: '#0b1f3a', bg: '#e8f3fe' },
    { name: 'Light: Logo Navy on Glacier Blue accent', fg: '#0b1f3a', bg: '#7cc4ff' },
    { name: 'Light: danger text on Snow', fg: '#c62828', bg: '#ffffff' },
    // Dark theme
    { name: 'Dark: text on bg', fg: '#f7fafd', bg: '#081324' },
    { name: 'Dark: text on surface', fg: '#f7fafd', bg: '#0b1f3a' },
    { name: 'Dark: text-muted on surface', fg: '#a9c1de', bg: '#0b1f3a' },
    { name: 'Dark: text-muted on bg', fg: '#a9c1de', bg: '#081324' },
    { name: 'Dark: Logo Navy on Glacier Blue primary', fg: '#0b1f3a', bg: '#7cc4ff' },
    { name: 'Dark: Glacier Blue on primary-soft', fg: '#7cc4ff', bg: '#122e52' },
    { name: 'Dark: Logo Navy on Glacier Blue accent', fg: '#0b1f3a', bg: '#7cc4ff' },
  ];

  for (const pair of pairs) {
    it(`${pair.name} meets >= 4.5:1`, () => {
      const ratio = contrastRatio(pair.fg, pair.bg);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    });
  }
});
