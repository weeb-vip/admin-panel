// The anime season calendar: WINTER is January-March, SPRING April-June,
// SUMMER July-September, FALL October-December -- the same split the Seasonal
// linking page uses.

export type SeasonName = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL'

export interface Season {
  name: SeasonName
  year: number
  // The value the API and the Seasonal linking page use, e.g. WINTER_2027.
  key: string
  // "Winter 2027"
  label: string
  // Local midnight on the first day of the season.
  starts: Date
}

const ORDER: SeasonName[] = ['WINTER', 'SPRING', 'SUMMER', 'FALL']

const make = (name: SeasonName, year: number): Season => ({
  name,
  year,
  key: `${name}_${year}`,
  label: `${name.charAt(0)}${name.slice(1).toLowerCase()} ${year}`,
  starts: new Date(year, ORDER.indexOf(name) * 3, 1),
})

export const seasonOf = (date: Date): Season =>
  make(ORDER[Math.floor(date.getMonth() / 3)], date.getFullYear())

// The season after the one `date` falls in: on 12 December 2026, WINTER_2027.
export function upcomingSeason(date: Date = new Date()): Season {
  const current = ORDER.indexOf(seasonOf(date).name)
  return current === ORDER.length - 1
    ? make(ORDER[0], date.getFullYear() + 1)
    : make(ORDER[current + 1], date.getFullYear())
}

// "in 3 weeks", "in 5 days", "tomorrow".
export function startsIn(season: Season, now: Date = new Date()): string {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = Math.round((season.starts.getTime() - today.getTime()) / 86400000)
  if (days <= 0) return 'today'
  if (days === 1) return 'tomorrow'
  if (days < 14) return `in ${days} days`
  return `in ${Math.round(days / 7)} weeks`
}
