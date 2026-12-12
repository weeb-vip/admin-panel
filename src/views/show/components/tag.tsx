import Chip from "../../../components/Chip";

// A genre/tag pill: the site's Chip at its default size.
function Tag({ tag, classname }: { tag: string, classname?: string }) {
  return (
    <Chip className={classname || ''}>
      {/*<Link to={`/tags/${tag.slug}`}>*/}
        {tag}
      {/*</Link>*/}
    </Chip>
  )
}

export default Tag
