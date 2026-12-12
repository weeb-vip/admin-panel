import React from "react";

import {format, isDate, parse} from "date-fns";
import {faBookmark, faChevronDown, faChevronUp} from "@fortawesome/free-solid-svg-icons";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {Transition} from "@headlessui/react";
import Button, {ButtonColor} from "../../../components/Button";
import {Episode} from "../../../services/api/details";

interface EpisodeWtihStatus extends Episode {
  status: string

  progress: number

}

function Table({seasonNumber, episodes}: { seasonNumber: number, episodes: Episode[] }) {
  const [collapsed, setCollapsed] = React.useState<boolean>(false)
  return (
    <section className="panel overflow-hidden">
      <div className="panel-head">
        <div className="flex items-center gap-3">
          <FontAwesomeIcon icon={faBookmark} className="text-weeb-fg-muted"/>
          <h2 className="panel-title">Season {seasonNumber == 0 ? "Specials" : seasonNumber}</h2>
          <span className="chip chip--sm chip--mono">{episodes.length}</span>
        </div>
        {/*transition arrow direction*/}
        <Button
          color={ButtonColor.none}
          showLabel={false}
          label={collapsed ? 'Expand season' : 'Collapse season'}
          size="icon"
          onClick={() => setCollapsed(!collapsed)}
          icon={<FontAwesomeIcon icon={!collapsed ? faChevronUp : faChevronDown}/>}/>
      </div>
      <Transition
        show={!collapsed}
        enter="transition-opacity duration-75"
        enterFrom="opacity-0"
        enterTo="opacity-100"
        leave="transition-opacity duration-150"
        leaveFrom="opacity-100"
        leaveTo="opacity-0"
      >
        <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
          <tr>
            <th scope="col" className="w-16">#</th>
            <th scope="col">Name</th>
            <th scope="col">Aired</th>
          </tr>
          </thead>
          <tbody>
          {episodes.map((episode) => {
            const airdate =episode.aired ? parse(episode.aired, 'yyyy-MM-dd', new Date()) : null
            const formattedAirdate = airdate && isDate(airdate) ? format(airdate, 'dd MMM yyyy') : "TBA"

            return (
              <tr key={episode.id}>
                <td className="num text-weeb-fg-secondary">
                  {/*<RouterLink to={`/anime/${type}/${id}/${episode.id}`}>*/}
                  {/*{`Episode ${index+1}`}*/}
                  {episode.number}
                  {/*</RouterLink>*/}
                </td>
                <td>
                  {/*<RouterLink to={`/anime/${type}/${id}/${episode.id}`}>*/}
                  {episode.name || "TBA"}
                  {/*</RouterLink>*/}
                </td>
                <td className="num text-weeb-fg-secondary whitespace-nowrap">
                  {formattedAirdate}
                </td>

              </tr>
            )
          })}
          </tbody>
        </table>
        </div>
      </Transition>
    </section>
  )
}

function Tables({
                  episodes,
                }: { episodes: Episode[] }) {


  const episodesBySeason = episodes.reduce((acc: Record<string, Episode[]>, episode: Episode) => {
    if (!acc[episode.seasonNumber]) {
      acc[episode.seasonNumber] = [];
    }
    acc[episode.seasonNumber].push(episode);
    return acc;
  }, {});
  return (
    <div className="flex flex-col flex-grow gap-6">
      <div className={"hidden"}/>
      {Object.entries(episodesBySeason).map(([seasonNumber, episodes]: [string, Episode[]]) => (
        <Table key={seasonNumber} seasonNumber={parseInt(seasonNumber, 10)} episodes={episodes}/>
      ))}
    </div>
  );
}

export default Tables;
