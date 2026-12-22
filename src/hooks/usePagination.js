import { useEffect, useMemo, useState } from 'react';

// Client-side pagination helper shared across tables, grids, and accordion lists.
// Keeps `page` 0-indexed (matching MUI TablePagination), auto-resets to page 0
// when any filter dependency changes, and clamps `page` if rows are deleted.
export function usePagination(items = [], {
  initialPageSize = 24,
  pageSizeOptions = [12, 24, 48, 96],
  resetDeps = [],
} = {}) {
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount - 1);

  useEffect(() => {
    setPage(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetDeps);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const startIndex = safePage * pageSize;
  const endIndex = Math.min(startIndex + pageSize, total);

  const pagedItems = useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex]
  );

  const tablePaginationProps = {
    component: 'div',
    count: total,
    page: safePage,
    rowsPerPage: pageSize,
    rowsPerPageOptions: pageSizeOptions,
    onPageChange: (_e, nextPage) => setPage(nextPage),
    onRowsPerPageChange: (e) => {
      setPageSize(parseInt(e.target.value, 10));
      setPage(0);
    },
  };

  return {
    page: safePage,
    setPage,
    pageSize,
    setPageSize,
    pageCount,
    total,
    startIndex,
    endIndex,
    pagedItems,
    tablePaginationProps,
  };
}
