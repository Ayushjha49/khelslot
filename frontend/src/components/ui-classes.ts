// Shared class strings for the design system (tokens live in src/index.css). Kept here so a
// <Link> that looks like a button and a real <Button> can never drift apart.

const BUTTON_BASE =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50';

export const BUTTON_VARIANT_CLASSES = {
  /** Lime fill, dark text: the main action on a screen. */
  primary: 'bg-accent text-on-accent hover:brightness-95',
  /** Ink fill, opposite text (dark on light in the dark theme). */
  secondary: 'bg-ink text-on-ink hover:bg-ink/85',
  /** Text only, for low-key actions. */
  ghost: 'text-accent-ink hover:bg-accent-soft',
  /** Destructive actions (cancel booking, delete court). */
  danger: 'border border-danger/40 bg-surface text-danger hover:bg-danger-soft',
  /** Bordered white pill, for neutral choices (unselected court, "Pick another"). */
  outline: 'border border-border bg-surface text-ink hover:border-ink/40',
} as const;

export type ButtonVariant = keyof typeof BUTTON_VARIANT_CLASSES;

export function buttonClass(variant: ButtonVariant = 'primary', extra = ''): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANT_CLASSES[variant]} ${extra}`;
}

/** Inputs, selects and textareas. */
export const FIELD_CLASS =
  'w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-ink placeholder:text-muted focus:border-accent-ink focus:ring-2 focus:ring-accent-ink/20 focus:outline-none aria-invalid:border-danger';

export const FIELD_LABEL_CLASS = 'mb-1.5 block text-sm font-medium text-ink';

export const FIELD_ERROR_CLASS = 'mt-1 text-sm text-danger';

/** The standard card: 16px radius, 1px border, white. */
export const CARD_CLASS = 'rounded-2xl border border-border bg-surface';

/** An inline text link. */
export const TEXT_LINK_CLASS = 'font-medium text-accent-ink underline-offset-2 hover:underline';

/** Small rounded badge base; add a colour pair (e.g. `bg-accent-soft text-accent-ink`). */
export const BADGE_CLASS = 'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold';
