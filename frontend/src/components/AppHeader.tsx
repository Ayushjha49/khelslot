import { Link, NavLink, useNavigate } from 'react-router';

import { useAuth } from '../hooks/useAuth';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  isActive ? 'font-semibold text-emerald-700' : 'text-slate-600 hover:text-emerald-700';

export function AppHeader() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <nav className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link to="/" className="text-xl font-bold text-emerald-700">
          KhelSlot
        </Link>

        <div className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 text-sm">
          {/* Public: shown to everyone, logged in or not. */}
          <NavLink to="/venues" className={navLinkClass}>
            Venues
          </NavLink>
          {/* Render nothing while the startup refresh runs, so "Log in" doesn't flash. */}
          {status !== 'loading' &&
            (user ? (
              <>
                {user.role === 'PLAYER' && (
                  <NavLink to="/bookings" className={navLinkClass}>
                    My bookings
                  </NavLink>
                )}
                {user.role === 'OWNER' && (
                  <NavLink to="/owner" className={navLinkClass}>
                    Owner area
                  </NavLink>
                )}
                <NavLink to="/account" className={navLinkClass}>
                  {user.name} <span className="text-slate-400">({user.role.toLowerCase()})</span>
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-md border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-100"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Log in
                </NavLink>
                <NavLink
                  to="/register"
                  className="rounded-md bg-emerald-600 px-3 py-1 text-white hover:bg-emerald-700"
                >
                  Sign up
                </NavLink>
              </>
            ))}
        </div>
      </nav>
    </header>
  );
}
