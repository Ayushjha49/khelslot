import { lazy, Suspense } from 'react';
import { Outlet, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { AdminNav } from './features/admin/AdminNav';
import { OwnerBookingAlerts } from './features/realtime/OwnerBookingAlerts';
import { AccountPage } from './pages/AccountPage';
import { AdminOverviewPage } from './pages/AdminOverviewPage';
import { AdminRefundsPage } from './pages/AdminRefundsPage';
import { AdminReviewsPage } from './pages/AdminReviewsPage';
import { AdminUsersPage } from './pages/AdminUsersPage';
import { AdminVenuesPage } from './pages/AdminVenuesPage';
import { BookingPage } from './pages/BookingPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { ManageVenuePage } from './pages/ManageVenuePage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NewVenuePage } from './pages/NewVenuePage';
import { OwnerHomePage } from './pages/OwnerHomePage';
import { PaymentCallbackPage } from './pages/PaymentCallbackPage';
import { RegisterPage } from './pages/RegisterPage';
import { VenueCalendarPage } from './pages/VenueCalendarPage';
import { VenueReviewsPage } from './pages/VenueReviewsPage';
import { VenueDetailPage } from './pages/VenueDetailPage';
import { VenuesPage } from './pages/VenuesPage';
import { RequireAuth } from './routes/RequireAuth';

// Loaded only when an owner opens a dashboard: it pulls in the chart library (Recharts), which
// would otherwise add ~125 kB gzipped to every page, players' included.
const VenueDashboardPage = lazy(() =>
  import('./pages/VenueDashboardPage').then((module) => ({ default: module.VenueDashboardPage })),
);

export function App() {
  return (
    <Routes>
      {/* Layout route: every page below renders inside AppLayout's <Outlet />. */}
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="venues" element={<VenuesPage />} />
        <Route path="venues/:slug" element={<VenueDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route
          path="account"
          element={
            <RequireAuth>
              <AccountPage />
            </RequireAuth>
          }
        />
        {/* The player's bookings: one guard for the list and each booking's page. */}
        <Route
          path="bookings"
          element={
            <RequireAuth roles={['PLAYER']}>
              <Outlet />
            </RequireAuth>
          }
        >
          <Route index element={<MyBookingsPage />} />
          <Route path=":bookingId" element={<BookingPage />} />
        </Route>
        {/* Khalti sends the player back here after paying (the return_url set by the backend). */}
        <Route
          path="payment/callback"
          element={
            <RequireAuth roles={['PLAYER']}>
              <PaymentCallbackPage />
            </RequireAuth>
          }
        />
        {/* One guard for the whole owner area; the pages render in <Outlet />. */}
        <Route
          path="owner"
          element={
            <RequireAuth roles={['OWNER']}>
              <OwnerBookingAlerts />
              <Outlet />
            </RequireAuth>
          }
        >
          <Route index element={<OwnerHomePage />} />
          <Route path="venues/new" element={<NewVenuePage />} />
          <Route path="venues/:venueId" element={<ManageVenuePage />} />
          <Route path="venues/:venueId/calendar" element={<VenueCalendarPage />} />
          <Route path="venues/:venueId/reviews" element={<VenueReviewsPage />} />
          <Route
            path="venues/:venueId/dashboard"
            element={
              <Suspense fallback={<p className="text-muted">Loading dashboard…</p>}>
                <VenueDashboardPage />
              </Suspense>
            }
          />
        </Route>
        {/* The admin area: one guard, tabs on top, the pages below. */}
        <Route
          path="admin"
          element={
            <RequireAuth roles={['ADMIN']}>
              <h1 className="mb-4 font-display text-2xl font-bold text-ink">Admin</h1>
              <AdminNav />
              <Outlet />
            </RequireAuth>
          }
        >
          <Route index element={<AdminOverviewPage />} />
          <Route path="venues" element={<AdminVenuesPage />} />
          <Route path="users" element={<AdminUsersPage />} />
          <Route path="reviews" element={<AdminReviewsPage />} />
          <Route path="refunds" element={<AdminRefundsPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
