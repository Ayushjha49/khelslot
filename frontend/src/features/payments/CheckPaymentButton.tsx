import { getApiErrorMessage } from '../../api/api-client';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { useVerifyPayment } from '../../hooks/useVerifyPayment';

/**
 * For a payment that was started but never checked: the player paid, then closed the tab before
 * Khalti sent them back. One click asks the server to check with Khalti.
 */
export function CheckPaymentButton({ pidx }: { pidx: string }) {
  const verify = useVerifyPayment();
  const result = verify.data?.payment.status;

  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={() => verify.mutate(pidx)} disabled={verify.isPending}>
        {verify.isPending ? 'Checking with Khalti…' : 'Already paid? Check payment'}
      </Button>
      {result === 'INITIATED' && (
        <p className="text-xs text-slate-600">Khalti hasn't confirmed a payment yet.</p>
      )}
      {verify.error && <ErrorMessage message={getApiErrorMessage(verify.error)} />}
    </div>
  );
}
