// One place that turns the two page texts and the record of approvals into everything the screen shows.

import { read, type Fact, type Unread } from './engine/read'
import { pair, type Row, type Side } from './engine/pair'
import { buildPlan, newerSide, swing, type BudgetStatus, type Plan, type Rule } from './engine/plan'
import { quoteHolds } from './engine/check'
import { decisionsFrom, entryState, type Entry, type EntryState } from './engine/ledger'

export interface Model {
  a: string
  b: string
  rows: Row[]
  plan: Plan
  swing: ReturnType<typeof swing>
  /** The page written later, when both pages say when they were written. */
  newer: { side: Side; days: number } | null
  /** What to call each page, read from its first line. */
  names: Record<Side, string>
  /** The date each page gives for itself, when it gives one. */
  meta: Record<Side, Fact | null>
  /** Lines the reader saw and did not take. Shown, never used. */
  unread: Record<Side, Unread[]>
  /** The same lines in page order. While there is one, agreement and totals cover the read fields only. */
  notRead: { side: Side; line: string }[]
  /** What the budget can say for itself: its status, or "read-only" when a line was not read. Unverified already says more. */
  budgetScope: BudgetStatus | 'read-only'
  /** True when the dates on screen are not all in one year. They are then printed with their year. */
  years: boolean
  /** Every value the reader took, and how many of them are still where it said they were. */
  found: number
  held: number
  entries: readonly Entry[]
  states: Map<number, EntryState>
}

function pageName(text: string, fallback: string) {
  const first = text.split('\n').find((l) => l.trim())?.trim() ?? ''
  if (/statement of work|\bsow\b/i.test(first)) return 'SOW'
  if (/minutes/i.test(first)) return 'minutes'
  return first && first.length <= 18 ? first : fallback
}

/**
 * What the plan panel says when no line needs a decision. "Agree" is said only when every fact is on both pages,
 * and only about the fields read when some line was not.
 */
export function nothingToConfirm({ lines, unverified }: Pick<Plan, 'lines' | 'unverified'>, notRead = 0): string {
  if (unverified.length) return 'Nothing to confirm until the unverified fields are settled.'
  if (!lines.length) return 'No amounts, dates, counts or owners found yet. Try typing "Go-live: May 17, 2027".'
  const agreeing = lines.filter((l) => l.row.status === 'agree').length
  if (agreeing === lines.length)
    return notRead ? `Agree on every field read · ${notRead} ${notRead === 1 ? 'line' : 'lines'} not read` : 'The pages agree. Nothing to confirm.'
  return agreeing ? 'Nothing disagrees, but not every fact is on both pages.' : 'No facts matched between the pages.'
}

const TOTAL_NOTE = {
  computed: '',
  'matches-total': 'matches the total the page states',
  stated: 'as the page states it',
  unverified: 'unverified: an amount is left out, or the stated total differs',
  'read-only': 'read fields only: a line was not read',
} as const

/** The words beside the budget total: why it is what it is. A sum too large to hold to the cent says so. */
export const totalNote = ({ plan, budgetScope }: Pick<Model, 'plan' | 'budgetScope'>): string =>
  plan.budgetExact ? TOTAL_NOTE[budgetScope] : 'unverified: too large to add up to the cent'

/**
 * What the cost section says when no date or amount needs a decision. The plan is "the only reading" only when
 * every field was read and verified; otherwise the sentence names what was left out.
 */
export function undisputed({ unverified }: Pick<Plan, 'unverified'>, notRead = 0): string {
  if (!unverified.length && !notRead) return 'No date or amount is in dispute, so the plan below is the only reading.'
  const fields = unverified.map((r) => r.label)
  const left = [
    fields.length ? `${fields.join(' and ')} ${fields.length === 1 ? 'is' : 'are'} unverified` : '',
    notRead ? `${notRead} ${notRead === 1 ? 'line was' : 'lines were'} not read` : '',
  ]
  return `No date or amount that was read is in dispute, but the plan below is not the only reading: ${left.filter(Boolean).join(' and ')}.`
}

export const rowsOf = (a: string, b: string) => pair(read(a), read(b))

const yearOf = (day: number) => new Date(day * 86_400_000).getUTCFullYear()
/** May 17, 2027 and May 17, 2035 must never both print as "May 17". Every date a page or the record holds is checked. */
function spanYears(rows: Row[], entries: readonly Entry[]) {
  const onPages = rows.filter((r) => r.kind === 'date').flatMap((r) => [r.a, r.b].flatMap((f) => (f ? [f, ...f.repeats] : [])))
  const inRecord = entries.filter((e) => e.kind === 'date').flatMap((e) => [e.kept, e.passed])
  return new Set([...onPages, ...inRecord].map((m) => yearOf(m.value as number))).size > 1
}

export function buildModel(a: string, b: string, rule: Rule, entries: readonly Entry[]): Model {
  const ra = read(a)
  const rb = read(b)
  const rows = pair(ra, rb)
  const newer = newerSide(ra, rb)
  const all: [string, Fact][] = [...ra.facts.map((f): [string, Fact] => [a, f]), ...rb.facts.map((f): [string, Fact] => [b, f])]
  let nameA = pageName(a, 'first page')
  let nameB = pageName(b, 'second page')
  if (nameA === nameB) [nameA, nameB] = ['first page', 'second page']
  const plan = buildPlan(rows, rule, decisionsFrom(entries, rows))
  const notRead = ([['a', ra], ['b', rb]] as const).flatMap(([side, page]) => page.unread.map((u) => ({ side, line: u.line })))
  return {
    a,
    b,
    rows,
    plan,
    swing: swing(rows),
    newer: newer ? { side: newer, days: Math.abs((ra.docDate!.value as number) - (rb.docDate!.value as number)) } : null,
    names: { a: nameA, b: nameB },
    meta: { a: ra.docDate, b: rb.docDate },
    unread: { a: ra.unread, b: rb.unread },
    notRead,
    budgetScope: notRead.length && plan.budgetStatus !== 'unverified' ? 'read-only' : plan.budgetStatus,
    years: spanYears(rows, entries),
    found: all.length,
    held: all.filter(([text, fact]) => quoteHolds(text, fact)).length,
    entries,
    states: new Map(entries.map((e) => [e.id, entryState(e, entries, rows)])),
  }
}
