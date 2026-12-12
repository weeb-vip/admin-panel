import React from 'react'

// A container on the elevated ground: EmptyState's `panel` look, used for
// every card in the panel. Pass `title` for a header row; anything in
// `actions` sits at its right.

interface PanelProps {
  title?: React.ReactNode
  titleId?: string
  actions?: React.ReactNode
  children: React.ReactNode
  // Off for tables, which run edge to edge.
  padded?: boolean
  footer?: React.ReactNode
  className?: string
  as?: 'section' | 'div'
}

export default function Panel({
  title,
  titleId,
  actions,
  children,
  padded = true,
  footer,
  className = '',
  as: Tag = 'section',
}: PanelProps) {
  return (
    <Tag className={`panel ${className}`} aria-labelledby={title && titleId ? titleId : undefined}>
      {(title || actions) && (
        <div className="panel-head">
          {title && <h2 id={titleId} className="panel-title">{title}</h2>}
          {actions && <div className="flex flex-wrap items-center gap-2 ml-auto">{actions}</div>}
        </div>
      )}
      {padded ? <div className="panel-body">{children}</div> : children}
      {footer && <div className="panel-foot">{footer}</div>}
    </Tag>
  )
}
