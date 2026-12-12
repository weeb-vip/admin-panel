import React from 'react'

// weeb-frontend's ErrorBanner (primitives/ErrorBanner): the one box for "this
// failed", "careful", "done" and "for your information", tinted from the
// status colour itself.

export type BannerSeverity = 'error' | 'warning' | 'success' | 'info'

interface ErrorBannerProps {
  message: React.ReactNode
  detail?: React.ReactNode
  severity?: BannerSeverity
  onRetry?: () => void
  retryLabel?: string
  showIcon?: boolean
  children?: React.ReactNode
  className?: string
  role?: string
  ariaLabel?: string
}

function Icon({severity}: { severity: BannerSeverity }) {
  const common = {
    width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
  }
  switch (severity) {
    case 'success':
      return <svg {...common}><circle cx="12" cy="12" r="10"/><path d="m8 12 3 3 5-6"/></svg>
    case 'info':
      return <svg {...common}><circle cx="12" cy="12" r="10"/><path d="M12 16v-5M12 8h.01"/></svg>
    case 'warning':
      return (
        <svg {...common}>
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>
          <path d="M12 9v4M12 17h.01"/>
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
        </svg>
      )
  }
}

export default function ErrorBanner({
  message,
  detail,
  severity = 'error',
  onRetry,
  retryLabel = 'Try again',
  showIcon = true,
  children,
  className = '',
  role,
  ariaLabel,
}: ErrorBannerProps) {
  const liveRole = role ?? (severity === 'error' || severity === 'warning' ? 'alert' : 'status')
  return (
    <div className={`eb eb--${severity} ${className}`} role={liveRole} aria-label={ariaLabel}>
      {showIcon && <span className="eb-icon" aria-hidden="true"><Icon severity={severity}/></span>}
      <div className="eb-body">
        <div className="eb-message">{message}</div>
        {detail && <div className="eb-detail">{detail}</div>}
        {children && <div className="eb-extra">{children}</div>}
      </div>
      {onRetry && <button type="button" className="eb-retry" onClick={onRetry}>{retryLabel}</button>}
    </div>
  )
}
