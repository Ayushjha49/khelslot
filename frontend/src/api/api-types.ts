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
