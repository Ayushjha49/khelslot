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
