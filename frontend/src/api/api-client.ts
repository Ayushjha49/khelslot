import axios, { type InternalAxiosRequestConfig } from 'axios';

import type { ApiErrorBody, ApiSuccess, AuthPayload } from './api-types';

/**
 * The one HTTP client for our API. Every call goes through here, so auth works the same everywhere:
 *   1. the request interceptor attaches the access token;
 *   2. the response interceptor, on a 401, gets a new access token and retries the request ONCE.
 */
export const apiClient = axios.create({
  // Dev: http://localhost:4000/api. Production: VITE_API_URL is unset, so this is plain `/api` on
  // the frontend's own domain, which Vercel forwards to the API (vercel.json). Same origin means
  // the refresh cookie is first-party, the only kind Safari keeps.
  baseURL: `${import.meta.env.VITE_API_URL ?? ''}/api`,
  // Send and accept cookies on cross-origin requests (5173 → 4000 in dev): the refresh cookie.
  withCredentials: true,
});

// ─── Access token: in memory only ────────────────────────────────────────────
// Not in localStorage: any script on the page (e.g. injected by an XSS bug) can read
// localStorage. A module variable disappears on reload, and that's fine: on startup the
// AuthProvider calls refreshSession(), which uses the httpOnly cookie to get a new one.
let accessToken: string | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

/** For the Socket.io handshake (lib/socket.ts), which can't go through the axios interceptor. */
export function getAccessToken(): string | null {
  return accessToken;
}

// ─── Session expiry notification ─────────────────────────────────────────────
// When a refresh fails mid-session (e.g. the cookie expired), the AuthProvider must switch to
// "logged out". This file can't import React state, so the provider subscribes instead.
type SessionExpiredListener = () => void;
const sessionExpiredListeners = new Set<SessionExpiredListener>();

export function onSessionExpired(listener: SessionExpiredListener): () => void {
  sessionExpiredListeners.add(listener);
  return () => sessionExpiredListeners.delete(listener);
}

// ─── Refresh: at most one in flight ──────────────────────────────────────────
// The backend rotates refresh tokens and treats reuse of an old one as theft (logging the user out
// everywhere). If two requests got a 401 at the same moment and each called /auth/refresh, the
// second call would send the already-rotated cookie and trigger exactly that. So all callers share
// ONE pending refresh. React StrictMode running the startup effect twice is the same situation.
let pendingRefresh: Promise<AuthPayload> | null = null;

export function refreshSession(): Promise<AuthPayload> {
  pendingRefresh ??= apiClient
    .post<ApiSuccess<AuthPayload>>('/auth/refresh')
    .then((response) => {
      setAccessToken(response.data.data.accessToken);
      return response.data.data;
    })
    .finally(() => {
      pendingRefresh = null;
    });
  return pendingRefresh;
}

// ─── Interceptors ────────────────────────────────────────────────────────────
apiClient.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

// Auth endpoints whose 401 means "wrong credentials" or "no session", not "token expired":
// refreshing and retrying them makes no sense (and retrying /auth/refresh would loop forever).
const NO_RETRY_URLS = new Set(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout']);

// Our own flag on the request config, so each request is retried at most once.
type RetriableRequestConfig = InternalAxiosRequestConfig & { hasRetried?: boolean };

apiClient.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!axios.isAxiosError(error)) throw error;

    const request = error.config as RetriableRequestConfig | undefined;
    const isRetriable =
      error.response?.status === 401 &&
      request !== undefined &&
      !request.hasRetried &&
      !NO_RETRY_URLS.has(request.url ?? '');

    if (!isRetriable) throw error;

    request.hasRetried = true;
    try {
      await refreshSession();
    } catch {
      // The refresh cookie is missing, expired or revoked: the session is really over.
      setAccessToken(null);
      sessionExpiredListeners.forEach((listener) => listener());
      throw error;
    }
    // Same request again; the request interceptor attaches the NEW access token.
    return apiClient(request);
  },
);

/** A message we can show the user, for any error a request can throw. */
export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (error.response?.data?.error?.message) return error.response.data.error.message;
    if (!error.response) return 'Cannot reach the server. Is the API running?';
  }
  return 'Something went wrong. Please try again.';
}
