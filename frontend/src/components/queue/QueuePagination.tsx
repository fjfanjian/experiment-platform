interface QueuePaginationProps {
  currentPage: number
  totalPages: number
  totalItems: number
  pageSize: number
  onPageChange: (page: number) => void
}

export default function QueuePagination({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  onPageChange,
}: QueuePaginationProps) {
  if (totalItems === 0) return null

  const start = (currentPage - 1) * pageSize + 1
  const end = Math.min(currentPage * pageSize, totalItems)

  const pages: number[] = []
  const maxVisible = 5
  let rangeStart = Math.max(1, currentPage - Math.floor(maxVisible / 2))
  let rangeEnd = rangeStart + maxVisible - 1
  if (rangeEnd > totalPages) {
    rangeEnd = totalPages
    rangeStart = Math.max(1, rangeEnd - maxVisible + 1)
  }
  for (let i = rangeStart; i <= rangeEnd; i++) {
    pages.push(i)
  }

  return (
    <div className="flex items-center justify-between pt-2">
      <span className="text-xs muted-text">
        第 {start}-{end} 条，共 {totalItems} 条
      </span>
      <div className="flex items-center gap-1">
        <button
          disabled={currentPage === 1}
          onClick={() => onPageChange(currentPage - 1)}
          className="btn-secondary text-xs px-2 py-1"
        >
          上一页
        </button>
        {pages.map((p) => (
          <button
            key={p}
            onClick={() => onPageChange(p)}
            className={`text-xs w-8 h-8 rounded-lg font-medium transition-colors ${
              p === currentPage
                ? 'bg-[var(--primary)] text-white'
                : 'btn-secondary'
            }`}
          >
            {p}
          </button>
        ))}
        <button
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          className="btn-secondary text-xs px-2 py-1"
        >
          下一页
        </button>
      </div>
    </div>
  )
}
