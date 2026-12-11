import { Suspense } from 'react';
import { Outlet, useLocation } from 'react-router';

import { AppHeader } from './AppHeader';
import { ErrorBoundary } from './ErrorBoundary';
import { ServerWakeNotice } from './ServerWakeNotice';

/**
 * Shared frame for every page: header on top, the matched page in <Outlet />.
 * The error boundary wraps only the page, so after a crash the header still works.
 */
export function AppLayout() {
  const { pathname } = useLocation();

  return (
    <div className="min-h-screen bg-bg">
      {/* Keyboard users can jump past the header straight to the page. */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-surface focus:px-4 focus:py-2 focus:text-ink"
      >
        Skip to content
      </a>
      <AppHeader />
      <ServerWakeNotice />
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {/* Suspense shows the fallback while a lazily loaded page downloads (see App.tsx); if
            the download fails (offline, or an old file gone after a deploy), the boundary
            catches it and offers a reload. */}
        <ErrorBoundary key={pathname}>
          <Suspense fallback={<p className="text-muted">Loading…</p>}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
