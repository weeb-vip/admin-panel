import {useMutation, useQuery} from "@tanstack/react-query";
import Loader from "../components/Loader";

import {graphql} from '../gql'
import request from "graphql-request";
import {Anime, GetEpisodesFromTheTvdbQuery, SearchTheTvdbQuery, TheTvdbAnime} from "../gql/graphql";
import {
  fetchTheTVDBEpisodes,
  getSavedLinks,
  getSearchResults,
  mutateSaveLink,
  querySyncLink,
  querySyncAllIDs
} from "../services/queries";
import {Combobox, ComboboxInput, ComboboxOption, ComboboxOptions} from '@headlessui/react'
import React, {useEffect, useState} from 'react';
import Search from "./components/search/search";
import Autocomplete from "../components/Autocomplete";
import Button, {ButtonColor} from "../components/Button";
import {format, parse as ParseDate} from "date-fns";
import {findSameEntity} from "../services/autolink";
import {getSafeImageUrl} from "../services/image-utils";
import {FontAwesomeIcon} from "@fortawesome/react-fontawesome";
import {faArrowsRotate, faLink} from "@fortawesome/free-solid-svg-icons";
import PageHeader from "../components/PageHeader";
import Panel from "../components/Panel";
import SectionHeader from "../components/SectionHeader";
import EmptyState from "../components/EmptyState";
import ErrorBanner from "../components/ErrorBanner";


function Index() {
  const [selectedMALAnime, setSelectedMALAnime] = useState<any>({})
  const [selectedMALAnimeTitle, setSelectedMALAnimeTitle] = useState<string>('')
  const [selectedTVDBAnime, setSelectedTVDBAnime] = useState<TheTvdbAnime>({} as TheTvdbAnime)
  const [selectedSeason, setSelectedSeason] = useState<number>(1)
  const saveLinkMutation = useMutation(mutateSaveLink(selectedMALAnime.id, selectedTVDBAnime.id, selectedSeason, selectedMALAnimeTitle).queryFn)
  const syncIDsMutation = useMutation(querySyncAllIDs().queryFn)
  const [autolinkInProgress, setAutolinkInProgress] = useState(false)
  const [autolinkResult, setAutolinkResult] = useState<{
    status: 'success' | 'failed' | null;
    details?: {
      tvdbTitle?: string;
      tvdbId?: string;
      season?: number;
      matchReason?: string;
    };
  }>({ status: null })

  const query = useQuery({
    ...getSavedLinks(),
    cacheTime: 0
  })
  const {
    data: savedLinks,
    isLoading: savedLinksIsLoading,

  } = query
  // query episodes when tvdb id is selected
  const {
    data: theTVDBEpisodes,
    isLoading: theTVDBEpisodesIsLoading,
  } = useQuery<GetEpisodesFromTheTvdbQuery>({
    ...fetchTheTVDBEpisodes(selectedTVDBAnime.id),
    enabled: Boolean(selectedTVDBAnime)
  })

  useEffect(() => {
    if (selectedTVDBAnime) {
      console.log(`Fetching episodes for ${selectedTVDBAnime}`)
      // trigger a refetch
      query.refetch()
    }
  }, [selectedTVDBAnime])


  const saveLink = async () => {
    // use mutation to save the link
    await saveLinkMutation.mutate()

    query.isStale = true
    query.refetch()
  }

  const syncAll = async () => {

    console.log(savedLinks?.getSavedLinks)
    for (let link of savedLinks?.getSavedLinks || []) {
      await querySyncLink().queryFn(link.id)
    }
  }

  const syncAllIDs = async () => {
    await syncIDsMutation.mutate()
  }

  const attemptAutoLink = async () => {
    setAutolinkInProgress(true)
    setAutolinkResult({ status: null })
    const animeId = selectedMALAnime.id
    await findSameEntity(animeId).then((res) => {
      setAutolinkInProgress(false)
      console.log(res)
      if (res.matched) {
        setSelectedTVDBAnime(res.item)
        setSelectedSeason(parseInt(res.season, 10))

        // Get the English title or fallback to main title
        const tvdbTitle = res.item.translations?.find((t: any) => t?.key === "eng")?.value || res.item.title

        setAutolinkResult({
          status: 'success',
          details: {
            tvdbTitle,
            tvdbId: res.item.id,
            season: parseInt(res.season, 10),
            matchReason: 'Air date match found'
          }
        })
      } else {
        let reason = 'No matching air dates found in TVDB search results';
        if (res.candidates.length > 0) {
          const expected = res.animeStartDate;
          const candidateDetails = res.candidates.slice(0, 3).map(c => {
            const seasonDates = Object.entries(c.seasons)
              .map(([s, d]) => `S${s}: ${d}`)
              .join(', ');
            return `"${c.tvdbTitle}" (${seasonDates})`;
          }).join(' | ');
          reason = `Date mismatch — Expected: ${expected} · TVDB had: ${candidateDetails}`;
        }
        setAutolinkResult({
          status: 'failed',
          details: {
            matchReason: reason
          }
        })
      }
    }).catch((error) => {
      console.error('Autolink error:', error)
      setAutolinkInProgress(false)
      setAutolinkResult({
        status: 'failed',
        details: {
          matchReason: `Error during autolink: ${error.message || 'Unknown error'}`
        }
      })
    })

  }

  const tvdbTitle = (show: any) =>
    show.translations?.find((t: any) => t?.key === "eng")?.value || show.title
  const seasonEpisodes = theTVDBEpisodes?.getEpisodesFromTheTVDB?.filter(ep => ep.seasonNumber === selectedSeason) || []

  return (
    <div>
      <PageHeader
        title="Link to TheTVDB"
        description="Connect a catalogue entry to its TheTVDB series and season, so its episodes can be tracked."
      />

      {/* Step-by-step workflow */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Step 1: Select Anime */}
        <section className="panel" aria-labelledby="step-1">
          <div className="panel-head justify-start">
            <span className={`step ${selectedMALAnime.id ? '' : 'is-active'}`}>1</span>
            <h2 id="step-1" className="panel-title">Select anime</h2>
          </div>
          <div className="panel-body space-y-5">
            <div>
              <label className="field-label">Search the catalogue</label>
              <Autocomplete
                placeholder="Search anime"
                selectedFunction={(value) => {
                  setSelectedMALAnime(value)
                  setSelectedMALAnimeTitle(value.title_en)
                  setAutolinkResult({ status: null })
                }}
              />
            </div>

            {selectedMALAnime.id && (
              <div>
                <SectionHeader title="Selected anime" eyebrow/>
                <div className="inset flex gap-4 p-3">
                  <img
                    src={getSafeImageUrl(selectedMALAnime.id, 'weeb')}
                    alt={selectedMALAnime.title_en}
                    className="art w-16"

                    data-raw-src={getSafeImageUrl(selectedMALAnime.id, 'weeb')}
                    onError={({currentTarget}) => {
                      currentTarget.onerror = null;
                      currentTarget.src = "/assets/not found.jpg";
                    }}
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="font-semibold text-[15px] leading-snug">{selectedMALAnime.title_en}</p>
                    <p className="text-[13px] text-weeb-fg-muted">ID <span className="num text-weeb-fg-secondary">{selectedMALAnime.id}</span></p>
                    {selectedMALAnime.start_date && (
                      <p className="text-[13px] text-weeb-fg-muted">
                        Aired <span className="num text-weeb-fg-secondary">{format(new Date(selectedMALAnime.start_date.replace(' +00:00', 'Z').replace(' ', 'T')), 'yyyy-MM-dd')}</span>
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Step 2: Find TVDB Match */}
        <section className="panel" aria-labelledby="step-2">
          <div className="panel-head justify-start">
            <span className={`step ${selectedMALAnime.id && !selectedTVDBAnime.id ? 'is-active' : ''}`}>2</span>
            <h2 id="step-2" className="panel-title">Find the TheTVDB match</h2>
          </div>

          <div className="panel-body">
            {!selectedMALAnime.id ? (
              <EmptyState icon={faLink} message="Select an anime first to continue."/>
            ) : (
              <>
                <div className="space-y-5">
                  <div className="space-y-3">
                    <Button
                      color={ButtonColor.blue}
                      showLabel={true}
                      label="Try auto-link"
                      onClick={attemptAutoLink}
                      disabled={autolinkInProgress}
                      loading={autolinkInProgress}
                      fullWidth
                    />
                    {autolinkInProgress && (
                      <Loader size="sm" block={false} label="Searching for a matching TheTVDB entry…"/>
                    )}
                    {autolinkResult.status && (
                      autolinkResult.status === 'success' ? (
                        <ErrorBanner severity="success" message="Found a matching TheTVDB entry">
                          <dl className="dl !text-xs !gap-y-1 !grid-cols-[6.5rem_1fr]">
                            <dt>Show</dt><dd>{autolinkResult.details?.tvdbTitle}</dd>
                            <dt>TheTVDB ID</dt><dd className="num">{autolinkResult.details?.tvdbId}</dd>
                            <dt>Season</dt><dd className="num">{autolinkResult.details?.season}</dd>
                            <dt>Matched by</dt><dd>{autolinkResult.details?.matchReason}</dd>
                          </dl>
                        </ErrorBanner>
                      ) : (
                        <ErrorBanner message="Auto-link failed" detail={autolinkResult.details?.matchReason}/>
                      )
                    )}
                  </div>

                  <div className="pt-5 border-t border-weeb-border">
                    <label className="field-label">
                      Or search TheTVDB yourself
                    </label>
                    <Search<SearchTheTvdbQuery>
                      selectFunction={(value: TheTvdbAnime) => setSelectedTVDBAnime(value)}
                      searchFunction={getSearchResults}
                      mapFunction={(data: SearchTheTvdbQuery) => (
                        <>
                          {data?.searchTheTVDB?.map((show: any) => (
                            <ComboboxOption
                              key={show.id}
                              value={show}
                              className="combo-option"
                            >
                              <img src={show.image || "/assets/not found.jpg"} alt="" className="art w-10" />
                              <div className="flex-1 min-w-0">
                                <p className="font-medium text-sm truncate">{show.title}</p>
                                <p className="num text-weeb-fg-muted">{show.year}</p>
                                {show.translations?.map((translation: any) => (
                                  <p key={translation.key} className="text-xs text-weeb-fg-muted truncate">
                                    <span className="num">{translation.key}</span> {translation.value}
                                  </p>
                                ))}
                              </div>
                            </ComboboxOption>
                          ))}
                        </>
                      )}
                    />
                  </div>
                </div>

                {selectedTVDBAnime.id && (
                  <div className="mt-5">
                    <SectionHeader title="Selected TheTVDB entry" eyebrow/>
                    <div className="inset flex gap-4 p-3">
                      <img
                        src={selectedTVDBAnime.image || "/assets/not found.jpg"}
                        alt={selectedTVDBAnime.title}
                        className="art w-16"
                        onError={({currentTarget}) => {
                          currentTarget.onerror = null;
                          currentTarget.src = "/assets/not found.jpg";
                        }}
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <p className="font-semibold text-[15px] leading-snug">{tvdbTitle(selectedTVDBAnime)}</p>
                        <p className="text-[13px] text-weeb-fg-muted">ID <span className="num text-weeb-fg-secondary">{selectedTVDBAnime.id}</span></p>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Step 3: Configure and Save */}
      {selectedMALAnime.id && selectedTVDBAnime.id && (
        <section className="panel mb-6" aria-labelledby="step-3">
          <div className="panel-head justify-start">
            <span className="step is-active">3</span>
            <h2 id="step-3" className="panel-title">Choose the season and save</h2>
          </div>

          <div className="panel-body">
            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,16rem)_auto_1fr] gap-6 items-end">
              {/* Season Selection */}
              <div>
                <label className="field-label" htmlFor="link-season">
                  Season
                </label>
                {theTVDBEpisodesIsLoading ? (
                  <Loader size="sm" block={false}/>
                ) : (
                  <select
                    id="link-season"
                    value={selectedSeason}
                    onChange={(event) => setSelectedSeason(parseInt(event.target.value))}
                    className="field"
                  >
                    {theTVDBEpisodes?.getEpisodesFromTheTVDB?.reduce((acc: number[], episode) => {
                      if (!acc.includes(episode.seasonNumber)) {
                        acc.push(episode.seasonNumber)
                      }
                      return acc
                    }, []).map((season) => (
                      <option key={season} value={season}>Season {season}</option>
                    ))}
                  </select>
                )}
              </div>

              {/* Episode Count Preview */}
              <div>
                <span className="field-label">
                  Episodes in season {selectedSeason}
                </span>
                <div className="stat-value">
                  {seasonEpisodes.length || 0}
                </div>
              </div>

              {/* Save Button */}
              <div className="flex sm:justify-end">
                <Button
                  color={ButtonColor.blue}
                  showLabel={true}
                  label="Save link"
                  onClick={saveLink}
                  className="w-full sm:w-auto"
                />
              </div>
            </div>
          </div>

          {/* Episodes Preview */}
          {selectedSeason && theTVDBEpisodes && (
            <div className="border-t border-weeb-border">
              <div className="px-5 pt-4">
                <SectionHeader title="Episodes preview" eyebrow/>
              </div>
              <div className="max-h-72 overflow-y-auto">
                <table className="data-table data-table--sticky">
                  <thead>
                    <tr>
                      <th className="w-20">Episode</th>
                      <th>Title</th>
                      <th>Air date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonEpisodes.map((episode) => {
                        const airdate = episode.airDate ? ParseDate(episode.airDate, 'yyyy-MM-dd', new Date()) : null
                        const formattedAirdate = airdate && airdate instanceof Date ? airdate.toDateString() : "TBA"

                        return (
                          <tr key={episode.episodeNumber}>
                            <td className="num">{episode.episodeNumber}</td>
                            <td>{episode.title}</td>
                            <td className="num text-weeb-fg-secondary whitespace-nowrap">{formattedAirdate}</td>
                          </tr>
                        )
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Saved Links Section */}
      <Panel
        title={<>Saved links {savedLinks?.getSavedLinks && <span className="chip chip--sm chip--mono ml-2 align-middle">{savedLinks.getSavedLinks.length.toLocaleString()}</span>}</>}
        padded={false}
        actions={
          <>
            <Button
              color={ButtonColor.blue}
              showLabel={true}
              label="Sync all"
              onClick={syncAll}
              icon={<FontAwesomeIcon icon={faArrowsRotate}/>}
            />
            <Button
              color={ButtonColor.transparent}
              showLabel={true}
              label="Sync IDs"
              onClick={syncAllIDs}
            />
          </>
        }
      >
        {savedLinksIsLoading ? (
          <Loader/>
        ) : savedLinks?.getSavedLinks?.length === 0 ? (
          <EmptyState icon={faLink} heading="No links saved yet" message="Create your first link above to get started."/>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Anime ID</th>
                  <th>TheTVDB ID</th>
                  <th>Season</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {savedLinks?.getSavedLinks?.map((link) => (
                  <tr key={link.id}>
                    <td className="font-medium">{link.name}</td>
                    <td className="num text-weeb-fg-secondary">{link.animeID}</td>
                    <td className="num text-weeb-fg-secondary">{link.thetvdbID}</td>
                    <td className="num text-weeb-fg-secondary">{link.season}</td>
                    <td className="text-right">
                      <Button
                        color={ButtonColor.transparent}
                        showLabel={true}
                        label="Sync"
                        size="xs"
                        onClick={() => querySyncLink().queryFn(link.id)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}

export default Index;
