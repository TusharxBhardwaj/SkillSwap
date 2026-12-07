import * as React from 'react';
import {
  ArrowLeftRight,
  Bell,
  Calendar,
  Compass,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Shield,
  User,
  Users,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Avatar, BrandLogo, CommandPalette, Dropdown, IconButton } from '../design-system';
import { API_BASE_URL, apiFetch } from '../lib/api';
import { useAuthStore } from '../lib/auth';
import { cn } from '../lib/cn';
import { getSocket } from '../lib/socket';
import { useUiStore } from '../lib/theme';
import { ThemeToggle } from './ThemeToggle';

const NAV_ITEMS = [
  { to: '/app/discover', label: 'Discover', icon: Compass },
  { to: '/app/matches', label: 'Matches', icon: ArrowLeftRight },
  { to: '/app/sessions', label: 'Sessions', icon: Calendar },
  { to: '/app/messages', label: 'Messages', icon: MessageSquare },
  { to: '/app/groups', label: 'Groups', icon: Users },
  { to: '/app/profile', label: 'Profile', icon: User },
  { to: '/app/settings', label: 'Settings', icon: Settings },
];

export function AppShell() {
  const { sidebarCollapsed, toggleSidebar } = useUiStore();
  const { user, clearSession } = useAuthStore();
  const queryClient = useQueryClient();
  const [paletteOpen, setPaletteOpen] = React.useState(false);

  const notifQuery = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ unreadCount: number }>('/api/v1/notifications'),
    enabled: Boolean(user),
  });

  React.useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onNotif = () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    socket.on('notification:new', onNotif);
    return () => {
      socket.off('notification:new', onNotif);
    };
  }, [queryClient]);
  const [suggestItems, setSuggestItems] = React.useState<
    Array<{ id: string; label: string; category: string; onSelect: () => void }>
  >([]);
  const navigate = useNavigate();

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const debounceRef = React.useRef<number | undefined>(undefined);
  const abortRef = React.useRef<AbortController | null>(null);

  const handlePaletteQueryChange = (q: string) => {
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    abortRef.current?.abort();
    const trimmed = q.trim();
    if (!trimmed) {
      setSuggestItems([]);
      return;
    }
    debounceRef.current = window.setTimeout(async () => {
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const res = await apiFetch<{
          suggestions: Array<{ id: string; type: string; label: string; subtitle: string }>;
        }>(`/api/v1/search/suggest?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        setSuggestItems(
          res.suggestions.map((s) => ({
            id: `${s.type}-${s.id}`,
            label: s.label,
            category: s.subtitle,
            onSelect: () => navigate(`/app/search?q=${encodeURIComponent(s.label)}`),
          })),
        );
      } catch {
        // Ignore aborted or offline suggest requests
      }
    }, 200);
  };

  const handleLogout = async () => {
    await apiFetch('/api/v1/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearSession();
    navigate('/login');
  };

  const commandItems = NAV_ITEMS.map((item) => ({
    id: item.to,
    label: item.label,
    category: 'Navigation',
    onSelect: () => navigate(item.to),
  }));

  return (
    <div className="flex min-h-screen bg-bg text-text">
      {/* Desktop & Tablet Sidebar */}
      <aside
        aria-label="Sidebar navigation"
        className={cn(
          'hidden border-r border-border bg-surface transition-all duration-base ease-exchange sm:flex sm:flex-col',
          sidebarCollapsed ? 'w-16' : 'w-16 lg:w-60',
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-3">
          <Link to="/" aria-label="SkillSwap home" className="flex items-center rounded-control">
            <BrandLogo size="sm" alt="SkillSwap" />
          </Link>
          <IconButton
            label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            size="sm"
            onClick={toggleSidebar}
            className="hidden lg:inline-flex"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.5} />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.5} />
            )}
          </IconButton>
        </div>

        <nav className="flex-1 space-y-1 p-2">
          {[
            ...NAV_ITEMS,
            ...(user?.role === 'admin' || user?.role === 'moderator'
              ? [{ to: '/app/admin', label: 'Admin', icon: Shield }]
              : []),
          ].map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-control px-3 py-2 text-sm font-medium transition-colors duration-fast',
                    isActive
                      ? 'bg-primary-soft text-primary-soft-text'
                      : 'text-muted hover:bg-surface-2 hover:text-text',
                  )
                }
              >
                <Icon className="h-5 w-5 shrink-0" strokeWidth={1.5} aria-hidden="true" />
                {!sidebarCollapsed && <span className="hidden lg:inline">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col pb-16 sm:pb-0">
        <header className="flex h-16 items-center justify-between gap-4 border-b border-border bg-surface px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 w-full max-w-sm items-center justify-between rounded-control border border-border bg-surface-2 px-3 text-xs text-muted hover:text-text"
          >
            <span className="inline-flex items-center gap-2">
              <Search className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              <span>Search peers, skills, groups...</span>
            </span>
            <kbd className="hidden rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] sm:inline">
              Ctrl K
            </kbd>
          </button>

          <div className="flex items-center gap-2">
            <Link to="/app/notifications" className="relative" aria-label="Notifications">
              <IconButton label="Notifications" variant="secondary" size="sm">
                <Bell className="h-4 w-4" strokeWidth={1.5} />
              </IconButton>
              {(notifQuery.data?.unreadCount ?? 0) > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-pill bg-primary px-1 text-[10px] font-semibold tabular-nums text-primary-foreground">
                  {notifQuery.data!.unreadCount}
                </span>
              )}
            </Link>
            <ThemeToggle />
            <Dropdown
              trigger={
                <button
                  type="button"
                  aria-label="Account menu"
                  className="rounded-pill focus-visible:outline-none"
                >
                  <Avatar
                    name={user?.displayName ?? 'Student'}
                    src={user?.avatarUrl ? `${API_BASE_URL}${user.avatarUrl}` : null}
                    size="sm"
                  />
                </button>
              }
              items={[
                { label: 'Profile', onSelect: () => navigate('/app/profile') },
                { label: 'Settings', onSelect: () => navigate('/app/settings') },
                { label: 'Sign out', danger: true, onSelect: handleLogout },
              ]}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 flex h-16 items-center justify-around border-t border-border bg-surface sm:hidden"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium',
                  isActive ? 'text-primary' : 'text-muted',
                )
              }
            >
              <Icon className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <CommandPalette
        open={paletteOpen}
        onOpenChange={setPaletteOpen}
        items={suggestItems.length > 0 ? suggestItems : commandItems}
        onQueryChange={handlePaletteQueryChange}
        onSubmitQuery={(q) => navigate(`/app/search?q=${encodeURIComponent(q)}`)}
      />
    </div>
  );
}
