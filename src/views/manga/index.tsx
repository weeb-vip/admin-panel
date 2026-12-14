import React from 'react'
import {useParams} from 'react-router-dom'
import {useQuery} from '@tanstack/react-query'
import PageHeader from '../../components/PageHeader'
import FieldsAndSources from '../catalog-fields/FieldsAndSources'
import {getTitleFields} from '../../services/api/catalog'

// A manga (or novel): the catalogue has no other manga view in the panel,
// so this is its fields and where they came from.
export default function Manga() {
  const {id = ''} = useParams()
  // The same query FieldsAndSources runs, for the heading.
  const view = useQuery({queryKey: ['catalog-title-fields', 'work', id], queryFn: () => getTitleFields('work', id)})
  const t = view.data
  const sub = t ? [t.type?.replace(/_/g, ' ').toLowerCase(), t.malId ? `MAL ${t.malId}` : null].filter(Boolean).join(' · ') : ''
  return (
    <div className="flex flex-col gap-6 w-full max-w-5xl">
      <PageHeader title={t?.title ?? 'Manga'}
                  description={<>{sub && <span className="num !text-[13px]">{sub}</span>}{sub && ' · '}<span className="num !text-[12px]">{id}</span></>}/>
      <FieldsAndSources kind="work" id={id}/>
    </div>
  )
}
