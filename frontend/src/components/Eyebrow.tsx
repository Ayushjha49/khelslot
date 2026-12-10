import type { ReactNode } from 'react';

/** The small uppercase label above a heading, in the accent's text colour. */
export function Eyebrow({ children }: { children: ReactNode }) {
  return (
    <p className="text-xs font-semibold tracking-[0.12em] text-accent-ink uppercase">{children}</p>
  );
}
