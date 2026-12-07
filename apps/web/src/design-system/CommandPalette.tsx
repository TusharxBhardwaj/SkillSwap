import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { Search } from 'lucide-react';

export interface CommandItem {
  id: string;
  label: string;
  category: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: CommandItem[];
  placeholder?: string;
  onQueryChange?: (query: string) => void;
  onSubmitQuery?: (query: string) => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  items,
  placeholder = 'Search pages, skills, or peers...',
  onQueryChange,
  onSubmitQuery,
}: CommandPaletteProps) {
  const [query, setQuery] = React.useState('');

  React.useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const filtered = onQueryChange
    ? items
    : items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45" />
        <DialogPrimitive.Content
          aria-label="Global command search"
          className="fixed left-1/2 top-[15%] z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-card border border-border bg-surface shadow-lg"
        >
          <DialogPrimitive.Title className="sr-only">Command Palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Quickly navigate or search across SkillSwap
          </DialogPrimitive.Description>
          <div className="flex items-center gap-2 border-b border-border px-4 py-3">
            <Search className="h-4 w-4 text-muted" strokeWidth={1.5} aria-hidden="true" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                onQueryChange?.(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim() && onSubmitQuery) {
                  e.preventDefault();
                  onSubmitQuery(query.trim());
                  onOpenChange(false);
                }
              }}
              placeholder={placeholder}
              aria-label={placeholder}
              className="w-full bg-transparent text-sm text-text placeholder:text-muted focus:outline-none"
            />
            <kbd className="rounded-control border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[11px] text-muted">
              ESC
            </kbd>
          </div>
          <ul className="max-h-72 overflow-y-auto p-2" role="listbox">
            {filtered.length === 0 ? (
              <li className="px-3 py-6 text-center text-sm text-muted">No results found</li>
            ) : (
              filtered.map((item) => (
                <li key={item.id} role="option" aria-selected={false}>
                  <button
                    type="button"
                    onClick={() => {
                      item.onSelect();
                      onOpenChange(false);
                    }}
                    className="flex w-full items-center justify-between rounded-control px-3 py-2 text-left text-sm text-text hover:bg-surface-2"
                  >
                    <span>{item.label}</span>
                    <span className="text-xs text-muted">{item.category}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
