import React from 'react'

// The colour names are the panel's existing ones; each maps onto a variant of
// weeb-frontend's Button (primitives/Button):
//   blue        -> accent (the primary action)
//   green       -> accent too: the site has no green button, because green
//                  only ever means "airing / succeeded" there, never an action
//   red         -> danger
//   transparent -> ghost
//   none        -> plain (no ground, no border; icon or inline actions)
enum ButtonColor {
  blue = 'blue',
  red = 'red',
  green = 'green',
  transparent = 'transparent',
  none = 'none'
}

// md is the site's 44px button; sm (36px) is its compact one and the panel's
// default; xs fits a row of a dense table.
type ButtonSize = 'xs' | 'sm' | 'md' | 'icon'

interface ButtonProps {
  color: ButtonColor
  showLabel?: boolean
  label: string
  onClick: () => void
  icon?: React.ReactNode
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  size?: ButtonSize
  fullWidth?: boolean
  // Shows the site's inline spinner over the label, keeping the button's width.
  loading?: boolean

  // Layout only: a class here must not restyle the variant.
  className?: string
}

const COLOR_CLASSES: Record<ButtonColor, string> = {
  blue: 'btn-accent',
  green: 'btn-accent',
  red: 'btn-danger',
  transparent: 'btn-ghost',
  none: 'btn-plain',
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'btn--xs',
  sm: 'btn--sm',
  md: '',
  icon: 'btn--icon',
}

function Button({
  color,
  showLabel,
  label,
  onClick,
  icon,
  type = 'button',
  disabled,
  size = 'sm',
  fullWidth,
  loading,
  className,
}: ButtonProps) {
  const classes = [
    'btn',
    COLOR_CLASSES[color],
    SIZE_CLASSES[size],
    fullWidth ? 'btn--full' : '',
    className || '',
  ].filter(Boolean).join(' ')

  return (
    <button
      onClick={onClick}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      aria-label={showLabel ? undefined : label}
      className={classes}
    >
      {loading && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="btn-spinner"/>
        </span>
      )}
      <span className={`inline-flex items-center gap-[inherit] ${loading ? 'opacity-0' : ''}`}>
        {icon}
        {showLabel && <span>{label}</span>}
      </span>
    </button>
  )
}

export {Button as default, ButtonColor}
export type {ButtonProps, ButtonSize}
