import { Outlet, Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { AccountPage } from './pages/AccountPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { ManageVenuePage } from './pages/ManageVenuePage';
import { NewVenuePage } from './pages/NewVenuePage';
import { OwnerHomePage } from './pages/OwnerHomePage';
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
        {/* One guard for the whole owner area; the pages render in <Outlet />. */}
        <Route
          path="owner"
          element={
            <RequireAuth roles={['OWNER']}>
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
