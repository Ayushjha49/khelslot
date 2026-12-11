import { NavLink } from 'react-router';

const ADMIN_LINKS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/venues', label: 'Venues', end: false },
  { to: '/admin/users', label: 'Users', end: false },
  { to: '/admin/reviews', label: 'Reviews', end: false },
  { to: '/admin/refunds', label: 'Refunds', end: false },
] as const;

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm ${
    isActive
      ? 'border-accent-ink font-semibold text-accent-ink'
      : 'border-transparent text-muted hover:text-ink'
  }`;

/** Tabs across the admin area. Scrolls sideways on phones instead of wrapping. */
export function AdminNav() {
  return (
    <nav aria-label="Admin" className="mb-6 flex gap-1 overflow-x-auto border-b border-border">
      {ADMIN_LINKS.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className={linkClass}>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}
