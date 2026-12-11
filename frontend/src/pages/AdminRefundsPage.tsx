import { AdminListState } from '../features/admin/AdminListState';
import { AdminPaymentRow } from '../features/admin/AdminPaymentRow';
import { FilterPills } from '../features/admin/FilterPills';
import { pickOption } from '../features/admin/pick-option';
import { useAdminPayments } from '../hooks/useAdminPayments';
import { useAdminSearchParams } from '../hooks/useAdminSearchParams';

const STATUS_OPTIONS = [
  { value: 'REFUND_REQUIRED', label: 'To refund' },
  { value: 'REFUNDED', label: 'Refunded' },
] as const;

/** /admin/refunds: payments owed back to players (cancelled paid bookings, late payments). */
export function AdminRefundsPage() {
  const { searchParams, page, setFilter, setPage } = useAdminSearchParams();
  const status = pickOption(STATUS_OPTIONS, searchParams.get('status'));
  const { data, isPending, error } = useAdminPayments({ status, page });

  return (
    <div className="space-y-4">
      <title>Refunds · Admin · KhelSlot</title>
      <FilterPills
        label="Refund status"
        options={STATUS_OPTIONS}
        value={status}
        onChange={(value) => setFilter('status', value)}
      />
      {status === 'REFUND_REQUIRED' && (
        <p className="text-sm text-muted">
          Oldest first. Refund each one in the Khalti merchant dashboard (search by the transaction
          id), then mark it refunded here so the player sees it on their booking.
        </p>
      )}
      <AdminListState
        isPending={isPending}
        error={error}
        pagination={data?.pagination}
        emptyText={status === 'REFUND_REQUIRED' ? 'No refunds owed.' : 'No refunds yet.'}
        onPageChange={setPage}
      >
        {data?.payments.map((payment) => (
          <AdminPaymentRow key={payment.id} payment={payment} />
        ))}
      </AdminListState>
    </div>
  );
}
