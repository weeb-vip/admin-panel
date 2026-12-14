import React, {useEffect, useId, useMemo, useRef, useState} from 'react'
import {useQuery} from '@tanstack/react-query'
import {useNavigate} from 'react-router-dom'
import {confirmLeave} from '../UnsavedChanges'
import {FontAwesomeIcon} from '@fortawesome/react-fontawesome'
import {faBook, faSearch, faUser} from '@fortawesome/free-solid-svg-icons'
import {format, isValid} from 'date-fns'
import {AnimeHit, searchAnime, searchWorks, WorkHit} from '../../services/algolia'
import {accountLabel, AdminAccount, displayUsername, listAccounts, retryUnlessDenied} from '../../services/api/admin'

interface Option {
  key: string
  group: 'anime' | 'manga' | 'users'
  to: string
  title: string
  sub: string
  image?: string
}

function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

const animeOption = (hit: AnimeHit): Option => {
  const start = hit.start_date ? new Date(hit.start_date) : null
  return {
    key: `anime-${hit.objectID}`,
    group: 'anime',
    to: `/show/${encodeURIComponent(hit.id)}`,
    title: hit.title_en || hit.title_jp || hit.id,
    sub: start && isValid(start) ? format(start, 'yyyy') : '',
    image: `https://cdn.weeb.vip/weeb/${hit.id}`,
  }
}

const workOption = (hit: WorkHit): Option => {
  const start = hit.published_from ? new Date(hit.published_from) : null
  return {
    key: `manga-${hit.objectID}`,
    group: 'manga',
    to: `/manga/${encodeURIComponent(hit.id)}`,
    title: hit.title_en || hit.title_jp || hit.id,
    sub: [hit.type ? hit.type.replace(/_/g, ' ').toLowerCase() : null, start && isValid(start) ? format(start, 'yyyy') : null]
      .filter(Boolean).join(' · '),
  }
}

const userOption = (acc: AdminAccount): Option => ({
  key: `user-${acc.id}`,
  group: 'users',
  to: `/users/${encodeURIComponent(acc.id)}`,
  title: accountLabel(acc),
  sub: [acc.roles.includes('admin') ? 'admin' : null, acc.disabled ? 'disabled' : null, displayUsername(acc) ? acc.email : null]
    .filter(Boolean).join(' · '),
})

// Under 480px the bar is too narrow for the full placeholder.
function useNarrow(): boolean {
  const query = '(max-width: 480px)'
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setNarrow(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return narrow
}

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

// The top bar's search: anime for everyone, and accounts too for admins,
// grouped. Arrow keys move through both groups, Enter opens, Escape closes,
// and "/" anywhere outside a field jumps here.
export default function GlobalSearch({includeUsers}: { includeUsers: boolean }) {
  const navigate = useNavigate()
  const id = useId()
  const listId = `${id}-results`
  const inputRef = useRef<HTMLInputElement>(null)
  const [input, setInput] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const q = useDebounced(input.trim(), 200)
  const narrow = useNarrow()
  const enabled = q.length >= 2

  const anime = useQuery({
    queryKey: ['global-search-anime', q],
    queryFn: () => searchAnime(q),
    enabled,
    staleTime: 60_000,
    keepPreviousData: true,
  })
  const works = useQuery({
    queryKey: ['global-search-works', q],
    queryFn: () => searchWorks(q),
    enabled,
    staleTime: 60_000,
    keepPreviousData: true,
  })
  const users = useQuery({
    queryKey: ['global-search-users', q],
    queryFn: () => listAccounts(q, 1, 5),
    enabled: enabled && includeUsers,
    staleTime: 30_000,
    keepPreviousData: true,
    retry: retryUnlessDenied,
  })

  const groups = useMemo(() => {
    const out: { group: Option['group'], label: string, options: Option[], loading: boolean, error: boolean }[] = [
      {
        group: 'anime', label: 'Anime',
        options: (anime.data ?? []).map(animeOption),
        loading: anime.isLoading && anime.fetchStatus !== 'idle', error: anime.isError,
      },
      {
        group: 'manga', label: 'Manga',
        options: (works.data ?? []).map(workOption),
        loading: works.isLoading && works.fetchStatus !== 'idle', error: works.isError,
      },
    ]
    if (includeUsers) {
      out.push({
        group: 'users', label: 'Users',
        options: (users.data?.items ?? []).map(userOption),
        loading: users.isLoading && users.fetchStatus !== 'idle', error: users.isError,
      })
    }
    return out
  }, [anime.data, anime.isLoading, anime.fetchStatus, anime.isError, works.data, works.isLoading, works.fetchStatus,
    works.isError, users.data, users.isLoading, users.fetchStatus,
    users.isError, includeUsers])

  const options = groups.flatMap((g) => g.options)
  const busy = groups.some((g) => g.loading)
  const showPanel = open && enabled

  useEffect(() => setActive(0), [q])

  // "/" focuses the search from anywhere that isn't already a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
      e.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const choose = (option: Option | undefined) => {
    if (!option) return
    if (!confirmLeave()) return // a page with unsaved changes, and the user stayed
    setOpen(false)
    setInput('')
    inputRef.current?.blur()
    navigate(option.to)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      if (!options.length) return
      const step = e.key === 'ArrowDown' ? 1 : -1
      setActive((i) => (i + step + options.length) % options.length)
    } else if (e.key === 'Enter') {
      if (showPanel && options.length) {
        e.preventDefault()
        choose(options[Math.min(active, options.length - 1)])
      }
    } else if (e.key === 'Escape') {
      if (open && input) {
        setOpen(false)
      } else {
        setInput('')
        inputRef.current?.blur()
      }
    }
  }

  const activeKey = showPanel && options.length ? options[Math.min(active, options.length - 1)]?.key : undefined
  let index = -1

  // Keep the keyboard's option in view in a scrolled panel.
  useEffect(() => {
    if (activeKey) document.getElementById(`${id}-${activeKey}`)?.scrollIntoView({block: 'nearest'})
  }, [activeKey, id])

  return (
    <div className="ac-wrap gsearch" onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false)
    }}>
      <FontAwesomeIcon icon={faSearch} className="ac-search-icon" aria-hidden="true"/>
      <input
        ref={inputRef}
        className="ac-input gsearch-input"
        type="search"
        role="combobox"
        aria-label={includeUsers ? 'Search anime, manga and users' : 'Search anime and manga'}
        aria-expanded={showPanel}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeKey ? `${id}-${activeKey}` : undefined}
        placeholder={narrow ? 'Search' : includeUsers ? 'Search anime, manga and users' : 'Search anime and manga'}
        autoComplete="off"
        spellCheck={false}
        value={input}
        onChange={(e) => {
          setInput(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
      />
      <kbd className="gsearch-kbd" aria-hidden="true">/</kbd>
      <div id={listId} role="listbox" aria-label="Search results"
           className={`ac-panel weeb-floating ${showPanel ? '' : 'hidden'}`}>
        {groups.map((g) => (
          <div key={g.group} role="group" aria-labelledby={`${id}-${g.group}-label`} className="gsearch-group">
            <div id={`${id}-${g.group}-label`} className="gsearch-label" role="presentation">{g.label}</div>
            {g.options.map((option) => {
              index += 1
              const i = index
              return (
                <div
                  key={option.key}
                  id={`${id}-${option.key}`}
                  role="option"
                  aria-selected={option.key === activeKey}
                  className="ac-item"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => choose(option)}
                >
                  {option.group === 'anime' ? (
                    <img src={option.image} alt="" className="ac-item-art" loading="lazy"
                         onError={({currentTarget}) => {
                           currentTarget.onerror = null
                           currentTarget.src = '/assets/not found.jpg'
                         }}/>
                  ) : (
                    <span className="adm-avatar gsearch-avatar" aria-hidden="true">
                      <FontAwesomeIcon icon={option.group === 'manga' ? faBook : faUser}/>
                    </span>
                  )}
                  <div className="flex flex-col min-w-0">
                    <span className="ac-item-title truncate">{option.title}</span>
                    {option.sub && <span className="ac-item-sub truncate">{option.sub}</span>}
                  </div>
                </div>
              )
            })}
            {!g.options.length && (
              <div className="gsearch-empty" role="presentation">
                {g.loading ? 'Searching…' : g.error ? `Couldn't search ${g.label.toLowerCase()}` : `No ${g.label.toLowerCase()} match`}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="sr-only" role="status" aria-live="polite">
        {showPanel && !busy ? `${options.length} result${options.length === 1 ? '' : 's'}` : ''}
      </div>
    </div>
  )
}
