import { afterEach, describe, expect, it, vi } from 'vitest';

import { initiateKhaltiPayment, KhaltiError, lookupKhaltiPayment } from './khalti.js';

// .env.test: KHALTI_SECRET_KEY=test-only-khalti-secret-key, KHALTI_BASE_URL=https://khalti.test/api/v2
function stubFetch(status: number, body: unknown) {
  const fetchMock = vi
    .fn()
    .mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('initiateKhaltiPayment', () => {
  it('posts the documented fields with the Key header and reads the link', async () => {
    const fetchMock = stubFetch(200, {
      pidx: 'abc123',
      payment_url: 'https://test-pay.khalti.com/?pidx=abc123',
      expires_at: '2026-12-14T18:30:00+05:45',
      expires_in: 1800,
    });

    const result = await initiateKhaltiPayment({
      returnUrl: 'http://localhost:5173/payment/callback',
      websiteUrl: 'http://localhost:5173',
      amountPaisa: 150000,
      purchaseOrderId: 'order-1',
      purchaseOrderName: 'Court A',
    });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://khalti.test/api/v2/epayment/initiate/');
    expect(init.method).toBe('POST');
    expect(init.headers.Authorization).toBe('Key test-only-khalti-secret-key');
    expect(JSON.parse(init.body)).toEqual({
      return_url: 'http://localhost:5173/payment/callback',
      website_url: 'http://localhost:5173',
      amount: 150000,
      purchase_order_id: 'order-1',
      purchase_order_name: 'Court A',
    });
    expect(result).toMatchObject({
      pidx: 'abc123',
      paymentUrl: 'https://test-pay.khalti.com/?pidx=abc123',
      expiresAt: new Date('2026-12-14T12:45:00Z'),
    });
  });

  it('throws KhaltiError on a validation error', async () => {
    stubFetch(400, { amount: ['Amount should be greater than Rs. 10, that is 1000 paisa.'] });
    await expect(
      initiateKhaltiPayment({
        returnUrl: 'x',
        websiteUrl: 'x',
        amountPaisa: 100,
        purchaseOrderId: 'o',
        purchaseOrderName: 'n',
      }),
    ).rejects.toBeInstanceOf(KhaltiError);
  });
});

describe('lookupKhaltiPayment', () => {
  it('reads a completed payment', async () => {
    const fetchMock = stubFetch(200, {
      pidx: 'abc123',
      total_amount: 150000,
      status: 'Completed',
      transaction_id: 'GFq9PFS7b2iYvL8Lir9oXe',
      fee: 0,
      refunded: false,
    });

    const result = await lookupKhaltiPayment('abc123');

    expect(fetchMock.mock.calls[0]![0]).toBe('https://khalti.test/api/v2/epayment/lookup/');
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({ pidx: 'abc123' });
    expect(result).toMatchObject({
      status: 'Completed',
      totalAmountPaisa: 150000,
      transactionId: 'GFq9PFS7b2iYvL8Lir9oXe',
    });
  });

  it('accepts Expired / User canceled, which Khalti sends with HTTP 400', async () => {
    stubFetch(400, {
      pidx: 'abc123',
      total_amount: 150000,
      status: 'User canceled',
      transaction_id: null,
    });
    expect((await lookupKhaltiPayment('abc123')).status).toBe('User canceled');
  });

  it('throws on an unknown pidx and on network failure', async () => {
    stubFetch(404, { detail: 'Not found.', error_key: 'validation_error' });
    await expect(lookupKhaltiPayment('nope')).rejects.toBeInstanceOf(KhaltiError);

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(lookupKhaltiPayment('abc123')).rejects.toMatchObject({ httpStatus: null });
  });
});
