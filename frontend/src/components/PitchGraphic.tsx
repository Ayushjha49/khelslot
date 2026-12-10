type PitchGraphicProps = {
  className?: string;
  /** Describe it when it carries meaning; leave out for decoration (then screen readers skip it). */
  label?: string;
};

/**
 * A futsal pitch from above: pitch-green field, thin white lines (outer line, halfway line, centre
 * circle and spot, two penalty arcs). SVG, so it's sharp at any size and costs no download.
 * The whole pitch always shows (the SVG's default "meet" scaling); any extra room around it is
 * the same pitch green, so any box shape works.
 */
export function PitchGraphic({ className = '', label }: PitchGraphicProps) {
  return (
    <svg
      viewBox="0 0 400 260"
      className={`bg-pitch ${className}`}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <g fill="none" stroke="white" strokeOpacity="0.55" strokeWidth="2">
        <rect x="20" y="20" width="360" height="220" rx="2" />
        <line x1="200" y1="20" x2="200" y2="240" />
        <circle cx="200" cy="130" r="36" />
        {/* Futsal penalty areas are quarter-circle arcs joined by a short line, at each goal. */}
        <path d="M20 70 A60 60 0 0 1 80 115 L80 145 A60 60 0 0 1 20 190" />
        <path d="M380 70 A60 60 0 0 0 320 115 L320 145 A60 60 0 0 0 380 190" />
        <line x1="20" y1="110" x2="12" y2="110" />
        <line x1="20" y1="150" x2="12" y2="150" />
        <line x1="380" y1="110" x2="388" y2="110" />
        <line x1="380" y1="150" x2="388" y2="150" />
      </g>
      <circle cx="200" cy="130" r="3" fill="white" fillOpacity="0.7" />
    </svg>
  );
}
