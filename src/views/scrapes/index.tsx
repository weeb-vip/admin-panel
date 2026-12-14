import React, {useEffect, useState} from 'react'
import {useNavigate} from 'react-router-dom'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {listRuns, RequestResult, ScrapeRun} from '../../services/api/scrapes'
import StartScrape from './StartScrape'
import OtherActions from './OtherActions'
import RunsTable, {requestFinished} from './RunsTable'
import PageHeader from '../../components/PageHeader'
import Panel from '../../components/Panel'
import Loader from '../../components/Loader'
import ErrorBanner from '../../components/ErrorBanner'

const FRESH_FOR_MS = 2 * 60_000

export default function Scrapes() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const runs = useQuery({
    queryKey: ['scrape-runs'],
    queryFn: listRuns,
    refetchInterval: 5000,
  })
  const [fresh, setFresh] = useState<string | undefined>()
  // "Just started" lasts about two minutes, or until its runs all finish.
  useEffect(() => {
    if (!fresh) return
    const t = setTimeout(() => setFresh(undefined), FRESH_FOR_MS)
    return () => clearTimeout(t)
  }, [fresh])
  useEffect(() => {
    if (fresh && runs.data && requestFinished(runs.data, fresh)) setFresh(undefined)
  }, [fresh, runs.data])
  const open = (name: string) => navigate(`/scrapes/${encodeURIComponent(name)}`)
  // One run opens it; several stay here, where Recent runs shows them
  // grouped, scrolled to and highlighted.
  const started = (result: RequestResult) => {
    if (result.runs.length === 1) {
      open(result.runs[0].name)
      return
    }
    setFresh(result.id)
    queryClient.invalidateQueries(['scrape-runs'])
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Scrapes"
                  description="Pick what, which titles and from where; the same three questions for every source. Then follow each run item by item."/>

      <StartScrape onStarted={started} otherActions={<OtherActions onStarted={(run: ScrapeRun) => open(run.name)}/>}/>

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
        {runs.data && <RunsTable runs={runs.data} onSelect={open} highlight={fresh}/>}
      </Panel>
    </div>
  )
}
