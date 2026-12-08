import { useState, useMemo, useEffect } from 'react';

export function usePagination(data = [], { initialPage = 1, initialPageSize = 25 } = {}) {
  const safeData = Array.isArray(data) ? data : [];

  const [currentPage, setCurrentPage] = useState(initialPage);
  const [pageSize, setPageSize] = useState(initialPageSize);

  const totalItems = safeData.length;
  const totalPages = Math.max(Math.ceil(totalItems / pageSize), 1);

  // Clamp page if filtered/new data has fewer pages than currentPage
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    return safeData.slice(startIndex, startIndex + pageSize);
  }, [safeData, currentPage, pageSize]);

  const goToPage = (page) => {
    const clamped = Math.min(Math.max(Number(page) || 1, 1), totalPages);
    setCurrentPage(clamped);
  };

  const nextPage = () => goToPage(currentPage + 1);
  const prevPage = () => goToPage(currentPage - 1);

  const changePageSize = (newSize) => {
    const size = Math.max(Number(newSize) || 10, 1);
    setPageSize(size);
    setCurrentPage(1);
  };

  const startItem = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endItem = Math.min(currentPage * pageSize, totalItems);

  return {
    paginatedData,
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    startItem,
    endItem,
    hasPrevPage: currentPage > 1,
    hasNextPage: currentPage < totalPages,
    setCurrentPage: goToPage,
    nextPage,
    prevPage,
    setPageSize: changePageSize,
  };
}

const barStyles = {
  container: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '12px',
    padding: '10px 4px',
    fontSize: '13px',
    color: '#334155',
  },
  group: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexWrap: 'wrap',
  },
  select: {
    padding: '5px 8px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    fontSize: '13px',
    cursor: 'pointer',
  },
  btn: {
    padding: '5px 10px',
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    color: '#0f172a',
    fontSize: '13px',
    fontWeight: '600',
    cursor: 'pointer',
  },
  btnDisabled: {
    opacity: 0.45,
    cursor: 'not-allowed',
  },
};

export function PaginationBar({
  currentPage,
  pageSize,
  totalItems,
  totalPages,
  startItem,
  endItem,
  hasPrevPage,
  hasNextPage,
  setCurrentPage,
  nextPage,
  prevPage,
  setPageSize,
  pageSizeOptions = [50, 100, 200, 500],
}) {
  return (
    <div style={barStyles.container}>
      <div>
        Showing <strong>{startItem}</strong>–<strong>{endItem}</strong> of{' '}
        <strong>{totalItems}</strong>
      </div>

      <div style={barStyles.group}>
        <label style={barStyles.group}>
          <span>Rows:</span>
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
            style={barStyles.select}
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          disabled={!hasPrevPage}
          onClick={() => setCurrentPage(1)}
          style={{ ...barStyles.btn, ...(!hasPrevPage ? barStyles.btnDisabled : null) }}
        >
          «
        </button>
        <button
          type="button"
          disabled={!hasPrevPage}
          onClick={prevPage}
          style={{ ...barStyles.btn, ...(!hasPrevPage ? barStyles.btnDisabled : null) }}
        >
          ‹ Prev
        </button>

        <span>
          Page <strong>{currentPage}</strong> / <strong>{totalPages}</strong>
        </span>

        <button
          type="button"
          disabled={!hasNextPage}
          onClick={nextPage}
          style={{ ...barStyles.btn, ...(!hasNextPage ? barStyles.btnDisabled : null) }}
        >
          Next ›
        </button>
        <button
          type="button"
          disabled={!hasNextPage}
          onClick={() => setCurrentPage(totalPages)}
          style={{ ...barStyles.btn, ...(!hasNextPage ? barStyles.btnDisabled : null) }}
        >
          »
        </button>
      </div>
    </div>
  );
}