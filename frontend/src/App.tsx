import { Outlet, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { OwnerBookingAlerts } from './features/realtime/OwnerBookingAlerts';
import { AccountPage } from './pages/AccountPage';
import { BookingPage } from './pages/BookingPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { ManageVenuePage } from './pages/ManageVenuePage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NewVenuePage } from './pages/NewVenuePage';
import { OwnerHomePage } from './pages/OwnerHomePage';
import { PaymentCallbackPage } from './pages/PaymentCallbackPage';
import { RegisterPage } from './pages/RegisterPage';
import { VenueDetailPage } from './pages/VenueDetailPage';
import { VenuesPage } from './pages/VenuesPage';
import { RequireAuth } from './routes/RequireAuth';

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
        </Route>
      </Route>
    </Routes>
  );
}
