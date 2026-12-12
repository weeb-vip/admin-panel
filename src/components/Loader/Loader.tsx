// The site's spinner (Button's .btn-spinner recipe) in the accent-as-text
// colour. `block` gives it room to sit in place of a panel's content.

interface LoaderProps {
  label?: string
  size?: 'sm' | 'md'
  block?: boolean
}

export default function Loader({label, size = 'md', block = true}: LoaderProps) {
  return (
    <div className={`loader ${block ? 'loader--block' : ''} ${size === 'sm' ? 'loader--sm' : ''}`}
         aria-live="polite" aria-busy="true">
      <span className="loader-spinner" aria-hidden="true"/>
      {label ? <span className="loader-label">{label}</span> : <span className="sr-only">Loading</span>}
    </div>
  )
}
