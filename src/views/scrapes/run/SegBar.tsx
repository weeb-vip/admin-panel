import React from 'react'

export interface Segments {
  ok: number
  partial: number
  failed: number
  running: number
  retrying: number
}

const ORDER: (keyof Segments)[] = ['ok', 'partial', 'failed', 'running', 'retrying']

// Segments of `total`; the track behind them is what is still queued.
export default function SegBar({seg, total, thin, label}: { seg: Segments, total: number, thin?: boolean, label: string }) {
  const of = Math.max(total, 1)
  return (
    <div className={`seg-bar ${thin ? 'seg-bar--thin' : ''}`} role="img" aria-label={label}>
      {ORDER.filter((k) => seg[k] > 0).map((k) => (
        <span key={k} className={`seg--${k}`} style={{width: `${(seg[k] / of) * 100}%`}}/>
      ))}
    </div>
  )
}
