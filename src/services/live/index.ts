// Data the shell keeps fresh on every page: the scrape runs (sidebar badge,
// top-bar "running" link, Overview) and the upcoming season's TheTVDB backlog.
//
// React Query only runs refetchInterval while the tab is visible
// (refetchIntervalInBackground defaults to false), and the shared query keys
// mean the sidebar, the top bar and the pages fetch each thing once.

import {useQuery} from '@tanstack/react-query'
import {listRuns, ScrapeRun} from '../api/scrapes'
import {getAnimeBySeason, getSavedLinks} from '../queries'
import {Season} from '../season'

export const LIVE_INTERVAL = 30_000
const BACKLOG_INTERVAL = 5 * 60_000

export function useScrapeRuns() {
  return useQuery({
    // Same key and fetcher as the Scrapes page, so they share one cache entry.
    queryKey: ['scrape-runs'],
    queryFn: listRuns,
    refetchInterval: LIVE_INTERVAL,
    refetchIntervalInBackground: false,
    staleTime: 10_000,
    retry: 1,
  })
}

export const runningRuns = (runs: ScrapeRun[] | undefined): ScrapeRun[] =>
  (runs ?? []).filter((r) => r.status === 'running')

export interface Backlog {
  total: number
  linked: number
  unlinked: number
}

// The season's anime and which of them have a saved TheTVDB link -- the same
// two queries, and the same "linked" rule, as the Seasonal linking page.
export function useSeasonBacklog(season: Season) {
  const anime = useQuery({
    ...getAnimeBySeason(season.key),
    refetchInterval: BACKLOG_INTERVAL,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
    retry: 1,
  })
  const links = useQuery({
    ...getSavedLinks(),
    refetchInterval: BACKLOG_INTERVAL,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
    retry: 1,
  })

  let data: Backlog | undefined
  if (anime.data && links.data) {
    // @ts-ignore animeBySeasons is untyped on the request() result
    const list: { id: string }[] = anime.data.animeBySeasons ?? []
    const linkedIds = new Set((links.data.getSavedLinks ?? []).map((l) => l.animeID))
    const linked = list.filter((a) => linkedIds.has(a.id)).length
    data = {total: list.length, linked, unlinked: list.length - linked}
  }

  return {
    data,
    isLoading: anime.isLoading || links.isLoading,
    isError: anime.isError || links.isError,
    error: anime.error ?? links.error,
    refetch: () => {
      anime.refetch()
      links.refetch()
    },
  }
}
