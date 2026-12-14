import React from 'react'

// weeb-frontend's Chip (primitives/Chip): the one pill shape. A toned chip
// states something ("running", "admin") in its colour at a low tint; a chip
// with onClick is a control and can be `selected`.

// The signal colours mean what they mean on the site: green succeeded/active,
// amber in-progress/warning, red failed/disabled. Accent marks the current
// or privileged thing. Neutral is everything else.
export type ChipTone = 'neutral' | 'accent' | 'green' | 'amber' | 'red'

const TONE_COLOR: Record<Exclude<ChipTone, 'neutral'>, string> = {
  accent: 'var(--weeb-accent-text)',
  green: 'var(--weeb-green)',
  amber: 'var(--weeb-amber)',
  red: 'var(--weeb-red)',
}

interface ChipProps {
  children: React.ReactNode
  tone?: ChipTone
  size?: 'sm' | 'md'
  dot?: boolean
  // The dot breathes: something is happening right now.
  live?: boolean
  mono?: boolean
  selected?: boolean
  count?: number
  onClick?: () => void
  // A control that cannot be used here; title should say why.
  disabled?: boolean
  title?: string
  className?: string
  role?: string
  ariaSelected?: boolean
  ariaPressed?: boolean
  // For role="radio": whether this one is picked.
  ariaChecked?: boolean
}

export default function Chip({
  children,
  tone = 'neutral',
  size = 'md',
  dot,
  live,
  mono,
  selected,
  count,
  onClick,
  disabled,
  title,
  className = '',
  role,
  ariaSelected,
  ariaPressed,
  ariaChecked,
}: ChipProps) {
  const classes = [
    'chip',
    size === 'sm' ? 'chip--sm' : '',
    tone !== 'neutral' ? 'chip--toned' : '',
    mono ? 'chip--mono' : '',
    selected ? 'selected' : '',
    className,
  ].filter(Boolean).join(' ')
  const style = tone !== 'neutral'
    ? {'--chip-color': TONE_COLOR[tone]} as React.CSSProperties
    : undefined

  const body = (
    <>
      {(dot || live) && <span className={`chip-dot ${live ? 'chip-dot--live' : ''}`} aria-hidden="true"/>}
      {children}
      {count != null && <span className={`chip-count ${count === 0 ? 'is-zero' : ''}`}>{count.toLocaleString()}</span>}
    </>
  )

  if (onClick) {
    return (
      <button type="button" className={classes} style={style} title={title} onClick={onClick} role={role} disabled={disabled}
              aria-selected={ariaSelected} aria-pressed={ariaPressed} aria-checked={ariaChecked}>
        {body}
      </button>
    )
  }
  return <span className={classes} style={style} title={title}>{body}</span>
}
