// The record: every confirmation is one entry that never changes afterwards.
// It holds the exact evidence the person saw. If either page is edited so that
// evidence no longer matches, the approval stops counting and the plan asks again.

import type { Row, Side } from './pair'
import { sameValue, type Fact } from './read'
import type { Decisions } from './plan'

export interface Snapshot {
  /** What the page was called when the decision was made. A page replaced later does not rename it. */
  readonly doc: string
  readonly quote: string
  readonly value: number | string
  /** The whole line as it read when the decision was made. */
  readonly line: string
  readonly start: number
  readonly end: number
}

export interface Entry {
  readonly id: number
  readonly key: string
  readonly label: string
  readonly kind: Row['kind']
  /** The page whose value was kept. */
  readonly side: Side
  readonly kept: Snapshot
  readonly passed: Snapshot
  /** When it was confirmed, in milliseconds. Set once. */
  readonly at: number
  readonly withdrawnAt?: number
  /** Set the first time a page edit moves the evidence. From then on the entry is history only. */
  readonly changedAt?: number
}

/**
 * current: the pages still say what was approved, and no later entry covers the same item.
 * changed: a page was edited after the approval. The entry stays as a record, the decision reopens.
 * replaced: a later confirmation covers the same item.
 * withdrawn: the person undid it.
 */
export type EntryState = 'current' | 'changed' | 'replaced' | 'withdrawn'

const snapshot = (fact: Fact, doc: string): Snapshot =>
  Object.freeze({ doc, quote: fact.quote, value: fact.value, line: fact.line.trim(), start: fact.start, end: fact.end })

/** Record a person's choice for one disagreement, with the evidence in front of them at that moment: each page's name and line. */
export function sign(row: Row, side: Side, at: number, id: number, docs: Record<Side, string>): Entry {
  if (row.status !== 'conflict' || !row.a || !row.b) throw new Error('nothing to decide on this row')
  const other: Side = side === 'a' ? 'b' : 'a'
  const [kept, passed] = [snapshot(row[side]!, docs[side]), snapshot(row[other]!, docs[other])]
  return Object.freeze({ id, key: row.key, label: row.label, kind: row.kind, side, kept, passed, at })
}

export const withdraw = (entry: Entry, at: number): Entry => Object.freeze({ ...entry, withdrawnAt: at })

/** The value, its exact words and the whole line around it all have to read as they did. */
const still = (now: Fact | null, then: Snapshot) =>
  now !== null && now.quote === then.quote && now.line.trim() === then.line && sameValue(now.value, then.value)

export function entryState(entry: Entry, entries: readonly Entry[], rows: Row[]): EntryState {
  if (entry.withdrawnAt !== undefined) return 'withdrawn'
  if (entry.changedAt !== undefined) return 'changed'
  const row = rows.find((r) => r.key === entry.key)
  const other: Side = entry.side === 'a' ? 'b' : 'a'
  const holds = row?.status === 'conflict' && still(row[entry.side], entry.kept) && still(row[other], entry.passed)
  if (!holds) return 'changed'
  return entries.some((e) => e.key === entry.key && e.id > entry.id) ? 'replaced' : 'current'
}

/**
 * Run after every page edit. An approval whose evidence has moved is stamped as changed for good,
 * so typing the old value back does not quietly bring it back.
 */
export function reconcile(entries: readonly Entry[], rows: Row[], at: number): Entry[] {
  return entries.map((entry) =>
    entry.changedAt === undefined && entryState(entry, entries, rows) === 'changed' ? Object.freeze({ ...entry, changedAt: at }) : entry,
  )
}

/** The decisions that still stand. Anything whose evidence moved is left out, so the plan reopens it. */
export function decisionsFrom(entries: readonly Entry[], rows: Row[]): Decisions {
  const out: Decisions = {}
  for (const entry of entries) if (entryState(entry, entries, rows) === 'current') out[entry.key] = entry.side
  return out
}
