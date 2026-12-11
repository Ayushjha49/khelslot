import { useSearchParams } from 'react-router';

/**
 * Admin list filters live in the URL (?status=REJECTED&page=2), so a filtered view can be linked
 * to from the overview and survives a reload. Changing a filter goes back to page 1.
 */
export function useAdminSearchParams() {
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  function setFilter(name: string, value: string | undefined) {
    setSearchParams((params) => {
      if (value) params.set(name, value);
      else params.delete(name);
      params.delete('page');
      return params;
    });
  }

  function setPage(nextPage: number) {
    setSearchParams((params) => {
      params.set('page', String(nextPage));
      return params;
    });
  }

  return { searchParams, page, setFilter, setPage };
}
