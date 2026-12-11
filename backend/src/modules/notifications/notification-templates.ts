import { env } from '../../config/env.js';
import type { EmailMessage } from '../../lib/mailer.js';
import { formatRupees } from '../../lib/money.js';
import {
  formatKathmanduDateTime,
  formatMinuteOfDay,
  getKathmanduMinuteOfDay,
} from '../../lib/time.js';

/**
 * Email content, as pure functions: booking data in, `{ to, subject, text, html }` out. No DB, no
 * sending, so they're unit-tested without either. Every email has a plain-text part too: some
 * people read mail as text only, and spam filters distrust HTML-only messages.
 */

export interface BookingEmailData {
  bookingId: string;
  venueId: string;
  venueName: string;
  venueAddress: string;
  courtName: string;
  startsAt: Date;
  endsAt: Date;
  pricePaisa: number;
  player: { name: string; email: string; phone: string };
  owner: { name: string; email: string };
}

/** Anything a user typed (venue, court and player names) goes through this before it meets HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "Sat 12 Dec 2026, 18:00–19:00" (both ends in Kathmandu time). */
function formatSlot(data: BookingEmailData): string {
  return `${formatKathmanduDateTime(data.startsAt)}–${formatMinuteOfDay(getKathmanduMinuteOfDay(data.endsAt))}`;
}

const playerBookingUrl = (data: BookingEmailData) =>
  `${env.FRONTEND_URL}/bookings/${data.bookingId}`;
const ownerCalendarUrl = (data: BookingEmailData) =>
  `${env.FRONTEND_URL}/owner/venues/${data.venueId}/calendar`;

interface EmailBody {
  greeting: string;
  lines: string[];
  details: [label: string, value: string][];
  link: { label: string; url: string };
}

/**
 * One layout for every email: greeting, a few sentences, a details table, one button.
 * Inline styles and literal colours on purpose: mail clients strip <style> blocks and know nothing
 * of the frontend's CSS variables, so the design tokens can't be used here.
 */
function render(to: string, subject: string, body: EmailBody): EmailMessage {
  const text = [
    body.greeting,
    '',
    ...body.lines,
    '',
    ...body.details.map(([label, value]) => `${label}: ${value}`),
    '',
    `${body.link.label}: ${body.link.url}`,
    '',
    'KhelSlot',
  ].join('\n');

  const detailRows = body.details
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;color:#64748b">${escapeHtml(label)}</td>` +
        `<td style="padding:4px 0;font-weight:600">${escapeHtml(value)}</td></tr>`,
    )
    .join('');
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f5f7f2;font-family:Arial,sans-serif;color:#0f172a">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:24px">
<p style="margin:0 0 16px;font-size:18px;font-weight:700">KhelSlot</p>
<p>${escapeHtml(body.greeting)}</p>
${body.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('\n')}
<table style="border-collapse:collapse;margin:16px 0">${detailRows}</table>
<p><a href="${escapeHtml(body.link.url)}" style="display:inline-block;background:#0f172a;color:#ffffff;padding:10px 20px;border-radius:999px;text-decoration:none">${escapeHtml(body.link.label)}</a></p>
</div></body></html>`;

  return { to, subject, text, html };
}

function bookingDetails(data: BookingEmailData): [string, string][] {
  return [
    ['Venue', data.venueName],
    ['Court', data.courtName],
    ['When', formatSlot(data)],
    ['Price', formatRupees(data.pricePaisa)],
  ];
}

export function bookingConfirmedPlayerEmail(data: BookingEmailData): EmailMessage {
  return render(data.player.email, `Booking confirmed: ${data.venueName}, ${formatSlot(data)}`, {
    greeting: `Hi ${data.player.name},`,
    lines: ['Your payment went through and your slot is booked. See you on the court!'],
    details: [...bookingDetails(data), ['Address', data.venueAddress]],
    link: { label: 'View booking', url: playerBookingUrl(data) },
  });
}

export function bookingConfirmedOwnerEmail(data: BookingEmailData): EmailMessage {
  return render(data.owner.email, `New paid booking: ${data.courtName}, ${formatSlot(data)}`, {
    greeting: `Hi ${data.owner.name},`,
    lines: [`${data.player.name} booked and paid online at ${data.venueName}.`],
    details: [...bookingDetails(data), ['Player', `${data.player.name}, ${data.player.phone}`]],
    link: { label: 'Open calendar', url: ownerCalendarUrl(data) },
  });
}

export function bookingCancelledPlayerEmail(data: BookingEmailData): EmailMessage {
  return render(data.player.email, `Booking cancelled: ${data.venueName}, ${formatSlot(data)}`, {
    greeting: `Hi ${data.player.name},`,
    lines: [
      'Your booking has been cancelled and the slot is free again.',
      'Your payment will be refunded to your Khalti account.',
    ],
    details: bookingDetails(data),
    link: { label: 'View booking', url: playerBookingUrl(data) },
  });
}

export function bookingCancelledOwnerEmail(data: BookingEmailData): EmailMessage {
  return render(data.owner.email, `Booking cancelled: ${data.courtName}, ${formatSlot(data)}`, {
    greeting: `Hi ${data.owner.name},`,
    lines: [
      `${data.player.name} cancelled a paid booking at ${data.venueName}. The slot is free again.`,
      'The payment needs a refund from the Khalti merchant dashboard.',
    ],
    details: [...bookingDetails(data), ['Player', `${data.player.name}, ${data.player.phone}`]],
    link: { label: 'Open calendar', url: ownerCalendarUrl(data) },
  });
}

export function bookingReminderEmail(data: BookingEmailData): EmailMessage {
  return render(data.player.email, `Reminder: ${data.venueName} at ${formatSlot(data)}`, {
    greeting: `Hi ${data.player.name},`,
    lines: ['Your game starts in about 2 hours.'],
    details: [...bookingDetails(data), ['Address', data.venueAddress]],
    link: { label: 'View booking', url: playerBookingUrl(data) },
  });
}

// ─── Venue approval (admin decisions) ────────────────────────────────────────

export interface VenueDecisionEmailData {
  venueId: string;
  venueName: string;
  venueSlug: string;
  owner: { name: string; email: string };
  /** Set for rejections only. */
  reason?: string | null;
}

export function venueApprovedEmail(data: VenueDecisionEmailData): EmailMessage {
  return render(data.owner.email, `Your venue is live: ${data.venueName}`, {
    greeting: `Hi ${data.owner.name},`,
    lines: [
      `${data.venueName} has been approved and is now listed on KhelSlot.`,
      'Players can see it and book any court that has opening hours and prices set.',
    ],
    details: [['Venue', data.venueName]],
    link: { label: 'See it as players do', url: `${env.FRONTEND_URL}/venues/${data.venueSlug}` },
  });
}

export function venueRejectedEmail(data: VenueDecisionEmailData): EmailMessage {
  return render(data.owner.email, `Your venue needs changes: ${data.venueName}`, {
    greeting: `Hi ${data.owner.name},`,
    lines: [
      `${data.venueName} was not approved for listing on KhelSlot yet.`,
      'Fix the points below, then press "Submit for review again" on the venue page.',
    ],
    details: [
      ['Venue', data.venueName],
      ['Reason', data.reason ?? ''],
    ],
    link: { label: 'Open venue', url: `${env.FRONTEND_URL}/owner/venues/${data.venueId}` },
  });
}
