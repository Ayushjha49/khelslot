import { Link } from 'react-router';

import { Eyebrow } from '../components/Eyebrow';
import { PitchGraphic } from '../components/PitchGraphic';
import { buttonClass } from '../components/ui-classes';

/** Any URL no route matches (the `*` route in App.tsx). */
export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-lg space-y-5 py-8 text-center">
      <title>Page not found · KhelSlot</title>
      <PitchGraphic className="mx-auto h-32 w-48 rounded-2xl" />
      <Eyebrow>404</Eyebrow>
      <h1 className="text-3xl font-bold text-ink">Off the pitch</h1>
      <p className="text-muted">
        This page doesn’t exist. The link may be old, or the address has a typo.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/" className={buttonClass('primary')}>
          Go home
        </Link>
        <Link to="/venues" className={buttonClass('outline')}>
          Browse venues
        </Link>
      </div>
    </section>
  );
}
