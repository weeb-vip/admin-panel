import React, {useEffect, useMemo, useRef, useState} from 'react'
import {RunSummary, SeriesPoint} from '../../../services/api/scrapes'
import {clock, n} from './format'

const H = 180
// The axis labels are 11px figures: "12,500" measures 45px, so allow 8px a
// character, and 8px between a label and the plot.
const CHAR_W = 8
const GAP = 8

export function niceMax(v: number): number {
  if (v <= 4) return 4
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p
  return 10 * p
}

// axisWidth is the room the y-axis labels need left of the plot: as wide as
// the widest label ("10,000" needs more than "40"), so none is cut off.
export function axisWidth(max: number): number {
  const widest = Math.max(...[0, 0.25, 0.5, 0.75, 1].map((f) => n(Math.round(max * f)).length))
  return Math.max(28, Math.ceil(widest * CHAR_W) + GAP + 2)
}

function useWidth<T extends HTMLElement>(): [React.RefObject<T>, number] {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w]
}

// Known work against finished work. The dashed line is every item the run
// knows about and climbs in steps as pages queue more; the green area is what
// finished, with the failed part of it in hatched red along the bottom. The run
// is done when green meets the dashed line and that stops climbing.
// caption is the run's source's line about what the known line counts (the
// source registry's chartCaption); none for a source it does not know.
export default function ProgressChart({summary, caption}: { summary: RunSummary, caption?: string }) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pts: SeriesPoint[] = summary.series

  const geo = useMemo(() => {
    if (pts.length < 2) return null
    const max = niceMax(Math.max(...pts.map((p) => p.known)))
    const left = axisWidth(max)
    const plotW = Math.max(0, width - left)
    if (plotW <= 0) return null
    const t0 = new Date(pts[0].t).getTime()
    const t1 = new Date(pts[pts.length - 1].t).getTime()
    const span = Math.max(t1 - t0, 1)
    const x = (p: SeriesPoint) => left + ((new Date(p.t).getTime() - t0) / span) * plotW
    const y = (v: number) => H - (v / max) * (H - 8)
    const line = (f: (p: SeriesPoint) => number) => pts.map((p) => `${x(p).toFixed(1)},${y(f(p)).toFixed(1)}`).join(' ')
    // Known is a step: it jumps when pages are queued, so draw it as one.
    const known = pts.map((p, i) => (i === 0 ? '' : `${x(p).toFixed(1)},${y(pts[i - 1].known).toFixed(1)} `) + `${x(p).toFixed(1)},${y(p.known).toFixed(1)}`).join(' ')
    const area = (f: (p: SeriesPoint) => number) => `${left},${H} ${line(f)} ${x(pts[pts.length - 1]).toFixed(1)},${H}`
    const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => ({v: max * f, y: y(max * f)}))
    const ticks = Array.from({length: 5}, (_, i) => {
      const t = t0 + (span * i) / 4
      return {x: left + (plotW * i) / 4, label: clock(new Date(t).toISOString()).slice(0, 5)}
    })
    return {left, x, y, known, finished: line((p) => p.finished), finArea: area((p) => p.finished), failArea: area((p) => p.failed), grid, ticks}
  }, [pts, width])

  const last = pts[pts.length - 1]
  const onMove = (e: React.MouseEvent) => {
    if (!geo) return
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    pts.forEach((p, i) => {
      if (Math.abs(geo.x(p) - px) < Math.abs(geo.x(pts[best]) - px)) best = i
    })
    setHover(best)
  }
  const hp = hover != null ? pts[hover] : null

  return (
    <section className="panel" aria-labelledby="chart-title">
      <div className="panel-head flex-wrap">
        <h2 id="chart-title" className="panel-title">Known work against finished work</h2>
        {caption && <span className="text-xs text-weeb-fg-muted">{caption}</span>}
      </div>
      <div className="panel-body">
        <div ref={ref} className="relative select-none" style={{height: H + 20}}
             onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
          {!geo && <div className="text-sm text-weeb-fg-muted pt-16 text-center">The chart starts after the first minute of the run.</div>}
          {geo && (
            <svg width={width} height={H + 20} role="img"
                 aria-label={`Known items ${n(last.known)}, finished ${n(last.finished)}, failed ${n(last.failed)}`}>
              <defs>
                <pattern id="fail-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <rect width="6" height="6" fill="var(--weeb-red)" fillOpacity="0.35"/>
                  <line x1="0" y1="0" x2="0" y2="6" stroke="var(--weeb-red)" strokeWidth="3"/>
                </pattern>
              </defs>
              {geo.grid.map((g) => (
                <g key={g.v}>
                  <line x1={geo.left} x2={width} y1={g.y} y2={g.y} stroke="var(--weeb-border)" strokeWidth="1"/>
                  <text x={geo.left - GAP} y={g.y + 4} textAnchor="end" className="num" fontSize="11" fill="var(--weeb-fg-muted)">{n(Math.round(g.v))}</text>
                </g>
              ))}
              {geo.ticks.map((t, i) => (
                <text key={i} x={t.x} y={H + 15} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} className="num"
                      fontSize="11" fill="var(--weeb-fg-muted)">{t.label}</text>
              ))}
              <polygon points={geo.finArea} fill="var(--weeb-green)" fillOpacity="0.2"/>
              <polyline points={geo.finished} fill="none" stroke="var(--weeb-green)" strokeWidth="2" strokeLinejoin="round"/>
              {last.failed > 0 && <polygon points={geo.failArea} fill="url(#fail-hatch)"/>}
              <polyline points={geo.known} fill="none" stroke="var(--weeb-accent-text)" strokeWidth="2" strokeDasharray="6 4"/>
              {hp && (
                <g pointerEvents="none">
                  <line x1={geo.x(hp)} x2={geo.x(hp)} y1={0} y2={H} stroke="var(--weeb-fg-muted)" strokeWidth="1"/>
                  <circle cx={geo.x(hp)} cy={geo.y(hp.known)} r="4" fill="var(--weeb-accent-text)" stroke="var(--weeb-bg-elevated)" strokeWidth="2"/>
                  <circle cx={geo.x(hp)} cy={geo.y(hp.finished)} r="4" fill="var(--weeb-green)" stroke="var(--weeb-bg-elevated)" strokeWidth="2"/>
                </g>
              )}
            </svg>
          )}
          {geo && hp && (
            <div className="absolute top-0 weeb-floating text-xs px-3 py-2 pointer-events-none whitespace-nowrap rounded-weeb shadow-weeb-dropdown bg-weeb-surface border border-weeb-border"
                 style={{left: Math.min(geo.x(hp) + 12, width - 170)}}>
              <div className="num text-weeb-fg-muted mb-1">{clock(hp.t)}</div>
              <div>known <span className="num text-weeb-fg">{n(hp.known)}</span></div>
              <div>finished <span className="num text-weeb-fg">{n(hp.finished)}</span></div>
              <div>failed <span className="num text-weeb-fg">{n(hp.failed)}</span></div>
            </div>
          )}
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-weeb-fg-secondary mt-2">
          <span><svg width="18" height="4" className="inline mr-1.5" aria-hidden="true"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--weeb-accent-text)" strokeWidth="2" strokeDasharray="5 3"/></svg>known · <span className="num">{n(last?.known ?? 0)}</span></span>
          <span><svg width="18" height="4" className="inline mr-1.5" aria-hidden="true"><line x1="0" y1="2" x2="18" y2="2" stroke="var(--weeb-green)" strokeWidth="2"/></svg>finished, including failed · <span className="num">{n(last?.finished ?? 0)}</span></span>
          <span><svg width="12" height="10" className="inline mr-1.5 align-[-1px]" aria-hidden="true"><rect width="12" height="10" fill="url(#fail-hatch)"/></svg>failed · <span className="num">{n(last?.failed ?? 0)}</span></span>
        </div>
      </div>
    </section>
  )
}
