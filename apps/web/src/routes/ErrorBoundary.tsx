import * as React from 'react';
import { BrandLogo, ErrorState } from '../design-system';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unexpected application error',
    };
  }

  override render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-bg p-6">
          <div className="w-full max-w-md space-y-4">
            <div className="flex justify-center">
              <BrandLogo size="md" />
            </div>
            <ErrorState
              title="Something went wrong"
              message={this.state.message}
              onRetry={() => window.location.reload()}
            />
          </div>
        </main>
      );
    }
    return this.props.children;
  }
}
