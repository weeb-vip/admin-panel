import React from 'react'

interface Props {
  page: number
  pages: number
  total: number
  limit: number
  shown: number
  onPage: (page: number) => void
}


export default function Pagination({page, pages, total, limit, shown, onPage}: Props) {
  const first = total === 0 ? 0 : (page - 1) * limit + 1
  const last = (page - 1) * limit + shown
  // weeb-frontend's Pagination (primitives/Pagination), with the range this
  // list also shows.
  return (
    <nav className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-weeb-border"
         aria-label="Pages">
      <span className="pg-info">
        {first.toLocaleString()}–{last.toLocaleString()} of {total.toLocaleString()}
      </span>
      <div className="flex items-center gap-2">
        <button type="button" className="pg-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}
                aria-label="Previous page">
          <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"
               aria-hidden="true">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
          <span className="pg-btn-label">Previous</span>
        </button>
        <span className="pg-info" aria-current="page">Page {page} of {pages}</span>
        <button type="button" className="pg-btn" disabled={page >= pages} onClick={() => onPage(page + 1)}
                aria-label="Next page">
          <span className="pg-btn-label">Next</span>
          <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"
               aria-hidden="true">
            <path d="M9 18l6-6-6-6"/>
          </svg>
        </button>
      </div>
    </nav>
  )
}
