import { useEffect, useState } from 'react';

const API_URL = import.meta.env.VITE_API_URL;

// One state value that can only be in ONE of three shapes. This makes impossible combinations
// like "loading AND error at the same time" impossible to even write.
type HealthState =
  | { status: 'loading' }
  | { status: 'ok'; apiStatus: string }
  | { status: 'error'; message: string };

type HealthResponse = { success: true; data: { status: string } };

export function HomePage() {
  const [health, setHealth] = useState<HealthState>({ status: 'loading' });

  useEffect(() => {
    // Cancels the request if the component unmounts (React StrictMode mounts twice in dev).
    const controller = new AbortController();

    async function checkHealth() {
      try {
        const response = await fetch(`${API_URL}/api/health`, { signal: controller.signal });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const body = (await response.json()) as HealthResponse;
        setHealth({ status: 'ok', apiStatus: body.data.status });
      } catch (error) {
        if (controller.signal.aborted) return;
        setHealth({
          status: 'error',
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    void checkHealth();
    return () => controller.abort();
  }, []);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50">
      <h1 className="text-4xl font-bold text-emerald-700">KhelSlot</h1>

      {health.status === 'loading' && <p className="text-slate-500">Checking API…</p>}

      {health.status === 'ok' && <p className="text-green-600">API: {health.apiStatus}</p>}

      {health.status === 'error' && (
        <div className="text-center">
          <p className="text-red-600">API: unreachable</p>
          <p className="text-sm text-slate-500">{health.message}</p>
        </div>
      )}
    </main>
  );
}
