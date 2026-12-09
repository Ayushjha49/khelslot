// Types for our VITE_* env vars, so `import.meta.env.VITE_API_URL` is a typed string, not `any`.
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
