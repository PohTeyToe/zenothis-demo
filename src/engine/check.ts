// The check: says "in the pages" only on an exact match. It never works out what a sentence means.
// A claim comes in one of two shapes:
//   - words: pass only when they are one whole line of one page, word for word;
//   - a fact picked from the pages, plus a value: pass only when every line that gives the fact gives that value.
// A match another line disputes is disputed. A field with a not-read line about it is unverified. So is everything else.

import { sameValue, type Fact, type Mention } from './read'
import type { Row, Side } from './pair'

export type Verdict = 'supported' | 'disputed' | 'contradicted' | 'unverified'

export interface Evidence {
  side: Side
  /** A line of that page, and the part of it that matters. */
  line: string
  from: number
  to: number
  /** True when this line says what the claim says. */
  agrees: boolean
}

export interface Result {
  verdict: Verdict | 'empty'
  evidence: Evidence[]
}

const SIDES: Side[] = ['a', 'b']
const mentions = (fact: Fact | null): Mention[] => (fact ? [fact, ...fact.repeats] : []) // every line of a page that gives the fact

/** Does the document really contain this fact, at this position, word for word? */
export function quoteHolds(text: string, fact: Fact): boolean {
  return fact.quote.length > 0 && text.slice(fact.start, fact.end) === fact.quote
}

/** Lower case, single spaces, no closing . , ; : ! at the end of a word. Every word and every other mark stays. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.replace(/[.,;:!]+$/, ''))
    .filter(Boolean)
    .join(' ')
}

/** The line a value sits on, with the value marked. In the strict format the value is the end of its line. */
function cite(side: Side, m: Mention, agrees: boolean): Evidence {
  const line = m.line.trim()
  const from = Math.max(0, line.lastIndexOf(m.quote))
  return { side, line, from, to: from + m.quote.length, agrees }
}

const notRead = (u: Row['unread'][number]): Evidence => ({ side: u.side, line: u.line, from: 0, to: u.line.length, agrees: false }) // a line that names a field and was not read

/** Words. They pass only as one whole line of one page. */
export function checkQuote(claim: string, pages: Record<Side, string>, rows: Row[]): Result {
  if (!claim.trim()) return { verdict: 'empty', evidence: [] }
  const wanted = normalise(claim)
  // Punctuation alone has no words to find, and must not match an empty line.
  if (!wanted) return { verdict: 'unverified', evidence: [] }
  const evidence: Evidence[] = []
  const add = (e: Evidence) => evidence.some((x) => x.side === e.side && x.line === e.line && x.agrees === e.agrees) || evidence.push(e)
  for (const side of SIDES) {
    for (const raw of pages[side].split('\n')) {
      const line = raw.trim()
      if (normalise(line) !== wanted) continue
      add({ side, line, from: 0, to: line.length, agrees: true })
      // The line is on this page. If it gives or names a field, every other line about that field that says anything else counts against it.
      for (const row of rows) {
        const here = mentions(row[side]).find((m) => m.line.trim() === line)
        if (!here && !row.unread.some((u) => u.side === side && u.line === line)) continue
        for (const s of SIDES) for (const m of mentions(row[s])) if (!here || !sameValue(m.value, here.value)) add(cite(s, m, false))
        for (const u of row.unread) if (normalise(u.line) !== wanted) add(notRead(u))
      }
    }
  }
  if (!evidence.length) return { verdict: 'unverified', evidence }
  return { verdict: evidence.every((e) => e.agrees) ? 'supported' : 'disputed', evidence }
}

/** A fact the reader found, and the value claimed for it. Equal means equal: the same number, day or name. */
export function checkField(row: Row, value: number | string | null): Result {
  if (value === null || Number.isNaN(value) || (typeof value === 'string' && !value.trim())) return { verdict: 'empty', evidence: [] }
  const evidence = [...SIDES.flatMap((side) => mentions(row[side]).map((m) => cite(side, m, sameValue(m.value, value)))), ...row.unread.map(notRead)]
  // A page gives the field two values, or names it in a line that was not read. No value can be claimed for it.
  if (row.status === 'unverified') return { verdict: 'unverified', evidence }
  const agreeing = evidence.filter((e) => e.agrees).length
  return { verdict: agreeing === evidence.length ? 'supported' : agreeing ? 'disputed' : 'contradicted', evidence }
}
