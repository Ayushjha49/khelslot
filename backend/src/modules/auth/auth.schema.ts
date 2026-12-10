import { z } from 'zod';

import { Role } from '../../generated/prisma/client.js';

// Trim + lowercase BEFORE checking the format, so " Sita@Example.com " is accepted and stored
// as "sita@example.com" (the DB's unique index is case-sensitive, so we normalize here).
const emailSchema = z.string().trim().toLowerCase().pipe(z.email('must be a valid email'));

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'must be at least 2 characters').max(80),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^9\d{9}$/, 'must be a 10-digit mobile number starting with 9'),
  password: z
    .string()
    .min(8, 'must be at least 8 characters')
    // bcrypt silently ignores everything after 72 bytes, so a longer password would give a false
    // sense of security. Bytes, not characters: "क" is 3 bytes in UTF-8.
    .refine((password) => Buffer.byteLength(password) <= 72, 'must be at most 72 bytes'),
  // ADMIN is deliberately not allowed: admins are created by the seed, never by signup.
  role: z.enum([Role.PLAYER, Role.OWNER]).default(Role.PLAYER),
});

export const loginSchema = z.object({
  email: emailSchema,
  // No length rules on login: we only compare, and rules here would leak the password policy.
  password: z.string().min(1, 'is required'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
