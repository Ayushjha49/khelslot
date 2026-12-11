import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';

import { app } from '../../app.js';
import { prisma } from '../../lib/prisma.js';
import { BookingStatus, VenueStatus } from '../../generated/prisma/client.js';
import {
  createPublicTestVenue,
  createTestUser,
  createTestVenue,
  venueBody,
} from '../../test/helpers.js';

const MISSING_VENUE_ID = '00000000-0000-4000-8000-000000000000';

// Two owners and a player, fresh for every test (setup.ts empties the DB before each one).
let ownerA: Awaited<ReturnType<typeof createTestUser>>;
let ownerB: Awaited<ReturnType<typeof createTestUser>>;
let player: Awaited<ReturnType<typeof createTestUser>>;

beforeEach(async () => {
  ownerA = await createTestUser('OWNER');
  ownerB = await createTestUser('OWNER');
  player = await createTestUser('PLAYER');
});

describe('POST /api/venues', () => {
  it('creates a venue owned by the caller, pending approval, with a slug', async () => {
    const res = await request(app)
      .post('/api/venues')
      .set('Authorization', ownerA.authHeader)
      // An owner trying to approve their own venue: must be ignored.
      .send(venueBody({ status: 'APPROVED', ownerId: ownerB.user.id }));

    expect(res.status).toBe(201);
    expect(res.body.data.venue).toMatchObject({
      name: 'Kalanki Futsal',
      slug: 'kalanki-futsal',
      status: 'PENDING_APPROVAL',
      ownerId: ownerA.user.id,
    });
  });

  it('gives a second venue with the same name the next free slug', async () => {
    const create = () =>
      request(app).post('/api/venues').set('Authorization', ownerA.authHeader).send(venueBody());

    await create();
    const second = await create();

    expect(second.body.data.venue.slug).toBe('kalanki-futsal-2');
  });

  it('rejects an area that is not in the list', async () => {
    const res = await request(app)
      .post('/api/venues')
      .set('Authorization', ownerA.authHeader)
      .send(venueBody({ area: 'Atlantis' }));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('is owner-only: 401 without a token, 403 for a player', async () => {
    const anonymous = await request(app).post('/api/venues').send(venueBody());
    const asPlayer = await request(app)
      .post('/api/venues')
      .set('Authorization', player.authHeader)
      .send(venueBody());

    expect(anonymous.status).toBe(401);
    expect(asPlayer.status).toBe(403);
  });
});

describe('GET /api/me/venues', () => {
  it("lists only the caller's own venues", async () => {
    const mine = await createTestVenue(ownerA.user.id);
    await createTestVenue(ownerB.user.id);

    const res = await request(app).get('/api/me/venues').set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.venues).toHaveLength(1);
    expect(res.body.data.venues[0]).toMatchObject({ id: mine.id, _count: { courts: 1 } });
  });
});

describe('GET /api/me/venues/:venueId', () => {
  it('returns my venue with its courts', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    const res = await request(app)
      .get(`/api/me/venues/${venue.id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(200);
    expect(res.body.data.venue.courts).toHaveLength(1);
  });

  it("returns 403 for another owner's venue, 404 for a missing one, 400 for a bad id", async () => {
    const venueOfB = await createTestVenue(ownerB.user.id);
    const get = (id: string) =>
      request(app).get(`/api/me/venues/${id}`).set('Authorization', ownerA.authHeader);

    expect((await get(venueOfB.id)).status).toBe(403);
    expect((await get(MISSING_VENUE_ID)).status).toBe(404);
    expect((await get('not-a-uuid')).status).toBe(400);
  });
});

describe('PATCH /api/venues/:venueId', () => {
  it('updates my venue but keeps its slug', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    const res = await request(app)
      .patch(`/api/venues/${venue.id}`)
      .set('Authorization', ownerA.authHeader)
      .send({ name: 'Renamed Futsal', amenities: ['Parking', 'Parking'] });

    expect(res.status).toBe(200);
    expect(res.body.data.venue).toMatchObject({
      name: 'Renamed Futsal',
      slug: venue.slug,
      amenities: ['Parking'],
    });
  });

  it("refuses to let owner A edit owner B's venue (403) and leaves it unchanged", async () => {
    const venueOfB = await createTestVenue(ownerB.user.id);

    const res = await request(app)
      .patch(`/api/venues/${venueOfB.id}`)
      .set('Authorization', ownerA.authHeader)
      .send({ name: 'Hijacked Futsal' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    const unchanged = await prisma.venue.findUniqueOrThrow({ where: { id: venueOfB.id } });
    expect(unchanged.name).toBe(venueOfB.name);
  });

  it('rejects an empty update', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    const res = await request(app)
      .patch(`/api/venues/${venue.id}`)
      .set('Authorization', ownerA.authHeader)
      .send({});

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/venues/:venueId', () => {
  it('deletes my venue (and its courts) when it has no bookings', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    const res = await request(app)
      .delete(`/api/venues/${venue.id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(200);
    expect(await prisma.venue.count({ where: { id: venue.id } })).toBe(0);
    expect(await prisma.court.count({ where: { venueId: venue.id } })).toBe(0);
  });

  it('refuses to delete a venue with bookings (409)', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    await prisma.booking.create({
      data: {
        courtId: venue.courts[0]!.id,
        startsAt: new Date('2026-12-01T12:00:00Z'),
        endsAt: new Date('2026-12-01T13:00:00Z'),
        pricePaisa: 150000,
        status: 'COMPLETED',
        source: 'WALK_IN',
        customerName: 'Walk-in customer',
      },
    });

    const res = await request(app)
      .delete(`/api/venues/${venue.id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VENUE_HAS_BOOKINGS');
  });

  it("refuses to let owner A delete owner B's venue (403)", async () => {
    const venueOfB = await createTestVenue(ownerB.user.id);

    const res = await request(app)
      .delete(`/api/venues/${venueOfB.id}`)
      .set('Authorization', ownerA.authHeader);

    expect(res.status).toBe(403);
    expect(await prisma.venue.count({ where: { id: venueOfB.id } })).toBe(1);
  });
});

describe('POST /api/venues/:venueId/deactivate and /reactivate', () => {
  it('switches my venue off and on again, keeping its bookings', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    const booking = await prisma.booking.create({
      data: {
        courtId: venue.courts[0]!.id,
        startsAt: new Date('2026-12-20T12:00:00Z'),
        endsAt: new Date('2026-12-20T13:00:00Z'),
        pricePaisa: 150000,
        status: 'CONFIRMED',
      },
    });

    const off = await request(app)
      .post(`/api/venues/${venue.id}/deactivate`)
      .set('Authorization', ownerA.authHeader);
    expect(off.status).toBe(200);
    expect(off.body.data.venue.isActive).toBe(false);

    // Existing bookings stay valid: nothing about them changes.
    const unchangedBooking = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(unchangedBooking.status).toBe('CONFIRMED');

    const on = await request(app)
      .post(`/api/venues/${venue.id}/reactivate`)
      .set('Authorization', ownerA.authHeader);
    expect(on.status).toBe(200);
    expect(on.body.data.venue.isActive).toBe(true);
  });

  it('is idempotent: deactivating twice is fine', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    const deactivate = () =>
      request(app)
        .post(`/api/venues/${venue.id}/deactivate`)
        .set('Authorization', ownerA.authHeader);

    await deactivate();
    const second = await deactivate();

    expect(second.status).toBe(200);
    expect(second.body.data.venue.isActive).toBe(false);
  });

  it("refuses to let owner A deactivate owner B's venue (403), and players (403)", async () => {
    const venueOfB = await createTestVenue(ownerB.user.id);
    const deactivateAs = (authHeader: string) =>
      request(app).post(`/api/venues/${venueOfB.id}/deactivate`).set('Authorization', authHeader);

    expect((await deactivateAs(ownerA.authHeader)).status).toBe(403);
    expect((await deactivateAs(player.authHeader)).status).toBe(403);
    const unchanged = await prisma.venue.findUniqueOrThrow({ where: { id: venueOfB.id } });
    expect(unchanged.isActive).toBe(true);
  });

  it('shows an inactive venue in my own list, flagged', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    await request(app)
      .post(`/api/venues/${venue.id}/deactivate`)
      .set('Authorization', ownerA.authHeader);

    const res = await request(app).get('/api/me/venues').set('Authorization', ownerA.authHeader);

    expect(res.body.data.venues).toEqual([
      expect.objectContaining({ id: venue.id, isActive: false }),
    ]);
  });
});

describe('venue images', () => {
  const ourImage = (name: string) =>
    `https://res.cloudinary.com/khelslot-test/image/upload/v1/khelslot/venues/${name}.jpg`;
  const patchImages = (venueId: string, images: string[]) =>
    request(app)
      .patch(`/api/venues/${venueId}`)
      .set('Authorization', ownerA.authHeader)
      .send({ images });

  it('accepts images from our Cloudinary account, in order, without duplicates', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    const res = await patchImages(venue.id, [ourImage('a'), ourImage('b'), ourImage('a')]);

    expect(res.status).toBe(200);
    expect(res.body.data.venue.images).toEqual([ourImage('a'), ourImage('b')]);
  });

  it('also accepts the demo photos served by our own frontend, and nothing beside them', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    const demoPhoto = 'http://localhost:5173/demo-venues/baneshwor-1.jpg';
    const ok = await patchImages(venue.id, [demoPhoto]);
    expect(ok.status).toBe(200);
    expect(ok.body.data.venue.images).toEqual([demoPhoto]);

    for (const url of [
      'http://localhost:5173/demo-venues/../evil.jpg',
      'http://localhost:5173/uploads/x.jpg',
      'https://evil.example/demo-venues/x.jpg',
    ]) {
      expect((await patchImages(venue.id, [url])).status).toBe(400);
    }
  });

  it('rejects images hosted anywhere else, including another Cloudinary account', async () => {
    const venue = await createTestVenue(ownerA.user.id);

    for (const foreignUrl of [
      'https://example.com/futsal.jpg',
      'https://res.cloudinary.com/someone-else/image/upload/v1/futsal.jpg',
      'http://res.cloudinary.com/khelslot-test/image/upload/v1/futsal.jpg', // not https
    ]) {
      const res = await patchImages(venue.id, [foreignUrl]);
      expect(res.status, foreignUrl).toBe(400);
    }
  });

  it('allows at most 8 photos', async () => {
    const venue = await createTestVenue(ownerA.user.id);
    const nine = Array.from({ length: 9 }, (_, index) => ourImage(`photo-${index}`));

    const res = await patchImages(venue.id, nine);

    expect(res.status).toBe(400);
    expect(res.body.error.message).toContain('at most 8 photos');
  });
});

// ─── Public browsing ─────────────────────────────────────────────────────────

/** GET /api/venues as an anonymous visitor; returns the names in the order the API sent them. */
async function listVenueNames(query: Record<string, string | number> = {}) {
  const res = await request(app).get('/api/venues').query(query);
  expect(res.status).toBe(200);
  return (res.body.data.venues as { name: string }[]).map((venue) => venue.name);
}

describe('GET /api/venues (public)', () => {
  it('lists only approved AND active venues, without logging in', async () => {
    await createPublicTestVenue(ownerA.user.id, { name: 'Public' });
    await createPublicTestVenue(ownerA.user.id, {
      name: 'Pending',
      status: VenueStatus.PENDING_APPROVAL,
    });
    await createPublicTestVenue(ownerA.user.id, { name: 'Rejected', status: VenueStatus.REJECTED });
    await createPublicTestVenue(ownerA.user.id, { name: 'Switched off', isActive: false });

    expect(await listVenueNames()).toEqual(['Public']);
  });

  it('returns card data: starting price over active courts, court count, rating', async () => {
    const venue = await createPublicTestVenue(ownerA.user.id, {
      courtPricesPaisa: [150000, 120000],
    });
    // The cheaper court is switched off, so it must not set the starting price.
    await prisma.court.update({ where: { id: venue.courts[1]!.id }, data: { isActive: false } });

    const res = await request(app).get('/api/venues');

    expect(res.body.data.venues[0]).toMatchObject({
      slug: venue.slug,
      startingPricePaisa: 150000,
      courtCount: 1,
      averageRating: null,
      reviewCount: 0,
    });
    expect(res.body.data.venues[0]).not.toHaveProperty('ownerId');
  });

  it('filters by area and searches name, area and address case-insensitively', async () => {
    await createPublicTestVenue(ownerA.user.id, { name: 'Kalanki Arena', area: 'Kalanki' });
    await createPublicTestVenue(ownerA.user.id, {
      name: 'Patan Futsal',
      area: 'Lalitpur',
      address: 'Jhamsikhel, Lalitpur',
    });

    expect(await listVenueNames({ area: 'Lalitpur' })).toEqual(['Patan Futsal']);
    expect(await listVenueNames({ search: 'ARENA' })).toEqual(['Kalanki Arena']);
    expect(await listVenueNames({ search: 'jhamsi' })).toEqual(['Patan Futsal']);
  });

  it('treats % and _ in the search as plain text, not wildcards', async () => {
    await createPublicTestVenue(ownerA.user.id, { name: 'Futsal 100%' });
    await createPublicTestVenue(ownerA.user.id, { name: 'Futsal 1000' });

    expect(await listVenueNames({ search: '100%' })).toEqual(['Futsal 100%']);
    expect(await listVenueNames({ search: 'Futsal_' })).toEqual([]);
  });

  it('filters by starting price (paisa) and skips venues without any price', async () => {
    await createPublicTestVenue(ownerA.user.id, { name: 'Cheap', courtPricesPaisa: [100000] });
    await createPublicTestVenue(ownerA.user.id, { name: 'Mid', courtPricesPaisa: [140000] });
    await createPublicTestVenue(ownerA.user.id, { name: 'Pricey', courtPricesPaisa: [180000] });
    await createPublicTestVenue(ownerA.user.id, { name: 'No courts', courtPricesPaisa: [] });

    const names = await listVenueNames({ minPrice: 120000, maxPrice: 150000 });

    expect(names).toEqual(['Mid']);
    expect(await listVenueNames()).toHaveLength(4);
  });

  it('sorts by price both ways, venues without a price last', async () => {
    await createPublicTestVenue(ownerA.user.id, { name: 'Mid', courtPricesPaisa: [140000] });
    await createPublicTestVenue(ownerA.user.id, { name: 'No courts', courtPricesPaisa: [] });
    await createPublicTestVenue(ownerA.user.id, { name: 'Cheap', courtPricesPaisa: [100000] });

    expect(await listVenueNames({ sort: 'price-asc' })).toEqual(['Cheap', 'Mid', 'No courts']);
    expect(await listVenueNames({ sort: 'price-desc' })).toEqual(['Mid', 'Cheap', 'No courts']);
  });

  it('sorts newest first by default and paginates', async () => {
    for (const [index, name] of ['Oldest', 'Middle', 'Newest'].entries()) {
      await createPublicTestVenue(ownerA.user.id, {
        name,
        createdAt: new Date(Date.UTC(2026, 0, index + 1)),
      });
    }

    const page2 = await request(app).get('/api/venues').query({ limit: 2, page: 2 });

    expect(await listVenueNames({ limit: 2 })).toEqual(['Newest', 'Middle']);
    expect(page2.body.data.venues.map((v: { name: string }) => v.name)).toEqual(['Oldest']);
    expect(page2.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('ignores emptied filters and rejects invalid ones', async () => {
    await createPublicTestVenue(ownerA.user.id);
    const get = (query: Record<string, string | number>) =>
      request(app).get('/api/venues').query(query);

    expect((await get({ search: '', area: '', minPrice: '' })).status).toBe(200);
    expect((await get({ minPrice: 150000, maxPrice: 100000 })).status).toBe(400);
    expect((await get({ limit: 500 })).status).toBe(400);
    expect((await get({ sort: 'DROP TABLE venues' })).status).toBe(400);
  });
});

describe('GET /api/venues/:slug (public)', () => {
  it('returns the venue with active courts, starting prices and average rating', async () => {
    const venue = await createPublicTestVenue(ownerA.user.id, {
      courtPricesPaisa: [150000, 130000, 100000],
    });
    await prisma.court.update({ where: { id: venue.courts[2]!.id }, data: { isActive: false } });
    // Reviews need a booking each (one review per booking); ratings 4 and 5 average to 4.5.
    for (const rating of [4, 5]) {
      const startsAt = new Date(Date.UTC(2026, 0, rating, 10));
      const booking = await prisma.booking.create({
        data: {
          courtId: venue.courts[0]!.id,
          userId: player.user.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 60 * 60_000),
          pricePaisa: 150000,
          status: BookingStatus.COMPLETED,
        },
      });
      await prisma.review.create({
        data: { venueId: venue.id, userId: player.user.id, bookingId: booking.id, rating },
      });
    }

    const res = await request(app).get(`/api/venues/${venue.slug}`);

    expect(res.status).toBe(200);
    expect(res.body.data.venue).toMatchObject({
      slug: venue.slug,
      startingPricePaisa: 130000,
      courtCount: 2,
      averageRating: 4.5,
      reviewCount: 2,
      courts: [
        { name: 'Court 1', startingPricePaisa: 150000 },
        { name: 'Court 2', startingPricePaisa: 130000 },
      ],
    });
    expect(res.body.data.venue).not.toHaveProperty('ownerId');
    expect(res.body.data.venue).not.toHaveProperty('status');
  });

  it('answers 404 for pending, rejected, inactive and missing venues', async () => {
    const pending = await createPublicTestVenue(ownerA.user.id, {
      status: VenueStatus.PENDING_APPROVAL,
    });
    const rejected = await createPublicTestVenue(ownerA.user.id, { status: VenueStatus.REJECTED });
    const inactive = await createPublicTestVenue(ownerA.user.id, { isActive: false });

    for (const slug of [pending.slug, rejected.slug, inactive.slug, 'no-such-venue']) {
      const res = await request(app).get(`/api/venues/${slug}`);
      expect(res.status).toBe(404);
    }
  });

  it('rejects a slug with characters a slug never has', async () => {
    const res = await request(app).get('/api/venues/Not_A_Slug');

    expect(res.status).toBe(400);
  });
});
