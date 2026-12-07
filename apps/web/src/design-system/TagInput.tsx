import * as React from 'react';
import { X } from 'lucide-react';
import { cn } from '../lib/cn';

export interface TagOption {
  id: string;
  label: string;
}

export interface TagInputProps {
  label?: string;
  tags: TagOption[];
  suggestions?: TagOption[];
  onAdd: (tag: TagOption) => void;
  onRemove: (id: string) => void;
  placeholder?: string;
  maxTags?: number;
  error?: string;
}

export function TagInput({
  label,
  tags,
  suggestions = [],
  onAdd,
  onRemove,
  placeholder = 'Add a skill...',
  maxTags = 15,
  error,
}: TagInputProps) {
  const [query, setQuery] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const id = React.useId();

  const selectedIds = new Set(tags.map((t) => t.id));
  const filtered = suggestions
    .filter((s) => !selectedIds.has(s.id) && s.label.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 8);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && query === '' && tags.length > 0) {
      const last = tags[tags.length - 1];
      if (last) onRemove(last.id);
    } else if (e.key === 'Enter' && filtered.length > 0 && tags.length < maxTags) {
      e.preventDefault();
      const first = filtered[0];
      if (first) {
        onAdd(first);
        setQuery('');
      }
    }
  };

  return (
    <div className="relative space-y-1.5">
      {label && (
        <label htmlFor={id} className="block text-sm font-medium text-text">
          {label}
        </label>
      )}
      <div
        className={cn(
          'flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-control border bg-surface px-2.5 py-1.5',
          error ? 'border-danger' : 'border-border',
        )}
      >
        {tags.map((tag) => (
          <span
            key={tag.id}
            className="inline-flex items-center gap-1 rounded-pill bg-primary-soft px-2.5 py-0.5 text-xs font-medium text-primary-soft-text"
          >
            {tag.label}
            <button
              type="button"
              aria-label={`Remove ${tag.label}`}
              onClick={() => onRemove(tag.id)}
              className="rounded-pill p-0.5 hover:bg-primary/15"
            >
              <X className="h-3 w-3" strokeWidth={1.5} />
            </button>
          </span>
        ))}
        <input
          id={id}
          type="text"
          value={query}
          disabled={tags.length >= maxTags}
          placeholder={tags.length >= maxTags ? `Max ${maxTags} reached` : placeholder}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className="min-w-[120px] flex-1 bg-transparent text-sm text-text placeholder:text-muted focus:outline-none"
        />
      </div>
      {open && query.trim().length > 0 && filtered.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-48 w-full overflow-auto rounded-card border border-border bg-surface p-1 shadow-md"
        >
          {filtered.map((item) => (
            <li key={item.id} role="option" aria-selected={false}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onAdd(item);
                  setQuery('');
                  setOpen(false);
                }}
                className="w-full rounded-control px-3 py-1.5 text-left text-sm text-text hover:bg-surface-2"
              >
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
