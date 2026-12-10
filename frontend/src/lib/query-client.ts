import { QueryClient } from '@tanstack/react-query';
import axios from 'axios';

/**
 * TanStack Query caches server data (venues, courts…) and keeps it fresh: components ask for data
 * by key, and after a change we "invalidate" the key so it's refetched everywhere it's shown.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data counts as fresh for 30 s: navigating back and forth doesn't refetch every time.
      staleTime: 30_000,
      // Retry network hiccups and 5xx once, but never 4xx: a 403 or 404 won't fix itself.
      retry: (failureCount, error) => {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (status !== undefined && status >= 400 && status < 500) return false;
        return failureCount < 1;
      },
    },
  },
});
