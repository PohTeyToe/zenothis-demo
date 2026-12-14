// The reader: takes a value from a line only when the whole line is `Label: value`, the label is one of
// the fields in fields.ts, and the value is in that field's one fixed format.
//
//   Testing: $22,000       Testing: 22,000 dollars    digits, optional thousands commas, optional cents
//   Go-live: May 17, 2027  Go-live: 2027-05-17        a real day, with its year
//   Clinics: 14                                       a whole number
//   Owner: Priya Nair                                 a name
//
// Nothing else may be on the line except closing punctuation, a list bullet in front, or "|" for the colon
// (a two-cell table row). No qualifier, sign, range or second value is ever interpreted. Any other line
// with a digit on it, or one that names a field, is reported as not read, with the fields it names.

import { FIELDS, fieldFor, type Field, type Kind } from './fields'

/** One place a page gives a value. */
export interface Mention {
  /** Money in dollars, date as days since 1970-01-01 UTC, count as a number, owner as a name. */
  value: number | string
  /** The value exactly as written in the document. */
  quote: string
  /** Character offsets of `quote` in the document. */
  start: number
  end: number
  /** The whole line the value sits on. */
  line: string
}

export interface Fact extends Mention {
  field: Field
  /** Later lines of the same page that give the same field. */
  repeats: Mention[]
  /** True when those lines do not all give the same value. Nobody can say which one the page means. */
  ambiguous: boolean
}

/** A line the reader saw and did not take. Offsets of the line, without its outer space. */
export interface Unread {
  start: number
  end: number
  line: string
  /** The fields the line names. Each one is unverified while the line stands. */
  about: Field[]
}

export interface Reading {
  facts: Fact[]
  /** When the page was written, if one line says so ("Signed: Jan 12, 2027"). Not a fact. */
  docDate: Fact | null
  unread: Unread[]
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH =
  'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?'
const NUMBER = '(\\d{1,3}(?:,\\d{3})+|\\d+)'
const NAME = "\\p{Lu}[\\p{L}'’-]*"

/** bullet, label, separator, value. Closing punctuation after the value is dropped. */
const LINE = /^(\s*(?:[-*•]\s+)?)([A-Za-z][A-Za-z '’-]*?)(\s*[:|]\s*)(\S.*?)[.,;!]*\s*$/
const MONEY = new RegExp(`^(?:\\$${NUMBER}(\\.\\d{2})?|${NUMBER}(\\.\\d{2})? dollars)$`)
const COUNT = new RegExp(`^${NUMBER}$`)
const WORD_DATE = new RegExp(`^(${MONTH}) (\\d{1,2}), (\\d{4})$`)
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const PERSON = new RegExp(`^${NAME}(?: ${NAME}){0,2}$`, 'u')
const NOT_A_NAME = new Set(['tbd', 'tbc', 'none', 'unassigned', 'vacant', 'open', 'pending'])

function stem(w: string) {
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y'
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w
}

/** The words of a text in order, lower case and singular. */
const tokenize = (text: string) => (text.toLowerCase().match(/[a-z]+/g) ?? []).map(stem)
const phrase = (text: string) => ` ${tokenize(text).join(' ')} `

/** The fields a line names: one of the field's labels is in it as whole words (plurals and hyphens aside). */
function namedIn(line: string) {
  const said = phrase(line)
  return FIELDS.filter((f) => f.labels.some((label) => said.includes(phrase(label))))
}

const DAY = 86_400_000
/** Days since 1970-01-01 UTC. The year is taken as given: year 27 is the year 27, not 1927. */
export const toDay = (y: number, m: number, d: number) => Math.round(new Date(0).setUTCFullYear(y, m, d) / DAY)

/** Project dates fall in these years. A date outside them is a typo or a different calendar, and is not read. */
const YEARS = [1990, 2100]

/** The day, or null when the calendar has no such day ("Feb 30") or the year is outside the range. */
function day(y: number, m: number, d: number) {
  const dt = new Date(toDay(y, m, d) * DAY)
  return y >= YEARS[0] && y <= YEARS[1] && dt.getUTCMonth() === m && dt.getUTCDate() === d ? toDay(y, m, d) : null
}

/**
 * The number the digits give, or null when a JavaScript number cannot hold it exactly, to the cent for money.
 * Past that point two different numbers come out equal, so the line is not read.
 */
function amount(digits: string, cents?: string) {
  const whole = digits.replace(/,/g, '')
  const value = Number(whole + (cents ?? ''))
  if (cents === undefined) return Number.isSafeInteger(value) ? value : null
  const inCents = Number(whole + cents.slice(1))
  return Number.isSafeInteger(inCents) && Math.round(value * 100) === inCents ? value : null
}

/** The value the text gives for a field of this kind, or null when the text is not exactly that kind's format. */
function valueOf(kind: Kind, text: string): number | string | null {
  let m: RegExpMatchArray | null
  if (kind === 'money') return (m = text.match(MONEY)) ? (m[1] ? amount(m[1], m[2] ?? '.00') : amount(m[3], m[4] ?? '.00')) : null
  if (kind === 'count') return (m = text.match(COUNT)) ? amount(m[1]) : null
  if (kind === 'owner') return PERSON.test(text) && !NOT_A_NAME.has(text.toLowerCase()) ? text : null
  if ((m = text.match(WORD_DATE))) return day(Number(m[3]), MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()), Number(m[2]))
  return (m = text.match(ISO_DATE)) ? day(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** One line as a fact, or null when its label is not a listed field or its value is not in the field's format. */
function strict(line: string, offset: number): Fact | null {
  const m = line.match(LINE)
  const field = m && fieldFor(m[2])
  const value = m && field ? valueOf(field.kind, m[4]) : null
  if (!m || !field || value === null) return null
  const start = offset + m[1].length + m[2].length + m[3].length
  return { field, value, quote: m[4], start, end: start + m[4].length, line, repeats: [], ambiguous: false }
}

/** The same number or day, or the same name whatever its case, spacing and accent encoding. A number never equals a name. */
export function sameValue(x: Mention['value'], y: Mention['value']) {
  const name = (v: string) => v.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
  return typeof x === 'string' && typeof y === 'string' ? name(x) === name(y) : x === y
}

/** Where a line sits in the document, without the space around it. */
function span(line: string, offset: number) {
  const start = offset + line.length - line.trimStart().length
  return { start, end: start + line.trim().length, line: line.trim() }
}

export function read(text: string): Reading {
  /** One fact per field. A field the page gives again is added to the first as a repeat. */
  const fields = new Map<Field, Fact>()
  const unread: Unread[] = []
  const dated: Unread[] = []
  let offset = 0
  for (const line of text.split('\n')) {
    const fact = strict(line, offset)
    const first = fact && fields.get(fact.field)
    if (fact?.field.role === 'page date') dated.push({ ...span(line, offset), about: [] })
    if (first) {
      first.repeats.push(fact)
      first.ambiguous ||= !sameValue(first.value, fact.value)
    } else if (fact) fields.set(fact.field, fact)
    else {
      const about = namedIn(line)
      if (about.length || /\d/.test(line)) unread.push({ ...span(line, offset), about })
    }
    offset += line.length + 1
  }
  // The page's own date is not a fact. A page that dates itself two ways, or in a line that was not read,
  // has no date of its own, and the lines that tried are shown as not read.
  const docDate = [...fields.values()].find((f) => f.field.role === 'page date') ?? null
  if (docDate) fields.delete(docDate.field)
  const unsure = docDate && (docDate.ambiguous || unread.some((u) => u.about.includes(docDate.field)))
  if (unsure) unread.push(...dated)
  return { facts: [...fields.values()], docDate: unsure ? null : docDate, unread: unread.sort((p, q) => p.start - q.start) }
}

/** Counts in one of Zenothis's published sentences: every "N things" that ends at a comma, "and", "from" or the end. */
export function tally(text: string) {
  const items = [...text.matchAll(/\b(\d+) ([a-z]+(?: [a-z]+)?)(?=,| and | from |\.?$)/g)].map((m) => ({
    value: Number(m[1]),
    quote: m[0],
    start: m.index,
    tokens: tokenize(m[2]),
  }))
  return { items, total: items.reduce((sum, item) => sum + item.value, 0) }
}
