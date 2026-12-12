import Card from "../Card";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faCalendar, faClapperboard, faClock} from "@fortawesome/free-solid-svg-icons";
import Button, {ButtonColor} from "../Button";

enum AnimeCardStyle {
  DEFAULT = 'default',
  HOVER_TRANSPARENT = 'hover-transparent',
  HOVER = 'hover',

  TRANSPARENT = 'transparent',
  LONG = 'long',
  DETAIL = 'detail',

}

interface AnimeCardProps {
  style: AnimeCardStyle
  title: string
  description: string
  episodes: string
  episodeLength: string
  year: string

  image: string
  onClick: () => void

}

// The site's poster card (cards/PosterCard): a 2:3 clipped poster, the title
// under it at Title scale and the metadata in mono. On hover it lifts and its
// shadow deepens. The size variants are kept for callers but all draw the same.
function AnimeCard({title, episodes, episodeLength, year, image, onClick}: AnimeCardProps) {
  return (
    <Card className="poster-card group" style={undefined} onClick={onClick}>
      <div className="poster-card-art">
        <img src={image} alt={title} loading="lazy"
             onError={({ currentTarget }) => {
               currentTarget.onerror = null; // prevents looping
               currentTarget.src="/assets/not found.jpg";
             }}
        />
      </div>
      <div className="poster-card-body">
        <span className="poster-card-title">{title}</span>
        <span className="poster-card-meta">
          <span><FontAwesomeIcon icon={faCalendar} className="mr-1.5 opacity-70"/>{year}</span>
          <span><FontAwesomeIcon icon={faClapperboard} className="mr-1.5 opacity-70"/>{episodes}</span>
          <span><FontAwesomeIcon icon={faClock} className="mr-1.5 opacity-70"/>{episodeLength}</span>
        </span>
        <Button color={ButtonColor.blue} label={'Add to list'} showLabel={true} onClick={() => {}} disabled
                size="xs" fullWidth/>
      </div>
    </Card>
  )
}

export {AnimeCard as default, AnimeCardStyle}

export type {AnimeCardProps}