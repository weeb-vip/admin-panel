import React from 'react'

interface Props {
  page: number
  pages: number
  total: number
  limit: number
  shown: number
  onPage: (page: number) => void
}

const buttonClass = 'px-3 py-1 rounded-full text-sm border border-gray-300 text-gray-700 hover:bg-gray-100 disabled:opacity-40 disabled:hover:bg-transparent disabled:cursor-not-allowed'

export default function Pagination({page, pages, total, limit, shown, onPage}: Props) {
  const first = total === 0 ? 0 : (page - 1) * limit + 1
  const last = (page - 1) * limit + shown
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-gray-200"
         aria-label="Pages">
      <span className="text-xs text-gray-500">
        {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-2">
        <button className={buttonClass} disabled={page <= 1} onClick={() => onPage(page - 1)}
                aria-label="Previous page">
          Previous
        </button>
        <span className="text-sm text-gray-700" aria-current="page">Page {page} of {pages}</span>
        <button className={buttonClass} disabled={page >= pages} onClick={() => onPage(page + 1)}
                aria-label="Next page">
          Next
        </button>
      </div>
    </nav>
  )
}
