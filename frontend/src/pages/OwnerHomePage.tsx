import { useAuth } from '../hooks/useAuth';

/** Placeholder for the owner area: venue management comes next. For now it proves role routing. */
export function OwnerHomePage() {
  const { user } = useAuth();

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">Owner area</h1>
      <p className="mt-2 text-slate-600">
        Welcome, {user?.name}. Venue and court management will live here.
      </p>
    </div>
  );
}
