// Labels for the court <select>s. Kept apart from court-schemas.ts on purpose: the public venue
// page needs these labels, and importing them from the schema file would pull Zod (~40 kB gzipped)
// into the main bundle. <select> values are strings; they're converted to numbers on submit.

export const COURT_TYPE_OPTIONS = [
  { value: 'FIVE_A_SIDE', label: '5-a-side' },
  { value: 'SEVEN_A_SIDE', label: '7-a-side' },
] as const;

export const SLOT_DURATION_OPTIONS = [
  { value: '60', label: '60 minutes' },
  { value: '90', label: '90 minutes' },
  { value: '120', label: '120 minutes' },
] as const;
