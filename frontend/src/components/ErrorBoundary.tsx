import { Component, type ErrorInfo, type ReactNode } from 'react';

import { buttonClass } from './ui-classes';

type ErrorBoundaryProps = { children: ReactNode };
type ErrorBoundaryState = { hasError: boolean };

/**
 * Catches an error thrown while rendering a page, so one broken page shows a message instead of
 * a blank white screen (React unmounts the whole tree on an uncaught render error).
 *
 * A class on purpose: React has no hook for this yet; `getDerivedStateFromError` and
 * `componentDidCatch` exist only on class components. It catches render errors only: errors in
 * event handlers and API calls are handled where they happen (ErrorMessage, TanStack Query).
 *
 * AppLayout gives it `key={pathname}`, so moving to another page starts with a fresh boundary.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // The place to report to an error tracker (Sentry…) once deployed; the console for now.
    console.error('Page crashed', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <section role="alert" className="mx-auto max-w-lg space-y-4 py-8 text-center">
        <title>Something went wrong · KhelSlot</title>
        <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
        <p className="text-muted">
          This page hit an unexpected error. Reloading usually fixes it; if it keeps happening, try
          again in a few minutes.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className={buttonClass('primary')}
          >
            Reload the page
          </button>
          {/* A plain link, not <Link>: a full page load also clears whatever state broke. */}
          <a href="/" className={buttonClass('outline')}>
            Go home
          </a>
        </div>
      </section>
    );
  }
}
