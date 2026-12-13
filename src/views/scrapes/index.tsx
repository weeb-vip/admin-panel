import React from 'react'
import {useNavigate} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import {listRuns, ScrapeRun} from '../../services/api/scrapes'
import TriggerForm from './TriggerForm'
import RunsTable from './RunsTable'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'

export default function Scrapes() {
  const navigate = useNavigate()
  const runs = useQuery({
    queryKey: ['scrape-runs'],
    queryFn: listRuns,
    refetchInterval: 5000,
  })
  const open = (name: string) => navigate(`/scrapes/${encodeURIComponent(name)}`)

  return (
    <div className="space-y-6">
      <PageHeader title="Scrapes" description="Start a scrape of MyAnimeList or TheTVDB, or an AniList sync, and follow it item by item."/>

      <div className="grid gap-6 grid-cols-[minmax(0,1fr)] 2xl:grid-cols-[24rem_minmax(0,1fr)] items-start">
        <TriggerForm onStarted={(run: ScrapeRun) => open(run.name)}/>

        <Panel title="Recent runs" padded={false}
               actions={runs.isFetching && !runs.isLoading
                 ? <Loader size="sm" block={false}/>
                 : undefined}>
          {runs.isLoading && <Loader/>}
          {runs.isError && (
            <div className="p-4">
              <ErrorBanner message="Could not load runs" detail={String((runs.error as Error).message)}/>
            </div>
          )}
          {runs.data && <RunsTable runs={runs.data} onSelect={open}/>}
        </Panel>
      </div>
    </div>
  )
}
