// Pairing: one row per field of the list that either page names. Both pages' lines for a field are
// the same fact because they are the same listed field, never because their labels look alike.
// A field that a not-read line names, on either page, is unverified: there is no value to trust.

import { sameValue, type Fact, type Reading } from './read'
import type { Kind } from './fields'

export type Side = 'a' | 'b'
const SIDES: Side[] = ['a', 'b']
/** unverified: a page gives the field two values, or a line that names it was not read. */
export type Status = 'agree' | 'conflict' | 'only-a' | 'only-b' | 'unverified'

export interface Row {
  /** The field's name. */
  key: string
  kind: Kind
  label: string
  a: Fact | null
  b: Fact | null
  /** Lines of either page that name this field and were not read. */
  unread: { side: Side; line: string }[]
  status: Status
}

const statusOf = (a: Fact | null, b: Fact | null, unread: boolean): Status =>
  unread || a?.ambiguous || b?.ambiguous ? 'unverified' : !b ? 'only-a' : !a ? 'only-b' : sameValue(a.value, b.value) ? 'agree' : 'conflict'

/** Why a row is unverified, in words for the page. */
export const whyUnverified = (row: Row) => (row.unread.length ? 'a line that names it was not read' : 'one page gives it two values')

export function pair(a: Reading, b: Reading): Row[] {
  const pages = { a, b }
  const named = [...a.facts, ...b.facts].map((f) => f.field).concat([...a.unread, ...b.unread].flatMap((u) => u.about))
  return [...new Set(named)]
    .filter((field) => field.role !== 'page date')
    .map((field) => {
      const [fa, fb] = SIDES.map((side) => pages[side].facts.find((f) => f.field === field) ?? null)
      const unread = SIDES.flatMap((side) => pages[side].unread.filter((u) => u.about.includes(field)).map((u) => ({ side, line: u.line })))
      return { key: field.name, kind: field.kind, label: field.name, a: fa, b: fb, unread, status: statusOf(fa, fb, unread.length > 0) }
    })
}
