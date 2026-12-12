import React from 'react'
import {Dialog, DialogPanel, DialogTitle} from '@headlessui/react'
import Button, {ButtonColor} from '../Button'

// weeb-frontend's Modal (primitives/Modal): the overlay backdrop, a dialog card
// on the elevated ground, a close button at the top right. headlessui still
// owns the focus trap, Escape and the portal.

export interface ModalProps {
  title: string
  children: React.ReactNode
  isOpen: boolean
  closeFn: () => void
  options?: {
    label: string
    onClick: () => void
  }[]
  // `sm` is a form; `md` a list; `lg` something you work inside.
  size?: 'sm' | 'md' | 'lg'

  className?: string
}

export default function Modal({children, title, isOpen, closeFn, options, size = 'sm', className}: ModalProps) {
  return (
    <Dialog open={isOpen} onClose={closeFn} className="relative">
      <div className="weeb-overlay-backdrop weeb-modal-backdrop" aria-hidden="true"/>
      <div className="weeb-modal-container">
        <DialogPanel
          className={`weeb-modal-card weeb-floating weeb-floating--dialog weeb-modal-card--${size} ${className || ''}`}>
          <button type="button" className="weeb-modal-close" onClick={closeFn} aria-label="Close modal">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="18" y1="6" x2="6" y2="18"/>
              <line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
          {title
            ? <DialogTitle className="weeb-modal-title">{title}</DialogTitle>
            : <DialogTitle className="sr-only">Dialog</DialogTitle>}
          <div>{children}</div>
          {options && options.length > 0 && (
            <div className="flex justify-end gap-2 mt-5">
              {options.map((option, index) => (
                <Button key={index} color={ButtonColor.blue} label={option.label} showLabel
                        onClick={option.onClick}/>
              ))}
            </div>
          )}
        </DialogPanel>
      </div>
    </Dialog>
  )
}
