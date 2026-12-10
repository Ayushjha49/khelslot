import { Route, Routes } from 'react-router';

import { AppLayout } from './components/AppLayout';
import { AccountPage } from './pages/AccountPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { OwnerHomePage } from './pages/OwnerHomePage';
import { RegisterPage } from './pages/RegisterPage';
import { RequireAuth } from './routes/RequireAuth';

export function App() {
  return (
    <Routes>
      {/* Layout route: every page below renders inside AppLayout's <Outlet />. */}
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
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
        <Route
          path="owner"
          element={
            <RequireAuth roles={['OWNER']}>
              <OwnerHomePage />
            </RequireAuth>
          }
        />
      </Route>
    </Routes>
  );
}
