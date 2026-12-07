import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../design-system';
import { SearchPage } from './SearchPage';

describe('Global Search UI', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('CommandPalette triggers onSubmitQuery on Enter', async () => {
    const user = userEvent.setup();
    const onSubmitQuery = vi.fn();
    render(
      <CommandPalette
        open
        onOpenChange={() => undefined}
        items={[]}
        onSubmitQuery={onSubmitQuery}
      />,
    );

    const input = screen.getByPlaceholderText(/Search pages, skills, or peers/i);
    await user.type(input, 'Python{Enter}');
    expect(onSubmitQuery).toHaveBeenCalledWith('Python');
  });

  it('SearchPage renders escaped highlight segments safely', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          items: [
            {
              id: 's1',
              type: 'skill',
              title: '<script>Python</script>',
              subtitle: 'Programming',
              score: 300,
              highlights: [
                { text: '<script>', matched: false },
                { text: 'Python', matched: true },
                { text: '</script>', matched: false },
              ],
            },
          ],
          page: 1,
          limit: 20,
          total: 1,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/app/search?q=Python']}>
          <SearchPage />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('Python', { selector: 'mark' })).toBeInTheDocument();
      expect(screen.getByText('<script>')).toBeInTheDocument();
    });
  });
});
