import type { ReactNode } from 'react';

import { getApiErrorMessage } from '../../api/api-client';
import type { Pagination as PaginationData } from '../../api/api-types';
import { ErrorMessage } from '../../components/ErrorMessage';
import { Pagination } from '../../components/Pagination';

type AdminListStateProps = {
  isPending: boolean;
  error: unknown;
  pagination: PaginationData | undefined;
  emptyText: string;
  onPageChange: (page: number) => void;
  children: ReactNode;
};

/** Loading, error, empty and paginated states, the same on every admin list. */
export function AdminListState({
  isPending,
  error,
  pagination,
  emptyText,
  onPageChange,
  children,
}: AdminListStateProps) {
  if (isPending) return <p className="text-muted">Loading…</p>;
  if (error) return <ErrorMessage message={getApiErrorMessage(error)} />;
  if (!pagination || pagination.total === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border bg-surface p-8 text-center text-muted">
        {emptyText}
      </p>
    );
  }
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{pagination.total} found</p>
      <ul className="space-y-3">{children}</ul>
      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        onPageChange={onPageChange}
      />
    </div>
  );
}
