import React from 'react'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {IconDefinition} from '@fortawesome/free-solid-svg-icons'

// weeb-frontend's EmptyState (primitives/EmptyState): icon, heading, a line of
// copy and at most one action.

interface EmptyStateProps {
  icon?: IconDefinition
  heading?: string
  message?: React.ReactNode
  action?: React.ReactNode
  size?: 'compact' | 'default'
}

export default function EmptyState({icon, heading, message, action, size = 'compact'}: EmptyStateProps) {
  return (
    <div className={`es es--${size}`}>
      {icon && <div className="es-icon" aria-hidden="true"><FontAwesomeIcon icon={icon}/></div>}
      {heading && <p className="es-heading">{heading}</p>}
      {message && <p className="es-message">{message}</p>}
      {action && <div className="es-action">{action}</div>}
    </div>
  )
}
