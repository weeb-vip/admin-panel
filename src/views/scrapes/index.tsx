import React, {useState} from 'react'
import {useQuery, useQueryClient} from '@tanstack/react-query'
import {listRuns, ScrapeRun} from '../../services/api/scrapes'
import TriggerForm from './TriggerForm'
import RunsTable from './RunsTable'
import LogViewer from './LogViewer'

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
      <h1 className="text-2xl font-semibold">Scrapes</h1>

      <div className="grid gap-6 lg:grid-cols-[24rem_1fr] items-start">
        <TriggerForm onStarted={(run: ScrapeRun) => {
          refresh()
          setSelected(run.name)
        }}/>

        <div className="border border-gray-200 rounded-lg p-4 bg-white overflow-x-auto">
          <h2 className="text-lg font-semibold mb-2">Recent runs</h2>
          {runs.isLoading && <p className="text-sm text-gray-500">Loading…</p>}
          {runs.isError && (
            <p className="text-sm text-red-700">Could not load runs: {String((runs.error as Error).message)}</p>
          )}
          {runs.data && <RunsTable runs={runs.data} selected={selected} onSelect={setSelected}/>}
        </div>
      </div>

      {selected && (
        <LogViewer name={selected} onClose={() => setSelected(null)} onEnded={refresh}/>
      )}
    </div>
  )
}
