import { Monitor, Moon, Sun } from 'lucide-react';
import { Dropdown } from '../design-system';
import { IconButton } from '../design-system';
import { useUiStore, type ThemeMode } from '../lib/theme';

export function ThemeToggle() {
  const { theme, setTheme } = useUiStore();

  const icon =
    theme === 'dark' ? (
      <Moon className="h-4 w-4" strokeWidth={1.5} />
    ) : theme === 'light' ? (
      <Sun className="h-4 w-4" strokeWidth={1.5} />
    ) : (
      <Monitor className="h-4 w-4" strokeWidth={1.5} />
    );

  const items: { label: string; mode: ThemeMode; icon: React.ReactNode }[] = [
    { label: 'System', mode: 'system', icon: <Monitor className="h-4 w-4" strokeWidth={1.5} /> },
    { label: 'Light', mode: 'light', icon: <Sun className="h-4 w-4" strokeWidth={1.5} /> },
    { label: 'Dark', mode: 'dark', icon: <Moon className="h-4 w-4" strokeWidth={1.5} /> },
  ];

  return (
    <Dropdown
      trigger={
        <IconButton label={`Theme: ${theme}`} variant="secondary" size="sm">
          {icon}
        </IconButton>
      }
      items={items.map((item) => ({
        label: item.label,
        icon: item.icon,
        onSelect: () => setTheme(item.mode),
      }))}
    />
  );
}
