import React from 'react'

// weeb-frontend's SectionHeader (primitives/SectionHeader). `eyebrow` is its
// small uppercase label over a group inside a section.

interface SectionHeaderProps {
  title: string
  eyebrow?: boolean
  as?: 'h2' | 'h3' | 'h4'
  id?: string
  children?: React.ReactNode
}

export default function SectionHeader({title, eyebrow, as: Tag = 'h3', id, children}: SectionHeaderProps) {
  return (
    <div className={`section-header ${eyebrow ? 'section-header--eyebrow' : ''}`}>
      <Tag id={id} className="heading">{title}</Tag>
      {children}
    </div>
  )
}
