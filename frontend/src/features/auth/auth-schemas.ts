import { z } from 'zod';

// Client-side rules give instant feedback. They mirror the backend's rules
// (backend/src/modules/auth/auth.schema.ts), but the backend is the one that's enforced:
// anyone can skip this form and call the API directly.

const emailSchema = z.string().trim().pipe(z.email('Enter a valid email'));

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters'),
    email: emailSchema,
    phone: z
      .string()
      .trim()
      .regex(/^9\d{9}$/, 'Enter a 10-digit mobile number starting with 9'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    role: z.enum(['PLAYER', 'OWNER']),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
