import {useLocation, useParams, useSearchParams} from "react-router-dom";
import {useQuery, useQueryClient} from "@tanstack/react-query";
import {fetchDetails} from "../../services/queries";
import {AnimeQuery} from "../../gql/graphql";
import Loader from "../../components/Loader";
import {SeriesDetails} from "../../services/api/details";
import Tables from "./components/Episodes";
import Tag from "./components/tag";
import {format, isDate, parse} from "date-fns";
import Tabs from "../../components/Tabs";
import Artworks from "./components/Artworks";
import Characters from "./components/Characters";
import Trailers from "./components/Trailers";
import Chip from "../../components/Chip";
import SectionHeader from "../../components/SectionHeader";
import FieldsAndSources from "../catalog-fields/FieldsAndSources";

function formatUpdatedAt(date?: string): string {
    if (!date) {
        return "TBA"
    }
    const airdate = parse(date, 'yyyy-MM-dd HH:mm:ss', new Date())
    const formattedAirdate = isDate(airdate) ? format(airdate, 'dd MMM yyyy') : "TBA"
    return `Updated ${formattedAirdate}`
}

function Index() {
    const location = useLocation()

    // const queryClient = useQueryClient()
    const {id} = useParams()
    const [searchParams] = useSearchParams()
    // const [mediaID, setMediaID] = useState<string | undefined>(undefined)

    const {
        data: show,
        isLoading: showIsLoading,

    } = useQuery<AnimeQuery>({
        ...(fetchDetails(id || "")),
        enabled: id !== undefined
    })


    return (
        <div className="flex flex-col min-h-full">

            <>
                {showIsLoading && !show ? <Loader/> : (
                    <>
                        <div className="relative isolate overflow-hidden">
                            <div className={"absolute inset-0"} aria-hidden="true" style={{
                                // @ts-ignore
                                backgroundImage: `url(${global.config.api_host}/show/anime/anidb/series/${show.anime.anidbid}/fanart)`,
                                backgroundSize: 'cover',
                                backgroundPosition: 'center',
                                filter: 'blur(8px)',
                                zIndex: -1,
                                transform: 'scale(1.1)',
                                backgroundColor: 'var(--weeb-bg-elevated)',
                            }}/>
                            {/* The site's key-art scrims: dim the art so the panel stands on it. */}
                            <div className="weeb-scrim-nav h-40" style={{zIndex: -1}} aria-hidden="true"/>
                            <div className="weeb-scrim-fade h-2/3" style={{zIndex: -1}} aria-hidden="true"/>
                            <div className="flex flex-col md:flex-row gap-6 lg:gap-10 px-4 py-8 sm:px-[var(--weeb-section-px)] sm:py-10">
                                <div className="flex-shrink-0">
                                    {/* @ts-ignore */}
                                    <img src={`https://cdn.weeb.vip/weeb/${id}`}
                                         alt={show?.anime?.titleEn || ''}
                                         className={"art w-40 sm:w-[225px] rounded-weeb-lg shadow-weeb-poster"}
                                         onError={({currentTarget}) => {
                                             currentTarget.onerror = null; // prevents looping
                                             currentTarget.src = "/assets/not found.jpg";
                                         }}
                                    />
                                </div>
                                <div className="weeb-panel flex flex-col gap-4 p-5 sm:p-6 min-w-0 self-end max-w-3xl">
                                    <h1 className="page-title">{show?.anime.titleEn}</h1>
                                    <div className={"flex flex-row flex-wrap gap-2"}>
                                        <Chip size="sm" mono>{`${formatUpdatedAt(show?.anime.updatedAt)}`}</Chip>
                                        <Chip size="sm">{show?.anime.broadcast || "unknown"}</Chip>
                                        {/*<Tag tag={show.score.toString()}/>*/}
                                        <Chip size="sm" dot tone={show?.anime.endDate ? 'neutral' : 'green'}>
                                            {show?.anime.endDate ? "finished" : "ongoing"}
                                        </Chip>
                                        { /* network */}
                                        {show?.anime.broadcast && (
                                            <Chip size="sm">{show?.anime.broadcast || "unknown"}</Chip>
                                        )
                                        }
                                        {/*{show..map((network) => (*/}
                                        {/*  <Tag tag={network.name}/>*/}
                                        {/*))}*/}
                                    </div>
                                    <p className="text-sm leading-relaxed text-weeb-fg-secondary max-w-[70ch]">{show?.anime.description}</p>
                                    {/*<Options show={show} type={type} id={id}/>*/}

                                    {show?.anime.tags && show.anime.tags.length > 0 && (
                                        <div>
                                            <SectionHeader title="Tags" eyebrow as="h2"/>
                                            <div className={"flex flex-row flex-wrap gap-2"}>
                                                {show?.anime.tags?.map((tag: string) => (
                                                    <Tag key={tag} tag={`${tag}`}/>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-col flex-grow px-4 py-6 sm:px-[var(--weeb-section-px)] sm:py-8">
                            <Tabs tabs={["Episodes", "Fields & sources", "Characters", "Trailers", "Artworks"]}
                                  defaultTab={searchParams.get("tab") === "fields" ? "Fields & sources" : "Episodes"}>
                                <div className="flex flex-col pt-6 flex-grow">
                                  <>
                                    {show?.anime.episodes && (
                                      <Tables episodes={show?.anime?.episodes}/>
                                    )}
                                  </>
                                </div>
                                <div className="flex flex-col pt-6">
                                  {id && <FieldsAndSources kind="anime" id={id}/>}
                                </div>
                                {/* table of characters */}
                                <div></div>

                                {/*<Characters characters={show?.characters || []}/>*/}
                                {/* grid of trailers */}
                                <div></div>
                                {/*<Trailers trailers={show?.trailers || []}/>*/}
                                { /* grid of artworks */}
                                <div></div>
                                {/*<Artworks artworks={show?.artworks || []}/>*/}
                            </Tabs>
                        </div>
                    </>
                )}
            </>


        </div>
    )
}

export default Index
