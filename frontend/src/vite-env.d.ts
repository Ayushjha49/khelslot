// Types for our VITE_* env vars, so `import.meta.env.VITE_API_URL` is typed, not `any`.
interface ImportMetaEnv {
  /** API origin in dev (http://localhost:4000). Unset in production: the API is `/api` on our own domain. */
  readonly VITE_API_URL?: string;
  /** Socket.io server origin when it differs from VITE_API_URL (production: the Render URL). */
  readonly VITE_SOCKET_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
