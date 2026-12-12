import AnimeCard, {AnimeCardStyle} from "../../components/AnimeCard";
import SearchBox from "./components/SearchBox";
import {useNavigate, useParams, useSearchParams} from "react-router-dom";
import {searchResult, searchResults} from "../../services/api/search";
import {useQuery} from "@tanstack/react-query";
import {fetchSearchResults} from "../../services/queries";
import {useEffect} from "react";
import Loader from "../../components/Loader";
import PageHeader from "../../components/PageHeader";

function Index() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams();
  const isEnabled = Boolean(!!searchParams.get("query"))
  const {
    data: results,
    isLoading: loadingSearchResults,
    isFetching: isFetchingResults,
    refetch: refetchSearchResults
  } = useQuery<searchResults>({
    ...fetchSearchResults(searchParams.get("query") || ""),
    enabled: !!searchParams.get("query") ? isEnabled : !isEnabled,
  })
  useEffect(() => {
    refetchSearchResults()
  }, [searchParams])
  return (
    <div className={"flex flex-col w-full"}>
      <PageHeader title="Anime search" description="Search the catalogue by title."/>
      { /* Search box no dropdown */}
      <SearchBox callback={(value) => {
        setSearchParams({query: value})
      }} defaultValue={searchParams.get("query") || ""}
                 className={"w-full max-w-2xl flex flex-row items-center gap-2"}
      />
      {loadingSearchResults || isFetchingResults ? <Loader/> : (
        <>
          <div
            className={'w-full grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-4 gap-y-8 sm:gap-x-6 py-8'}>
            {results?.map((result: searchResult) => (
              <AnimeCard
                key={result.id}
                style={AnimeCardStyle.DETAIL}
                title={result.name}
                description={""}
                episodes={"?"}
                episodeLength={"?"}
                year={result.year || "?"}
                image={`${(global as any).config.api_host}/show/anime/${result.id.split('-')[0].toLowerCase()}/${result.id.replace(/[^0-9.]/gm, '')}/poster`}
                onClick={() => {
                  navigate(`/show/${result.type}/${result.anidbid}`)
                }}
              />
            ))}
          </div>
        </>
      )}

    </div>
  );
}

export default Index;