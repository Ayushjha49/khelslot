import { Outlet } from 'react-router';

import { AppHeader } from './AppHeader';

/** Shared frame for every page: header on top, the matched page in <Outlet />. */
export function AppLayout() {
  return (
    <div className="min-h-screen bg-bg">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Outlet />
      </main>
    </div>
  );
}
