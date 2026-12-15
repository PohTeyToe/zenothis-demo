// The plan: what the project looks like once every disagreement has a winner.
// A rule proposes; a person's decision always beats the rule.

import type { Fact, Reading } from './read'
import type { Row, Side } from './pair'

/** Which page to propose from for rows nobody has decided yet. */
export type Rule = Side
export type Decisions = Record<string, Side>

export interface Line {
  row: Row
  /** Which page the plan takes this value from. */
  side: Side
  fact: Fact
  /** True once a person has confirmed it (or when there was nothing to decide). */
  settled: boolean
}

/**
 * computed: the sum of the amounts read.
 * matches-total: the same, and the page's own stated total agrees.
 * stated: no line items, only a stated total.
 * unverified: the sum is withheld, but an amount is unverified and left out, the stated total differs, or the sum is too
 *   large to hold to the cent.
 */
export type BudgetStatus = 'computed' | 'matches-total' | 'stated' | 'unverified'

export interface Plan {
  lines: Line[]
  budget: number
  /** Rows with no value to trust. They are in no line, no total and no date until the page is edited. */
  unverified: Row[]
  /** The cost fields. Only these add into the budget. */
  budgetLines: Line[]
  totalLine: Line | null
  budgetStatus: BudgetStatus
  /** False when the sum is too large to hold to the cent. The budget is then unverified for that reason. */
  budgetExact: boolean
  /** Latest date in the plan, in days since 1970-01-01 UTC. */
  finish: number | null
  finishLine: Line | null
  open: number
  conflicts: number
}

/** The page with the later written date, or null when either page does not give one. */
export function newerSide(a: Reading, b: Reading): Side | null {
  if (!a.docDate || !b.docDate || a.docDate.value === b.docDate.value) return null
  return (a.docDate.value as number) > (b.docDate.value as number) ? 'a' : 'b'
}

export function buildPlan(rows: Row[], rule: Rule, decisions: Decisions): Plan {
  const unverified = rows.filter((row) => row.status === 'unverified')
  const lines: Line[] = rows.filter((row) => row.status !== 'unverified').map((row) => {
    if (row.status !== 'conflict') {
      const side: Side = row.a ? 'a' : 'b'
      return { row, side, fact: (row.a ?? row.b)!, settled: true }
    }
    const decided = decisions[row.key]
    const side = decided ?? rule
    return { row, side, fact: (side === 'a' ? row.a : row.b)!, settled: Boolean(decided) }
  })

  const budgetLines = lines.filter((l) => l.fact.field.role === 'cost')
  const totalLine = lines.find((l) => l.fact.field.role === 'total') ?? null
  // Added in whole cents, so $0.10 and $0.20 make $0.30.
  const cents = budgetLines.reduce((sum, l) => sum + Math.round((l.fact.value as number) * 100), 0)
  const sum = cents / 100
  // Each amount read is exact to the cent. Their sum can still be too large to be: it would then equal a total a cent off.
  const exact = Number.isSafeInteger(cents) && Math.round(sum * 100) === cents
  const stated = totalLine ? (totalLine.fact.value as number) : null

  let budget = sum
  let budgetStatus: BudgetStatus = 'computed'
  if (!budgetLines.length && stated !== null) {
    budget = stated
    budgetStatus = 'stated'
  } else if (stated !== null) budgetStatus = stated === sum ? 'matches-total' : 'unverified'
  if (!exact || unverified.some((row) => row.kind === 'money')) budgetStatus = 'unverified'

  const dated = lines.filter((l) => l.row.kind === 'date')
  const finishLine = dated.reduce<Line | null>(
    (latest, l) => (!latest || (l.fact.value as number) > (latest.fact.value as number) ? l : latest),
    null,
  )
  const conflicts = lines.filter((l) => l.row.status === 'conflict')
  return {
    lines,
    budget,
    unverified,
    budgetLines,
    totalLine,
    budgetStatus,
    budgetExact: exact,
    finish: finishLine ? (finishLine.fact.value as number) : null,
    finishLine,
    open: conflicts.filter((l) => !l.settled).length,
    conflicts: conflicts.length,
  }
}

/** How far apart the two pages are if you believe one of them all the way. */
export function swing(rows: Row[]) {
  const a = buildPlan(rows, 'a', {})
  const b = buildPlan(rows, 'b', {})
  return {
    dollars: a.budgetStatus === 'unverified' || b.budgetStatus === 'unverified' ? 0 : Math.abs(Math.round((a.budget - b.budget) * 100)) / 100,
    days: a.finish !== null && b.finish !== null ? Math.abs(a.finish - b.finish) : 0,
    a,
    b,
  }
}
