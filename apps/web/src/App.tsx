import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { BrandLogo, SnowflakeSpinner, ToastProvider } from './design-system';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './features/auth/AuthPages';
import { ForbiddenPage, NotFoundPage } from './features/errors/ErrorPages';
import { LandingPage } from './features/landing/LandingPage';
import { OnboardingPage } from './features/profile/OnboardingPage';
import { ProfilePage } from './features/profile/ProfilePage';
import { SettingsPage } from './features/profile/SettingsPage';
import { DiscoverPage } from './features/discovery/DiscoverPage';
import { GroupDetailPage } from './features/groups/GroupDetailPage';
import { GroupsPage } from './features/groups/GroupsPage';
import { MessagesPage } from './features/chat/MessagesPage';
import { NotificationPrefsPage, NotificationsPage } from './features/notifications/NotificationsPage';
import { MatchesPage } from './features/matches/MatchesPage';
import { PublicProfilePage } from './features/matches/PublicProfilePage';
import { SearchPage } from './features/search/SearchPage';
import { SessionsPage } from './features/sessions/SessionsPage';
import { refreshAccessToken } from './lib/api';
import { applyThemeToDom, useUiStore } from './lib/theme';
import { AppShell } from './routes/AppShell';
import { ErrorBoundary } from './routes/ErrorBoundary';
import { NetworkStatusBanner } from './routes/NetworkStatusBanner';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { PublicLayout } from './routes/PublicLayout';

const DesignGalleryPage = React.lazy(() =>
  import('./features/design/DesignGalleryPage').then((m) => ({ default: m.DesignGalleryPage })),
);
const AdminDashboardPage = React.lazy(() =>
  import('./features/admin/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageLoader() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6">
      <BrandLogo size="md" />
      <div className="flex items-center gap-2 text-xs font-medium text-muted">
        <SnowflakeSpinner className="h-4 w-4 text-primary" />
        <span>Loading SkillSwap…</span>
      </div>
    </div>
  );
}

export function App() {
  const theme = useUiStore((s) => s.theme);

  React.useEffect(() => {
    applyThemeToDom(theme);
  }, [theme]);

  React.useEffect(() => {
    void refreshAccessToken();
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <NetworkStatusBanner />
          <BrowserRouter>
            <React.Suspense fallback={<PageLoader />}>
              <Routes>
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  {import.meta.env.DEV && <Route path="/design" element={<DesignGalleryPage />} />}
                  <Route path="/403" element={<ForbiddenPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                <Route
                  path="/app"
                  element={
                    <ProtectedRoute>
                      <AppShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/app/discover" replace />} />
                  <Route path="onboarding" element={<OnboardingPage />} />
                  <Route path="discover" element={<DiscoverPage />} />
                  <Route path="search" element={<SearchPage />} />
                  <Route path="matches" element={<MatchesPage />} />
                  <Route path="users/:id" element={<PublicProfilePage />} />
                  <Route path="sessions" element={<SessionsPage />} />
                  <Route path="messages" element={<MessagesPage />} />
                  <Route path="groups" element={<GroupsPage />} />
                  <Route path="groups/:id" element={<GroupDetailPage />} />
                  <Route path="profile" element={<ProfilePage />} />
                  <Route path="settings" element={<SettingsPage />} />
                  <Route path="notifications" element={<NotificationsPage />} />
                  <Route path="settings/notifications" element={<NotificationPrefsPage />} />
                  <Route
                    path="admin"
                    element={
                      <ProtectedRoute roles={['admin', 'moderator']}>
                        <AdminDashboardPage />
                      </ProtectedRoute>
                    }
                  />
                </Route>
              </Routes>
            </React.Suspense>
          </BrowserRouter>
        </ToastProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
