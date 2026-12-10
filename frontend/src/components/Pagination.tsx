import { buttonClass } from './ui-classes';

type PaginationProps = {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};

/** "‹ Previous  Page 2 of 5  Next ›". Renders nothing when everything fits on one page. */
export function Pagination({ page, totalPages, onPageChange }: PaginationProps) {
  if (totalPages <= 1) return null;

  const pageButtonClass = buttonClass('outline', 'px-4 py-2');

  return (
    <nav aria-label="Pagination" className="flex items-center justify-center gap-4">
      <button
        type="button"
        className={pageButtonClass}
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      >
        ‹ Previous
      </button>
      <span className="text-sm text-muted" aria-current="page">
        Page {page} of {totalPages}
      </span>
      <button
        type="button"
        className={pageButtonClass}
        disabled={page >= totalPages}
        onClick={() => onPageChange(page + 1)}
      >
        Next ›
      </button>
    </nav>
  );
}
