// Shapes of what the backend sends. Every response is either ApiSuccess or ApiErrorBody
// (see docs/CONVENTIONS.md, "API responses").

export type ApiSuccess<T> = { success: true; data: T };

export type ApiErrorBody = { success: false; error: { code: string; message: string } };

export type Role = 'PLAYER' | 'OWNER' | 'ADMIN';

export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  createdAt: string; // ISO timestamp (JSON has no Date type)
};

/** What login, register and refresh return. The refresh token is never here: it's an httpOnly cookie. */
export type AuthPayload = { user: User; accessToken: string };

// ─── Venues & courts (owner area) ────────────────────────────────────────────

export type VenueStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export type Venue = {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description: string;
  area: string;
  city: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  images: string[];
  amenities: string[];
  status: VenueStatus;
  /** Why an admin rejected it, shown to the owner. Kept while it waits for review again. */
  rejectionReason: string | null;
  isActive: boolean; // the owner's on/off switch, separate from admin approval
  createdAt: string;
  updatedAt: string;
};

/** A row of GET /api/me/venues. */
export type MyVenueSummary = Venue & { _count: { courts: number } };

export type CourtType = 'FIVE_A_SIDE' | 'SEVEN_A_SIDE';

// Times of day are minutes since midnight (17:00 = 1020); days are 0 = Sunday … 6 = Saturday.
export type OperatingHours = {
  id: string;
  courtId: string;
  dayOfWeek: number;
  openMinute: number;
  closeMinute: number;
};

export type PricingRule = {
  id: string;
  courtId: string;
  dayOfWeek: number | null; // null = every open day
  startMinute: number;
  endMinute: number;
  pricePaisa: number;
};

export type Court = {
  id: string;
  venueId: string;
  name: string;
  type: CourtType;
  surface: string;
  isActive: boolean;
  slotDurationMinutes: number;
  createdAt: string;
  operatingHours: OperatingHours[];
  pricingRules: PricingRule[];
};

/** GET /api/me/venues/:venueId: one of my venues with everything I can edit. */
export type VenueWithCourts = Venue & { courts: Court[] };

// ─── Public browsing (no login) ──────────────────────────────────────────────

/** Numbers computed from courts and reviews. Prices are paisa; null = nothing priced yet / no reviews. */
type VenueStats = {
  startingPricePaisa: number | null;
  courtCount: number; // active courts only
  averageRating: number | null; // 1 decimal
  reviewCount: number;
};

/** A row of GET /api/venues: what a venue card shows. */
export type PublicVenueSummary = VenueStats & {
  id: string;
  name: string;
  slug: string;
  area: string;
  city: string;
  images: string[];
  amenities: string[];
};

export type Pagination = { page: number; limit: number; total: number; totalPages: number };

export type PublicVenueList = { venues: PublicVenueSummary[]; pagination: Pagination };

export type PublicCourt = {
  id: string;
  name: string;
  type: CourtType;
  surface: string;
  slotDurationMinutes: number;
  startingPricePaisa: number | null;
};

/** GET /api/venues/:slug. No ownerId/status/isActive: the API never sends those publicly. */
export type PublicVenueDetail = VenueStats & {
  id: string;
  name: string;
  slug: string;
  description: string;
  area: string;
  city: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  images: string[];
  amenities: string[];
  courts: PublicCourt[];
};

// ─── Slots ───────────────────────────────────────────────────────────────────

// Copy of the backend's SLOT_STATUSES (slot-generation.ts): keep the two in sync.
export type SlotStatus = 'AVAILABLE' | 'BOOKED' | 'HELD' | 'BLOCKED' | 'PAST';

/** One bookable window. Instants are UTC ISO strings; show them in Kathmandu time. */
export type Slot = {
  startsAt: string;
  endsAt: string;
  pricePaisa: number;
  status: SlotStatus;
};

/** GET /api/courts/:courtId/slots?date=YYYY-MM-DD. An empty `slots` = closed that day. */
export type CourtSlots = {
  court: { id: string; name: string; slotDurationMinutes: number };
  date: string;
  slots: Slot[];
};

// ─── Bookings ────────────────────────────────────────────────────────────────

export type BookingStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'NO_SHOW' // confirmed, but nobody came (marked by the owner)
  | 'CANCELLED'
  | 'EXPIRED';

export type BookingSource = 'ONLINE' | 'WALK_IN';

/**
 * A booking as the API returns it. `status` is the status right now (a lapsed hold already reads
 * EXPIRED) and `canCancel` applies the backend's cancellation rule, so the UI never re-implements it.
 */
export type Booking = {
  id: string;
  courtId: string;
  startsAt: string;
  endsAt: string;
  pricePaisa: number;
  status: BookingStatus;
  source: BookingSource;
  holdExpiresAt: string | null; // set while PENDING: pay before this or the slot is released
  createdAt: string;
  updatedAt: string;
  canCancel: boolean;
  /** True once the game is COMPLETED and not reviewed yet (the backend's rule). */
  canReview: boolean;
  /** The player's own rating of this game, once given. `removedAt`: hidden by a moderator. */
  review: { id: string; rating: number; removedAt: string | null } | null;
  court: { id: string; name: string };
  venue: { id: string; name: string; slug: string; area: string; address: string };
  /** The most recent payment attempt, if any. */
  latestPayment: PaymentSummary | null;
};

// ─── Reviews ─────────────────────────────────────────────────────────────────

/** One review as the API shows it publicly. Every review comes from a completed booking. */
export type Review = {
  id: string;
  rating: number; // 1–5
  comment: string | null;
  authorName: string; // "Sita S."
  playedAt: string;
  courtName: string;
  ownerReply: string | null;
  ownerRepliedAt: string | null;
  createdAt: string;
};

/** GET /api/venues/:slug/reviews and /api/me/venues/:venueId/reviews. */
export type VenueReviewList = {
  reviews: Review[];
  /** How many reviews gave each star, keys "1" … "5". */
  ratingCounts: Record<string, number>;
  pagination: Pagination;
};

/** GET /api/me/bookings. */
export type MyBookings = { upcoming: Booking[]; past: Booking[] };

// ─── Owner dashboard: calendar, walk-ins, blocks, stats ─────────────────────

/**
 * A booking as the venue owner sees it: who it's for and which actions are allowed right now.
 * The `can*` flags come from the backend's rules, so the calendar never re-implements them.
 */
export type OwnerBooking = {
  id: string;
  courtId: string;
  courtName: string;
  startsAt: string;
  endsAt: string;
  pricePaisa: number;
  status: BookingStatus;
  source: BookingSource;
  /** The player (online) or the phone customer (walk-in). */
  customer: { name: string; phone: string } | null;
  paymentStatus: PaymentStatus | null;
  canComplete: boolean;
  canMarkNoShow: boolean;
  canCancel: boolean; // walk-ins only, before they start
};

/** An owner-made closure. `reason` is never shown to players. */
export type CourtBlock = {
  id: string;
  courtId: string;
  startsAt: string;
  endsAt: string;
  reason: string | null;
};

export type CalendarCourt = {
  id: string;
  name: string;
  isActive: boolean;
  slotDurationMinutes: number;
  days: { date: string; slots: Slot[] }[];
};

/** GET /api/me/venues/:venueId/calendar?date=&days=. */
export type VenueCalendar = {
  venue: { id: string; name: string };
  dates: string[];
  courts: CalendarCourt[];
  bookings: OwnerBooking[];
  blocks: CourtBlock[];
};

/** GET /api/me/venues/:venueId/stats. Windows are whole Kathmandu days ending today. */
export type VenueDashboardStats = {
  today: string;
  revenue: { todayPaisa: number; last7DaysPaisa: number; last30DaysPaisa: number };
  bookings: { today: number; last7Days: number; last30Days: number; upcoming: number };
  occupancy: { last30DaysPercent: number; bookedMinutes: number; openMinutes: number };
  daily: { date: string; bookings: number; revenuePaisa: number }[];
  hourly: { hour: number; bookings: number }[]; // 0–23, Kathmandu time
  busiestHours: { hour: number; bookings: number }[];
};

// ─── Payments ────────────────────────────────────────────────────────────────

/**
 * INITIATED: link created, not settled yet · COMPLETED: paid and the booking confirmed ·
 * FAILED: link expired unpaid · CANCELLED: cancelled on Khalti's page ·
 * REFUND_REQUIRED: money received but no booking for it (to be refunded) ·
 * REFUNDED: an admin sent the money back.
 */
export type PaymentStatus =
  'INITIATED' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'REFUND_REQUIRED' | 'REFUNDED';

export type PaymentSummary = {
  pidx: string;
  status: PaymentStatus;
  amountPaisa: number;
  createdAt: string;
};

/** POST /api/payments/khalti/initiate: where to send the player. */
export type KhaltiPaymentLink = { pidx: string; paymentUrl: string; expiresAt: string };

/** POST /api/payments/khalti/verify: the attempt and the booking after the server checked with Khalti. */
export type PaymentVerification = {
  payment: {
    pidx: string;
    status: PaymentStatus;
    amountPaisa: number;
    transactionId: string | null;
  };
  booking: Booking;
};

// ─── Admin ───────────────────────────────────────────────────────────────────

/** A row of GET /api/admin/venues: the venue plus who owns it. */
export type AdminVenue = Venue & {
  owner: { id: string; name: string; email: string; phone: string; deactivatedAt: string | null };
  _count: { courts: number };
};

export type AdminUser = User & {
  deactivatedAt: string | null;
  _count: { venues: number; bookings: number };
};

/** Unlike the public Review, the admin sees the author's full name and email. */
export type AdminReview = {
  id: string;
  rating: number;
  comment: string | null;
  ownerReply: string | null;
  removedAt: string | null;
  removalReason: string | null;
  createdAt: string;
  user: { id: string; name: string; email: string };
  venue: { id: string; name: string; slug: string };
  booking: { startsAt: string };
};

export type AdminPayment = {
  id: string;
  pidx: string;
  amountPaisa: number;
  status: PaymentStatus;
  transactionId: string | null;
  refundedAt: string | null;
  createdAt: string;
  updatedAt: string;
  booking: {
    id: string;
    startsAt: string;
    endsAt: string;
    status: BookingStatus;
    user: { name: string; email: string; phone: string } | null;
    court: { name: string; venue: { name: string } };
  };
};

/** GET /api/admin/stats. "recent" = the last `windowDays` Kathmandu days, by play date. */
export type PlatformStats = {
  windowDays: number;
  users: { players: number; owners: number; deactivated: number };
  venues: { pendingApproval: number; approved: number; rejected: number };
  bookings: { recent: number; allTime: number };
  revenuePaisa: {
    recent: { online: number; walkIn: number };
    allTime: { online: number; walkIn: number };
  };
  refundsOwed: { count: number; amountPaisa: number };
  reviewsRemoved: number;
};

// ─── Real-time (Socket.io) ─── mirrors backend/src/modules/realtime/realtime.types.ts

/** "Slots on this court on this Kathmandu date changed": refetch them. */
export type SlotUpdatedEvent = { courtId: string; date: string };

/** A booking at one of the owner's venues, as the owner's toast shows it. */
export type VenueBookingEvent = {
  bookingId: string;
  venueId: string;
  courtId: string;
  courtName: string;
  startsAt: string;
  endsAt: string;
  pricePaisa: number;
};
