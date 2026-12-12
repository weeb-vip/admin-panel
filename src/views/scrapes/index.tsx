import React, {useState} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {listRuns, ScrapeRun} from '../../services/api/scrapes'
import TriggerForm from './TriggerForm'
import RunsTable from './RunsTable'
import LogViewer from './LogViewer'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'

export default function Scrapes() {
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<string | null>(null)
  const runs = useQuery({
    queryKey: ['scrape-runs'],
    queryFn: listRuns,
    refetchInterval: 5000,
  })

  const refresh = () => queryClient.invalidateQueries(['scrape-runs'])

  return (
    <div className="space-y-6">
      <PageHeader title="Scrapes" description="Start a scrape of MyAnimeList or TheTVDB and follow its logs."/>

      <div className="grid gap-6 grid-cols-[minmax(0,1fr)] 2xl:grid-cols-[24rem_minmax(0,1fr)] items-start">
        <TriggerForm onStarted={(run: ScrapeRun) => {
          refresh()
          setSelected(run.name)
        }}/>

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
          {runs.data && <RunsTable runs={runs.data} selected={selected} onSelect={setSelected}/>}
        </Panel>
      </div>

      {selected && (
        <LogViewer name={selected} onClose={() => setSelected(null)} onEnded={refresh}/>
      )}
    </div>
  )
}
