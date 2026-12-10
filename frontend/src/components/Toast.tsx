import { useEffect } from 'react';

export type ToastTone = 'success' | 'warning';

export type ToastMessage = { id: string; tone: ToastTone; title: string; body: string };

const TOAST_DURATION_MS = 8000;

const toneClasses: Record<ToastTone, string> = {
  success: 'border-accent-ink/30 bg-accent-soft text-accent-ink',
  warning: 'border-warning-ink/30 bg-warning-soft text-warning-ink',
};

/** One notification card; closes itself after a few seconds or on "Dismiss". */
export function Toast({
  toast,
  onDismiss,
}: {
  toast: ToastMessage;
  /** Must be stable (useCallback): a new function would restart the timer on every render. */
  onDismiss: (id: string) => void;
}) {
  useEffect(() => {
    const timer = setTimeout(() => onDismiss(toast.id), TOAST_DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast.id, onDismiss]);

  return (
    <div
      className={`pointer-events-auto rounded-2xl border p-4 shadow-lg ${toneClasses[toast.tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-display font-semibold">{toast.title}</p>
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          className="text-sm underline-offset-2 hover:underline"
          aria-label={`Dismiss: ${toast.title}`}
        >
          Dismiss
        </button>
      </div>
      <p className="mt-1 text-sm text-ink">{toast.body}</p>
    </div>
  );
}
