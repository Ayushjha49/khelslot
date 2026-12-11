import { describe, expect, it } from 'vitest';

import {
  bookingCancelledOwnerEmail,
  bookingConfirmedOwnerEmail,
  bookingConfirmedPlayerEmail,
  bookingReminderEmail,
  escapeHtml,
  type BookingEmailData,
} from './notification-templates.js';

// 2026-12-12 18:00–19:00 Kathmandu = 12:15–13:15 UTC.
const data: BookingEmailData = {
  bookingId: 'booking-1',
  venueId: 'venue-1',
  venueName: 'Baneshwor <Futsal> & Co',
  venueAddress: 'New Baneshwor, Kathmandu',
  courtName: 'Court A',
  startsAt: new Date('2026-12-12T12:15:00Z'),
  endsAt: new Date('2026-12-12T13:15:00Z'),
  pricePaisa: 150000,
  player: { name: 'Sita', email: 'sita@test.com', phone: '9800000001' },
  owner: { name: 'Ram', email: 'ram@test.com' },
};

describe('booking email templates', () => {
  it('writes the slot in Kathmandu time and the price in rupees', () => {
    const email = bookingConfirmedPlayerEmail(data);

    expect(email.to).toBe('sita@test.com');
    expect(email.subject).toContain('Sat 12 Dec 2026, 18:00–19:00');
    expect(email.text).toContain('Price: Rs. 1,500');
    expect(email.text).toContain('http://localhost:5173/bookings/booking-1');
  });

  it('escapes user-typed names in HTML but keeps them readable in text', () => {
    const email = bookingConfirmedPlayerEmail(data);

    expect(email.html).toContain('Baneshwor &lt;Futsal&gt; &amp; Co');
    expect(email.html).not.toContain('<Futsal>');
    expect(email.text).toContain('Baneshwor <Futsal> & Co');
  });

  it('sends owner emails to the owner, with the player contact and a calendar link', () => {
    for (const email of [bookingConfirmedOwnerEmail(data), bookingCancelledOwnerEmail(data)]) {
      expect(email.to).toBe('ram@test.com');
      expect(email.text).toContain('Player: Sita, 9800000001');
      expect(email.text).toContain('http://localhost:5173/owner/venues/venue-1/calendar');
    }
  });

  it('reminds the player with the address', () => {
    const email = bookingReminderEmail(data);
    expect(email.to).toBe('sita@test.com');
    expect(email.text).toContain('Address: New Baneshwor, Kathmandu');
  });

  it('escapes every HTML-special character', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });
});
