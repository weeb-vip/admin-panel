// Client for scraper-api's tag review (taxonomyTags, unmappedTags,
// mapSourceTag, ...), reached through the same GraphQL gateway as the rest of
// the panel. Admin only. Hand-written types, like admin.ts: the fields are not
// on the live gateway until scraper-api ships them.

import {gql} from 'graphql-request'
import {call} from './admin'

// The values tag.category allows (tag_category_check).
export const CATEGORIES = ['genre', 'theme', 'demographic', 'setting', 'content', 'format'] as const
export type Category = typeof CATEGORIES[number]

export const TAG_PAGE_SIZE = 50

export interface TaxonomyTag {
  id: string
  slug: string
  name: string
  category: string
  description: string | null
  isAdult: boolean
  parentSlug: string | null
  aliasCount: number
  titleCount: number
  createdAt: string
  updatedAt: string
}

export interface TagAlias {
  source: string
  sourceKey: string
  tagSlug: string | null
  ignored: boolean
  // "seed" for the starting list, otherwise the admin's user id.
  createdBy: string
  titleCount: number
  createdAt: string
  updatedAt: string
}

export interface TaxonomyTagWithAliases extends TaxonomyTag {
  aliases: TagAlias[]
}

export interface TagPage {
  items: TaxonomyTag[]
  total: number
  page: number
  perPage: number
}

export interface UnmappedTag {
  source: string
  sourceKey: string
  name: string
  firstSeen: string
  lastSeen: string
  seenCount: number
  example: { id: string, kind: string, title: string | null } | null
}

export interface UnmappedTagPage {
  items: UnmappedTag[]
  total: number
  page: number
  perPage: number
}

export interface TagAliasChange {
  source: string
  sourceKey: string
  tag: TaxonomyTag | null
  ignored: boolean
  retaggedTitles: number
}

export interface CreateTagInput {
  slug: string
  name: string
  category: string
  isAdult: boolean
  parentSlug: string | null
  description: string | null
}

// Only the fields being changed; null on parentSlug/description clears it.
export interface UpdateTagInput {
  name?: string
  category?: string
  isAdult?: boolean
  parentSlug?: string | null
  description?: string | null
}

const TAG_FIELDS = `
  id slug name category description isAdult parentSlug aliasCount titleCount createdAt updatedAt
`

const ALIAS_FIELDS = `source sourceKey tagSlug ignored createdBy titleCount createdAt updatedAt`

const CHANGE_FIELDS = `source sourceKey ignored retaggedTitles tag { ${TAG_FIELDS} }`

const queryTags = gql`
  query TaxonomyTags($search: String, $category: String, $page: Int, $perPage: Int) {
    taxonomyTags(search: $search, category: $category, page: $page, perPage: $perPage) {
      items { ${TAG_FIELDS} }
      total
      page
      perPage
    }
  }
`

const queryTag = gql`
  query TaxonomyTag($slug: String!) {
    taxonomyTag(slug: $slug) { ${TAG_FIELDS} aliases { ${ALIAS_FIELDS} } }
  }
`

const queryUnmapped = gql`
  query UnmappedTags($source: String, $search: String, $page: Int, $perPage: Int) {
    unmappedTags(source: $source, search: $search, page: $page, perPage: $perPage) {
      items {
        source sourceKey name firstSeen lastSeen seenCount
        example { id kind title }
      }
      total
      page
      perPage
    }
  }
`

const queryUnmappedSources = gql`
  query UnmappedTagSources { unmappedTagSources }
`

const mutationMap = gql`
  mutation MapSourceTag($source: String!, $sourceKey: String!, $tagSlug: String!) {
    mapSourceTag(source: $source, sourceKey: $sourceKey, tagSlug: $tagSlug) { ${CHANGE_FIELDS} }
  }
`

const mutationCreate = gql`
  mutation CreateTagFromSource($source: String!, $sourceKey: String!, $input: CreateTagInput!) {
    createTagFromSource(source: $source, sourceKey: $sourceKey, input: $input) { ${CHANGE_FIELDS} }
  }
`

const mutationIgnore = gql`
  mutation IgnoreSourceTag($source: String!, $sourceKey: String!, $note: String) {
    ignoreSourceTag(source: $source, sourceKey: $sourceKey, note: $note) { ${CHANGE_FIELDS} }
  }
`

const mutationRemap = gql`
  mutation RemapAlias($source: String!, $sourceKey: String!, $tagSlug: String, $ignore: Boolean, $note: String) {
    remapAlias(source: $source, sourceKey: $sourceKey, tagSlug: $tagSlug, ignore: $ignore, note: $note) { ${CHANGE_FIELDS} }
  }
`

const mutationUpdate = gql`
  mutation UpdateTag($slug: String!, $input: UpdateTagInput!) {
    updateTag(slug: $slug, input: $input) { ${TAG_FIELDS} }
  }
`

const blankToNull = (s: string | null | undefined): string | null => (s ?? '').trim() || null

export const listTags = async (search: string, category: string, page: number, perPage = TAG_PAGE_SIZE): Promise<TagPage> =>
  (await call<{ taxonomyTags: TagPage }>(queryTags, {
    search: blankToNull(search),
    category: blankToNull(category),
    page,
    perPage,
  })).taxonomyTags

export const getTag = async (slug: string): Promise<TaxonomyTagWithAliases | null> =>
  (await call<{ taxonomyTag: TaxonomyTagWithAliases | null }>(queryTag, {slug})).taxonomyTag

export const listUnmapped = async (source: string, search: string, page: number, perPage = TAG_PAGE_SIZE): Promise<UnmappedTagPage> =>
  (await call<{ unmappedTags: UnmappedTagPage }>(queryUnmapped, {
    source: blankToNull(source),
    search: blankToNull(search),
    page,
    perPage,
  })).unmappedTags

export const listUnmappedSources = async (): Promise<string[]> =>
  (await call<{ unmappedTagSources: string[] }>(queryUnmappedSources)).unmappedTagSources

export const mapSourceTag = async (source: string, sourceKey: string, tagSlug: string): Promise<TagAliasChange> =>
  (await call<{ mapSourceTag: TagAliasChange }>(mutationMap, {source, sourceKey, tagSlug})).mapSourceTag

export const createTagFromSource = async (source: string, sourceKey: string, input: CreateTagInput): Promise<TagAliasChange> =>
  (await call<{ createTagFromSource: TagAliasChange }>(mutationCreate, {source, sourceKey, input})).createTagFromSource

export const ignoreSourceTag = async (source: string, sourceKey: string, note: string): Promise<TagAliasChange> =>
  (await call<{ ignoreSourceTag: TagAliasChange }>(mutationIgnore, {
    source, sourceKey, note: blankToNull(note),
  })).ignoreSourceTag

// Point an alias at tagSlug, or ignore it when tagSlug is null.
export const remapAlias = async (source: string, sourceKey: string, tagSlug: string | null, note = ''): Promise<TagAliasChange> =>
  (await call<{ remapAlias: TagAliasChange }>(mutationRemap, tagSlug
    ? {source, sourceKey, tagSlug}
    : {source, sourceKey, ignore: true, note: blankToNull(note)})).remapAlias

export const updateTag = async (slug: string, input: UpdateTagInput): Promise<TaxonomyTag> =>
  (await call<{ updateTag: TaxonomyTag }>(mutationUpdate, {slug, input})).updateTag

// ---- Helpers for the Tags page.

const SOURCE_LABELS: Record<string, string> = {
  myanimelist: 'MyAnimeList',
  anilist: 'AniList',
  kitsu: 'Kitsu',
  mangadex: 'MangaDex',
  mangaupdates: 'MangaUpdates',
}

export const sourceLabel = (source: string): string => SOURCE_LABELS[source] ?? source

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/

// A slug for a name: "Slice of Life" -> "slice-of-life", "Boys' Love" ->
// "boys-love", accents dropped.
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100)
    .replace(/-+$/, '')
}

export interface TagForm {
  slug: string
  name: string
  category: string
  isAdult: boolean
  parentSlug: string
  description: string
}

// A good first guess at a category from the source key: AniList and Kitsu say
// which of their lists a tag is from; anything else starts as a theme.
export function guessCategory(sourceKey: string): Category {
  if (sourceKey.startsWith('genre:')) return 'genre'
  return 'theme'
}

// The Create tag form, filled in from the source tag.
export function formFromSource(tag: Pick<UnmappedTag, 'name' | 'sourceKey'>): TagForm {
  const name = tag.name.trim()
  return {
    slug: slugify(name),
    name,
    category: guessCategory(tag.sourceKey),
    isAdult: false,
    parentSlug: '',
    description: '',
  }
}

export const formFromTag = (tag: TaxonomyTag): TagForm => ({
  slug: tag.slug,
  name: tag.name,
  category: tag.category,
  isAdult: tag.isAdult,
  parentSlug: tag.parentSlug ?? '',
  description: tag.description ?? '',
})

export type FormErrors = Partial<Record<keyof TagForm, string>>

// The rules scraper-api checks, so the form can say what is wrong before
// sending. selfSlug: the tag being edited, which cannot be its own parent.
export function validateTagForm(form: TagForm, selfSlug?: string): FormErrors {
  const errors: FormErrors = {}
  const slug = form.slug.trim()
  if (!slug) errors.slug = 'Required.'
  else if (slug.length > 100) errors.slug = 'At most 100 characters.'
  else if (!SLUG_PATTERN.test(slug)) errors.slug = 'Lowercase letters, digits and single hyphens, e.g. slice-of-life.'
  const name = form.name.trim()
  if (!name) errors.name = 'Required.'
  else if (name.length > 100) errors.name = 'At most 100 characters.'
  if (!(CATEGORIES as readonly string[]).includes(form.category)) errors.category = 'Pick a category.'
  if (selfSlug && form.parentSlug.trim() === selfSlug) errors.parentSlug = 'A tag cannot be its own parent.'
  return errors
}

export const createInput = (form: TagForm): CreateTagInput => ({
  slug: form.slug.trim(),
  name: form.name.trim(),
  category: form.category,
  isAdult: form.isAdult,
  parentSlug: blankToNull(form.parentSlug),
  description: blankToNull(form.description),
})

// Only what changed, so an untouched parent or description is left alone and
// a cleared one is sent as null. Empty when nothing changed.
export function updateInput(original: TaxonomyTag, form: TagForm): UpdateTagInput {
  const input: UpdateTagInput = {}
  const name = form.name.trim()
  if (name !== original.name) input.name = name
  if (form.category !== original.category) input.category = form.category
  if (form.isAdult !== original.isAdult) input.isAdult = form.isAdult
  const parent = blankToNull(form.parentSlug)
  if (parent !== (original.parentSlug ?? null)) input.parentSlug = parent
  const description = blankToNull(form.description)
  if (description !== (original.description ?? null)) input.description = description
  return input
}

export const retaggedText = (n: number): string =>
  `Retagged ${n.toLocaleString()} ${n === 1 ? 'title' : 'titles'}`

// What an alias change did, in a sentence for the banner.
export function changeMessage(change: TagAliasChange, name: string, created = false): string {
  const what = change.ignored
    ? `Ignoring “${name}”.`
    : created
      ? `Created ${change.tag?.name ?? 'the tag'} and mapped “${name}” to it.`
      : `Mapped “${name}” to ${change.tag?.name ?? 'the tag'}.`
  return `${what} ${retaggedText(change.retaggedTitles)}.`
}

export const sameSourceTag = (a: { source: string, sourceKey: string }, b: { source: string, sourceKey: string }): boolean =>
  a.source === b.source && a.sourceKey === b.sourceKey

// The queue page without the row just handled, keeping the count honest.
export function withoutRow(page: UnmappedTagPage | undefined, row: { source: string, sourceKey: string }): UnmappedTagPage | undefined {
  if (!page) return page
  const items = page.items.filter((item) => !sameSourceTag(item, row))
  return items.length === page.items.length ? page : {...page, items, total: Math.max(0, page.total - 1)}
}
