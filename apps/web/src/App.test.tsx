import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App routing smoke test', () => {
  it('renders LandingPage at /', () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(
      screen.getByRole('heading', {
        name: /Teach what you know\. Learn what you need\./i,
      }),
    ).toBeInTheDocument();
  });

  it('renders 404 page on unknown route', () => {
    window.history.pushState({}, '', '/nonexistent-route');
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});
