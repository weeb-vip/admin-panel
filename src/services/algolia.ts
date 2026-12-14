import algoliasearch from 'algoliasearch/lite'

// The public, search-only Algolia key the site's anime search uses.
export const searchClient = algoliasearch(
  'A2HF2P5C6X',
  '45216ed5ac3f9e0a478d3c354d353d58'
)

export interface AnimeHit {
  objectID: string
  id: string
  title_en?: string
  title_jp?: string
  start_date?: string
}

export async function searchAnime(query: string, hitsPerPage = 6): Promise<AnimeHit[]> {
  const {results} = await searchClient.search<AnimeHit>([
    {indexName: 'anime', query, params: {hitsPerPage}},
  ])
  // @ts-ignore lite search results always carry hits for a plain query
  return (results[0]?.hits ?? []) as AnimeHit[]
}

export interface WorkHit {
  objectID: string
  id: string
  title_en?: string
  title_jp?: string
  type?: string
  published_from?: string
}

// The manga (and novels) index algolia-sync-work fills.
export async function searchWorks(query: string, hitsPerPage = 4): Promise<WorkHit[]> {
  const {results} = await searchClient.search<WorkHit>([
    {indexName: 'works', query, params: {hitsPerPage}},
  ])
  // @ts-ignore lite search results always carry hits for a plain query
  return (results[0]?.hits ?? []) as WorkHit[]
}
