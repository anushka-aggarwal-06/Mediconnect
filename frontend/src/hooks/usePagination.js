import { useState, useCallback } from 'react';
export default function usePagination(limit = 10) {
  const [page, setPage] = useState(1);
  const reset = useCallback(() => setPage(1), []);
  return { page, setPage, limit, reset };
}
