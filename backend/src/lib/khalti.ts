import { env } from '../config/env.js';

/**
 * The only file that talks to Khalti's ePayment API (docs.khalti.com → Web Checkout, KPG-2).
 * Plain `fetch` (built into Node 22): two JSON POSTs don't justify an SDK.
 *
 *   initiate: POST {base}/epayment/initiate/  → { pidx, payment_url, expires_at, expires_in }
 *   lookup:   POST {base}/epayment/lookup/    → { pidx, total_amount, status, transaction_id, fee, refunded }
 *
 * Both need the header `Authorization: Key <secret key>`. The secret never leaves the server.
 */

/** Khalti answered with something we can't use, or didn't answer at all. */
export class KhaltiError extends Error {
  constructor(
    message: string,
    /** Khalti's HTTP status, or null if the request never got an answer (network, timeout). */
    public readonly httpStatus: number | null,
    public readonly responseBody: unknown = null,
  ) {
    super(message);
    this.name = 'KhaltiError';
  }
}

export type KhaltiInitiateInput = {
  returnUrl: string;
  websiteUrl: string;
  /** In paisa, as Khalti expects. Khalti's minimum is Rs. 10 (1000 paisa). */
  amountPaisa: number;
  purchaseOrderId: string;
  purchaseOrderName: string;
  customerInfo?: { name: string; email: string; phone: string };
};

export type KhaltiInitiateResult = {
  pidx: string;
  paymentUrl: string;
  expiresAt: Date;
  raw: unknown;
};

/**
 * Lookup statuses documented by Khalti: Completed, Pending, Initiated, Refunded, Expired,
 * User canceled, Partially Refunded. Kept as a plain string: an unknown new value must not crash
 * us, it's treated as "not final yet" (see khalti-status.ts).
 */
export type KhaltiLookupResult = {
  pidx: string;
  status: string;
  /** Paisa (the docs show it equal to the initiated `amount`). */
  totalAmountPaisa: number;
  transactionId: string | null;
  raw: unknown;
};

/** No answer within this time counts as a failed call; the player can simply try again. */
const REQUEST_TIMEOUT_MS = 10_000;

export function isKhaltiConfigured(): boolean {
  return env.KHALTI_SECRET_KEY !== undefined;
}

async function postToKhalti(
  path: string,
  body: unknown,
): Promise<{ status: number; data: unknown }> {
  if (!env.KHALTI_SECRET_KEY) {
    throw new KhaltiError('Khalti is not configured', null);
  }
  let response: Response;
  try {
    response = await fetch(`${env.KHALTI_BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Key ${env.KHALTI_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new KhaltiError(`Khalti request failed: ${(error as Error).message}`, null);
  }
  // Khalti's errors are JSON too; anything else (an HTML error page) is kept as null.
  const data: unknown = await response.json().catch(() => null);
  return { status: response.status, data };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export async function initiateKhaltiPayment(
  input: KhaltiInitiateInput,
): Promise<KhaltiInitiateResult> {
  const { status, data } = await postToKhalti('/epayment/initiate/', {
    return_url: input.returnUrl,
    website_url: input.websiteUrl,
    amount: input.amountPaisa,
    purchase_order_id: input.purchaseOrderId,
    purchase_order_name: input.purchaseOrderName,
    ...(input.customerInfo && { customer_info: input.customerInfo }),
  });

  if (
    status !== 200 ||
    !isRecord(data) ||
    typeof data.pidx !== 'string' ||
    typeof data.payment_url !== 'string' ||
    typeof data.expires_at !== 'string'
  ) {
    throw new KhaltiError(`Khalti initiate failed (HTTP ${status})`, status, data);
  }
  return {
    pidx: data.pidx,
    paymentUrl: data.payment_url,
    expiresAt: new Date(data.expires_at),
    raw: data,
  };
}

export async function lookupKhaltiPayment(pidx: string): Promise<KhaltiLookupResult> {
  const { status, data } = await postToKhalti('/epayment/lookup/', { pidx });

  // Khalti answers "Expired" and "User canceled" with HTTP 400 but the normal lookup body, so the
  // body decides, not the HTTP status. A 400 without a `status` (e.g. unknown pidx: "Not found.")
  // is a real error.
  if (!isRecord(data) || typeof data.status !== 'string' || (status !== 200 && status !== 400)) {
    throw new KhaltiError(`Khalti lookup failed (HTTP ${status})`, status, data);
  }
  return {
    pidx: typeof data.pidx === 'string' ? data.pidx : pidx,
    status: data.status,
    // Number(): tolerate "1000" as well as 1000; anything else becomes NaN and fails the amount check.
    totalAmountPaisa: Number(data.total_amount),
    transactionId: typeof data.transaction_id === 'string' ? data.transaction_id : null,
    raw: data,
  };
}
