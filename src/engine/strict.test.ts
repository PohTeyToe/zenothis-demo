// The strict reader. Written before the code.
//
// A value is read only when the whole line is `Label: value` in one fixed format, with nothing else on the
// line but closing punctuation. Any other line that mentions a value is "not read": it is shown, and no
// value from it reaches pairing, the plan, the budget or the check. A field one page gives two different
// values is unverified: it cannot pass a check and stays out of the totals until a person edits the page.
// S1 to S3 are the findings of the third claims check; the rest pin the design. The labels here were moved
// onto the fixed field list after the fourth check (fields.test.ts).

import { describe, expect, it } from 'vitest'
import { read, toDay } from './read'
import { pair } from './pair'
import { buildPlan } from './plan'
import { checkField, checkQuote } from './check'
import { nothingToConfirm } from '../model'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'

const rowsFor = (a: string, b = '') => pair(read(a), read(b))
const planFor = (a: string, b = '') => buildPlan(rowsFor(a, b), 'a', {})
/** What the reader makes of a page: the values it took, and the lines it marked as not read. */
const taken = (text: string) => {
  const { facts, unread } = read(text)
  return { values: facts.map((f) => [f.field.kind, f.value]), unread: unread.map((u) => text.slice(u.start, u.end)) }
}
/** The line is seen, marked, and nothing is taken from it. On both pages it gives no value, and any field it names is unverified. */
const expectNotRead = (line: string) => {
  expect(taken(line), line).toEqual({ values: [], unread: [line] })
  for (const r of rowsFor(line, line)) expect([r.a, r.b, r.status], line).toEqual([null, null, 'unverified'])
  const plan = planFor(`Hosting: $96,000\n${line}`, `Hosting: $96,000\n${line}`)
  expect([plan.budget, plan.finish, plan.lines.length], line).toEqual([96_000, null, 1])
}

describe('the three findings of the third claims check', () => {
  it('S1 a hedged or historical line is not read, so no picked value can pass on it', () => {
    expectNotRead('Go-live: before May 17, 2027')
    expectNotRead('Testing was $22,000 last year')
    // One page plain, the other hedged: the hedged line adds no value, and the field is unverified while it stands.
    const rows = rowsFor('Go-live: May 17, 2027', 'Go-live: before May 17, 2027')
    expect(rows.map((r) => [r.status, r.b])).toEqual([['unverified', null]])
  })

  it('S2 a signed amount is not read as a positive amount, and is not in the budget', () => {
    expectNotRead('Testing: -$22,000')
    const plan = planFor('Build: $96,000\nTesting: -$22,000', 'Build: $96,000\nTesting: -$22,000')
    expect(plan.budgetLines.map((l) => l.row.label)).toEqual(['Build'])
    expect(plan.budget).toBe(96_000)
  })

  it('S3 a field one page gives two values is unverified: no value passes and it stays out of the budget', () => {
    const a = 'Build: $96,000\nTesting: $22,000\nTesting: $30,000'
    const b = 'Build: $96,000\nTesting: $22,000'
    const rows = rowsFor(a, b)
    const testing = rows.filter((r) => r.label === 'Testing')
    expect(testing.map((r) => r.status)).toEqual(['unverified'])
    for (const value of [22_000, 30_000, 52_000]) expect(checkField(testing[0], value).verdict, String(value)).toBe('unverified')
    expect(checkField(testing[0], 22_000).evidence.map((e) => [e.side, e.line, e.agrees])).toEqual([
      ['a', 'Testing: $22,000', true],
      ['a', 'Testing: $30,000', false],
      ['b', 'Testing: $22,000', true],
    ])
    const plan = buildPlan(rows, 'a', {})
    expect(plan.budget).toBe(96_000)
    expect(plan.budgetStatus).toBe('unverified')
    expect(plan.unverified.map((r) => r.label)).toEqual(['Testing'])
    expect(plan.lines.map((l) => l.row.label)).toEqual(['Build'])
    // Quoting one of the two lines word for word is not a pass either: the same page says otherwise.
    expect(checkQuote('Testing: $22,000', { a, b }, rows).verdict).toBe('disputed')
    expect(checkQuote('Testing: $30,000', { a, b }, rows).verdict).toBe('disputed')
  })
})

describe('a line is read only in one of the fixed formats', () => {
  it('reads Label: $N and Label: N dollars, with plain thousands and cents', () => {
    expect(taken('Testing: $22,000').values).toEqual([['money', 22_000]])
    expect(taken('Testing: $22000').values).toEqual([['money', 22_000]])
    expect(taken('Testing: 22,000 dollars').values).toEqual([['money', 22_000]])
    expect(taken('Testing: $22,000.50').values).toEqual([['money', 22_000.5]])
    expect(taken('Testing: $1,234,567').values).toEqual([['money', 1_234_567]])
  })

  it('reads Label: Month D, YYYY and an ISO date, and only real days', () => {
    expect(taken('Go-live: May 17, 2027').values).toEqual([['date', toDay(2027, 4, 17)]])
    expect(taken('Go-live: September 3, 2027').values).toEqual([['date', toDay(2027, 8, 3)]])
    expect(taken('Go-live: 2027-05-17').values).toEqual([['date', toDay(2027, 4, 17)]])
    for (const line of ['Go-live: Feb 30, 2027', 'Go-live: 2027-13-01', 'Go-live: May 17', 'Go-live: 17 May 2027', 'Go-live: May 17th, 2027', 'Go-live: 05/17/2027'])
      expectNotRead(line)
  })

  it('reads Label: N as a count and an owner label with a name as an owner', () => {
    expect(taken('Clinics: 14').values).toEqual([['count', 14]])
    expect(taken('Owner: Priya Nair').values).toEqual([['owner', 'Priya Nair']])
    expect(taken('Lead: Sam Ortiz').values).toEqual([['owner', 'Sam Ortiz']])
    for (const line of ['Scope: 14 clinics', 'Clinics: 14 or more', 'Migration lead: Sam Ortiz', 'Owner: TBD', 'Owner: Priya Nair (acting)', 'Owner: Priya Nair or Marco Diaz', 'Owner: 3'])
      expectNotRead(line)
  })

  it('allows closing punctuation, a list bullet and a two-cell table row, and nothing else', () => {
    expect(taken('Testing: $22,000.').values).toEqual([['money', 22_000]])
    expect(taken('  - Testing: $22,000;').values).toEqual([['money', 22_000]])
    expect(taken('Testing | $22,000').values).toEqual([['money', 22_000]])
    for (const line of ['Testing: $22,000 (approved)', 'Testing: $22,000 CAD', 'Testing: $22k', 'Testing: $22,00', 'Testing: $ 22,000', 'Testing $22,000', 'Build | Phase one | $96,000', 'Note: Testing: $22,000'])
      expectNotRead(line)
  })

  it('keeps the exact span of the value and the whole line it sits on', () => {
    const text = 'Statement of Work\n  Testing: $22,000.\nGo-live: May 17, 2027'
    for (const fact of read(text).facts) expect(text.slice(fact.start, fact.end)).toBe(fact.quote)
    expect(read(text).facts.map((f) => [f.quote, f.field.name, f.line])).toEqual([
      ['$22,000', 'Testing', '  Testing: $22,000.'],
      ['May 17, 2027', 'Go-live', 'Go-live: May 17, 2027'],
    ])
  })
})

describe('a label is one of the listed names, and two pages pair only on the same field', () => {
  it('a label that denies its own value is not read', () => {
    for (const line of ['No testing: $22,000', 'Not testing: $22,000', 'Testing not approved: $22,000', 'Without testing: $22,000', 'Go-live no longer: May 17, 2027', 'No owner: Priya Nair'])
      expectNotRead(line)
  })

  it('a longer label is no fact at all: it is not read, and the plain field is unverified while it stands', () => {
    const rows = rowsFor('Previous build: $90,000\nBuild: $96,000', 'Build: $96,000\nBuild contingency: $9,000')
    expect(rows.map((r) => [r.label, r.status])).toEqual([['Build', 'unverified']])
    expect(rows[0].unread.map((u) => u.line)).toEqual(['Previous build: $90,000', 'Build contingency: $9,000'])
    expect(rowsFor('Former owner: Priya Nair', 'Owner: Marco Diaz').map((r) => [r.label, r.status])).toEqual([['Owner', 'unverified']])
  })

  it('the same listed label pairs whatever its case, and so does a listed synonym', () => {
    expect(rowsFor('clinics: 14', 'CLINICS: 14').map((r) => r.status)).toEqual(['agree'])
    expect(rowsFor('Go live: May 17, 2027', 'Go-live: May 17, 2027').map((r) => r.status)).toEqual(['agree'])
  })
})

describe('qualifiers, signs, ranges and second values are never interpreted', () => {
  it('each loose form is not read, with or without a label in front', () => {
    for (const line of [
      'Testing: about $22,000',
      'Testing: up to $22,000',
      'Testing: $22,000-$30,000',
      'Testing: -$22,000',
      'Testing: ($22,000)',
      'Testing was $22,000 last year',
      'Go-live: by May 17, 2027',
      'Go-live: after May 17, 2027',
      'Go-live: before May 17, 2027',
      'Go-live: May 17 or May 31, 2027',
      'about $22,000',
      'up to $22,000',
      '$22,000-$30,000',
      '-$22,000',
      '($22,000)',
      'by May 17, 2027',
      'after May 17, 2027',
      'May 17 or May 31, 2027',
      'Testing: $22,000 or $30,000',
      'Testing: $22,000 last year',
      'Testing: +$22,000',
      'Testing: approx. $22,000',
      'Testing: $22,000 per month',
      'Testing: not $22,000',
      'No testing costs $22,000',
    ])
      expectNotRead(line)
  })

  it('a not-read line that names no listed field changes nothing; one that names a field takes that field out', () => {
    const plain = planFor(SAMPLE_SOW, SAMPLE_MINUTES)
    const noisy = planFor(SAMPLE_SOW + '\nTravel: up to $5,000', SAMPLE_MINUTES + '\nParking was $30 last year')
    expect([noisy.budget, noisy.finish, noisy.conflicts, noisy.budgetStatus]).toEqual([plain.budget, plain.finish, plain.conflicts, plain.budgetStatus])
    const named = planFor(SAMPLE_SOW + '\nGo-live: after May 17, 2027', SAMPLE_MINUTES + '\nTesting was $30,000 last year')
    expect([named.budget, named.finish, named.budgetStatus, named.unverified.map((r) => r.label)]).toEqual([96_000, null, 'unverified', ['Go-live', 'Testing']])
  })

  it('a line with no digit that names no listed field is left alone, not marked', () => {
    expect(taken('Statement of Work\nKickoff minutes\nMoved past the long weekend.\n\nVendor: Acme').unread).toEqual([])
  })

  it('marks the whole line, without the space around it', () => {
    const text = 'Build: $96,000\n   Testing was $22,000 last year  \nGo-live: May 17, 2027'
    expect(taken(text).unread).toEqual(['Testing was $22,000 last year'])
  })

  it('the sample pages are all in the strict format: nothing on them is unread', () => {
    for (const text of [SAMPLE_SOW, SAMPLE_MINUTES]) expect(read(text).unread).toEqual([])
  })
})

describe('a field given more than once on one page', () => {
  it('the same value twice is fine: one fact, and the budget counts it once', () => {
    const rows = rowsFor('Build: $96,000\nTesting: $22,000\nTesting: $22,000.', 'Testing: $22,000')
    const testing = rows.find((r) => r.label === 'Testing')!
    expect(rows.length).toBe(2)
    expect(testing.status).toBe('agree')
    expect(testing.a!.repeats.map((m) => m.quote)).toEqual(['$22,000'])
    expect(checkField(testing, 22_000).verdict).toBe('supported')
    expect(buildPlan(rows, 'a', {}).budget).toBe(118_000)
  })

  it('different values are unverified, whichever page they are on and whatever the kind', () => {
    for (const [a, b] of [
      ['Testing: $22,000\nTesting: $30,000', 'Testing: $22,000'],
      ['Testing: $22,000', 'Testing: $22,000\nTesting: $30,000'],
      ['Testing: $22,000\nTesting: $30,000', ''],
      ['Go-live: May 17, 2027\nGo-live: May 31, 2027', 'Go-live: May 17, 2027'],
      ['Owner: Priya Nair\nOwner: Marco Diaz', 'Owner: Priya Nair'],
      ['Clinics: 14\nClinics: 16', 'Clinics: 14'],
    ]) {
      const rows = rowsFor(a, b)
      expect(rows.map((r) => r.status), a).toEqual(['unverified'])
      const fact = (rows[0].a ?? rows[0].b)!
      expect(checkField(rows[0], fact.value).verdict, a).toBe('unverified')
      const plan = buildPlan(rows, 'a', {})
      expect([plan.budget, plan.finish, plan.lines.length, plan.conflicts], a).toEqual([0, null, 0, 0])
    }
  })

  it('an unverified amount leaves the budget unverified; an unverified date does not', () => {
    expect(planFor('Build: $96,000\nTesting: $22,000\nTesting: $30,000').budgetStatus).toBe('unverified')
    expect(planFor('Build: $96,000\nGo-live: May 17, 2027\nGo-live: May 31, 2027').budgetStatus).toBe('computed')
  })

  it('an unverified row cannot be confirmed, and the panel does not call the pages agreed', () => {
    const plan = planFor('Testing: $22,000\nTesting: $30,000', 'Testing: $22,000')
    expect(plan.open).toBe(0)
    expect(nothingToConfirm(plan)).not.toMatch(/agree|found yet/i)
  })

  it('editing the page down to one value resolves it', () => {
    const before = planFor(SAMPLE_SOW + '\nTesting: $30,000', SAMPLE_MINUTES)
    expect(before.unverified.map((r) => r.label)).toEqual(['Testing'])
    expect(before.budget).toBe(96_000)
    const after = planFor(SAMPLE_SOW, SAMPLE_MINUTES)
    expect(after.unverified).toEqual([])
    expect(after.budget).toBe(118_000)
  })

  it('a page that dates itself twice with different days has no page date', () => {
    expect(read('Signed: Jan 12, 2027\nGo-live: May 17, 2027').docDate?.quote).toBe('Jan 12, 2027')
    const twice = read('Signed: Jan 12, 2027\nDated: Jan 20, 2027\nGo-live: May 17, 2027')
    expect(twice.docDate).toBeNull()
    expect(twice.facts.map((f) => f.field.name)).toEqual(['Go-live'])
    expect(twice.unread.length).toBe(2)
  })
})
