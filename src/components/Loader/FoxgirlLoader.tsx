import Loader from './Loader'

// Kept as an export so its call sites don't change; it is the site's spinner now.
export default function FoxgirlLoader() {
  return <Loader label="Loading…" block={false}/>
}
