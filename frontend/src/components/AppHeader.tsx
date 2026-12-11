import { Link, NavLink, useNavigate } from 'react-router';

import { useAuth } from '../hooks/useAuth';
import { ThemeToggle } from './ThemeToggle';
import { buttonClass } from './ui-classes';

const navLinkClass = ({ isActive }: { isActive: boolean }) =>
  isActive
    ? 'font-semibold text-ink underline decoration-accent decoration-[3px] underline-offset-[6px]'
    : 'font-medium text-muted hover:text-ink';

export function AppHeader() {
  const { status, user, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/');
  }

  // Phones: logo + the one main action (Log out / Sign up) on the first row, links on a second row.
  // Wider screens: everything on one row.
  const mainAction =
    status === 'loading' ? null : user ? (
      <button
        type="button"
        onClick={handleLogout}
        className={buttonClass('outline', 'px-4 py-1.5')}
      >
        Log out
      </button>
    ) : (
      <NavLink to="/register" className={buttonClass('secondary', 'px-4 py-1.5')}>
        Sign up
      </NavLink>
    );

  return (
    <header className="border-b border-border bg-surface">
      <nav className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-6">
        <Link to="/" className="mr-auto font-display text-2xl font-bold tracking-tight text-ink">
          Khel<span className="text-accent-ink">Slot</span>
        </Link>

        <div className="order-last flex w-full flex-wrap items-center gap-x-5 gap-y-1 text-sm sm:order-none sm:w-auto sm:justify-end">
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
                {user.role === 'ADMIN' && (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                )}
                <NavLink to="/account" className={navLinkClass}>
                  {user.name}
                </NavLink>
              </>
            ) : (
              <NavLink to="/login" className={navLinkClass}>
                Log in
              </NavLink>
            ))}
        </div>

        <div className="flex items-center gap-3">
          <ThemeToggle />
          {mainAction}
        </div>
      </nav>
    </header>
  );
}
