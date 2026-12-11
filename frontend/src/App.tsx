import { type ComponentType, lazy } from 'react';
import { Outlet, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { AdminNav } from './features/admin/AdminNav';
import { OwnerBookingAlerts } from './features/realtime/OwnerBookingAlerts';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { VenueDetailPage } from './pages/VenueDetailPage';
import { VenuesPage } from './pages/VenuesPage';
import { RequireAuth } from './routes/RequireAuth';

/** `lazy()` wants a default export; our pages use named exports (docs/CONVENTIONS.md). */
function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
) {
  return lazy(() => load().then((module) => ({ default: module[name] })));
}

// Code splitting: the browsing pages (home, venues, a venue) ship in the main bundle; everything
// else is a separate file, downloaded the first time someone opens it. Login and register too:
// their form libraries (Zod, React Hook Form) are ~45 kB gzipped that browsing doesn't need.
// A first-time visitor browsing venues never downloads the owner calendar or the admin tables.
// The dashboard alone pulls in Recharts (~120 kB gzipped).
const LoginPage = lazyPage(() => import('./pages/LoginPage'), 'LoginPage');
const RegisterPage = lazyPage(() => import('./pages/RegisterPage'), 'RegisterPage');
const AccountPage = lazyPage(() => import('./pages/AccountPage'), 'AccountPage');
const MyBookingsPage = lazyPage(() => import('./pages/MyBookingsPage'), 'MyBookingsPage');
const BookingPage = lazyPage(() => import('./pages/BookingPage'), 'BookingPage');
const PaymentCallbackPage = lazyPage(
  () => import('./pages/PaymentCallbackPage'),
  'PaymentCallbackPage',
);
const OwnerHomePage = lazyPage(() => import('./pages/OwnerHomePage'), 'OwnerHomePage');
const NewVenuePage = lazyPage(() => import('./pages/NewVenuePage'), 'NewVenuePage');
const ManageVenuePage = lazyPage(() => import('./pages/ManageVenuePage'), 'ManageVenuePage');
const VenueCalendarPage = lazyPage(() => import('./pages/VenueCalendarPage'), 'VenueCalendarPage');
const VenueReviewsPage = lazyPage(() => import('./pages/VenueReviewsPage'), 'VenueReviewsPage');
const VenueDashboardPage = lazyPage(
  () => import('./pages/VenueDashboardPage'),
  'VenueDashboardPage',
);
const AdminOverviewPage = lazyPage(() => import('./pages/AdminOverviewPage'), 'AdminOverviewPage');
const AdminVenuesPage = lazyPage(() => import('./pages/AdminVenuesPage'), 'AdminVenuesPage');
const AdminUsersPage = lazyPage(() => import('./pages/AdminUsersPage'), 'AdminUsersPage');
const AdminReviewsPage = lazyPage(() => import('./pages/AdminReviewsPage'), 'AdminReviewsPage');
const AdminRefundsPage = lazyPage(() => import('./pages/AdminRefundsPage'), 'AdminRefundsPage');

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
          <Route path="venues/:venueId/dashboard" element={<VenueDashboardPage />} />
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
        {/* Last resort: any URL nothing above matched. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
