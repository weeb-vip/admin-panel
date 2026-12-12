// The scraper's console lines, as scraper-api relays them:
//   [Scraper] - 27-01-04 14:02:07\tWARN [MyAnimeListService] [item:anime:61003] Page load timed out …
// split into the columns the log panel shows. Lines that are not in that shape
// (a stack trace, a second line of a message) take the previous line's level
// and item, so filtering by item keeps them.

export type Level = 'error' | 'warn' | 'info' | 'debug' | 'other'

export interface LogLine {
  id: number
  time: string
  level: Level
  source?: string
  item?: string
  message: string
}

// eslint-disable-next-line no-control-regex
const ANSI = /\x1b\[[0-9;]*m/g
const SCRAPER = /^\[Scraper\] - (?:\d{2}-\d{2}-\d{2} )?(\d{2}:\d{2}:\d{2})\s+(ERROR|WARN|INFO|DEBUG|VERBOSE)\s+(?:\[([^\]]+)\]\s*)?(?:\[item:([^\]]+)\]\s*)?([\s\S]*)$/
const LEVEL_WORD = /\b(ERROR|WARN|WARNING|INFO|DEBUG|VERBOSE)\b/
const ITEM = /\[item:([^\]]+)\]/

function levelOf(word?: string): Level {
  switch (word) {
    case 'ERROR':
      return 'error'
    case 'WARN':
    case 'WARNING':
      return 'warn'
    case 'INFO':
      return 'info'
    case 'DEBUG':
    case 'VERBOSE':
      return 'debug'
    default:
      return 'other'
  }
}

export function parseLine(raw: string, id: number, prev?: LogLine): LogLine {
  const text = raw.replace(ANSI, '').replace(/\s+$/, '')
  const m = text.match(SCRAPER)
  if (m) {
    return {id, time: m[1], level: levelOf(m[2]), source: m[3], item: m[4], message: m[5]}
  }
  const word = text.match(LEVEL_WORD)?.[1]
  const item = text.match(ITEM)?.[1]
  if (!word && prev) {
    return {id, time: '', level: prev.level, item: item ?? prev.item, message: text}
  }
  return {id, time: '', level: levelOf(word), item, message: text}
}
