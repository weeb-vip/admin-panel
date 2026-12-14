import {RefObject, useEffect} from 'react'

// Marks a horizontally scrolling row with data-fade="left|right|both" while
// there is more to scroll that way, so CSS can fade that edge: a clipped tab
// then reads as "more this way" rather than cut off.
export function fadeFor(scrollLeft: number, scrollWidth: number, clientWidth: number): string {
  const left = scrollLeft > 1
  const right = scrollLeft + clientWidth < scrollWidth - 1
  return left && right ? 'both' : left ? 'left' : right ? 'right' : ''
}

export default function useScrollFade(ref: RefObject<HTMLElement>) {
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const fade = fadeFor(el.scrollLeft, el.scrollWidth, el.clientWidth)
      if (fade) el.dataset.fade = fade
      else delete el.dataset.fade
    }
    update()
    el.addEventListener('scroll', update, {passive: true})
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      ro.disconnect()
    }
  }, [ref])
}

// The scrollLeft that brings a tab (start..end, in the row's content) into a
// row clientWidth wide: unchanged when it is in view, else just far enough.
// Only the row scrolls; the window never does.
export function revealScrollLeft(scrollLeft: number, clientWidth: number, start: number, end: number): number {
  if (start < scrollLeft || end - start > clientWidth) return start
  if (end > scrollLeft + clientWidth) return end - clientWidth
  return scrollLeft
}
