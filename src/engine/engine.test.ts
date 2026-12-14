import { describe, expect, it } from 'vitest'
import { read, tally, toDay } from './read'
import { pair } from './pair'
import { buildPlan, newerSide, swing } from './plan'
import { quoteHolds } from './check'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'
import { ontarioHolidays } from '../ui/Cost'

const rowsFor = (a: string, b: string) => pair(read(a), read(b))

describe('read', () => {
  it('keeps the exact span of every value it finds', () => {
    for (const text of [SAMPLE_SOW, SAMPLE_MINUTES]) {
      const { facts, docDate } = read(text)
      expect(facts.length).toBeGreaterThan(4)
      for (const fact of [...facts, docDate!]) expect(quoteHolds(text, fact)).toBe(true)
    }
  })

  it('reads money, dates, counts and owners', () => {
    const { facts, docDate } = read('Signed: 2027-01-02\nBuild: $1,200,000\nGo-live: June 3, 2027\nClinics: 14\nLead: Sam Ortiz')
    expect(docDate?.value).toBe(toDay(2027, 0, 2))
    expect(facts.map((f) => [f.field.kind, f.value])).toEqual([
      ['money', 1_200_000],
      ['date', toDay(2027, 5, 3)],
      ['count', 14],
      ['owner', 'Sam Ortiz'],
    ])
  })

  it('does not read the looser ways documents write amounts', () => {
    for (const text of ['Build: $96k', 'Build: CAD 96,000', 'Build will cost 96,000 dollars', 'Build: $1.2 million', 'Build | Phase one | $96,000']) {
      const { facts, unread } = read(text)
      expect([facts, unread.length], text).toEqual([[], 1])
    }
  })

  it('reads an owner only as a listed label followed by a name', () => {
    const owner = (text: string) => read(text).facts.filter((f) => f.field.kind === 'owner').map((f) => [f.value, f.field.name])
    expect(owner('Project lead: Priya Nair')).toEqual([['Priya Nair', 'Lead']])
    expect(owner('Owner: Dana Kim')).toEqual([['Dana Kim', 'Owner']])
    for (const text of ['Marco Diaz is now migration lead.', 'Next step agreed. Owner: Dana Kim', 'Lead: TBD', 'Migration lead: Priya Nair', 'QA lead: Sam Ortiz'])
      expect(owner(text), text).toEqual([])
  })

  it('never borrows a year from elsewhere on the page', () => {
    const { facts, unread } = read('Held: Jan 20, 2027\nGo-live: May 31')
    expect([facts, unread.length]).toEqual([[], 1])
  })

  it('names a value by its listed field, whichever of its labels the page used', () => {
    const { facts } = read('Held: Jan 20, 2027\nGo live: May 31, 2027\n- Development: $16,000\n- Data migration: $16,000')
    expect(facts.map((f) => f.field.name)).toEqual(['Go-live', 'Build'])
  })

  it('counts one-word and two-word things in a sentence', () => {
    const { items } = tally('Extracted 3 risks, 1 assumption, 14 action items, and 15 budget lines.')
    expect(items.map((i) => [i.value, i.quote])).toEqual([
      [3, '3 risks'],
      [1, '1 assumption'],
      [14, '14 action items'],
      [15, '15 budget lines'],
    ])
  })

  it('does not invent dates or counts from words', () => {
    expect(read('Two clinics joined in December. We may ship. Feb 30 is not a day. Phase 2 starts soon.').facts).toEqual([])
  })

  it('does not read section numbers or years as quantities', () => {
    expect(read('Section 4.2 Deliverables\nThe 2027 budget covers 3 sites').facts).toEqual([])
  })

  it('takes nothing from a line that denies one value and gives another', () => {
    const text = 'Build is not $96,000 but $109,500'
    expect(read(text)).toMatchObject({ facts: [], docDate: null, unread: [{ start: 0, end: text.length, line: text }] })
  })

  it('adds up a list of counts', () => {
    expect(tally('3 risks, 1 assumption and 4 budget entries').total).toBe(8)
  })
})

describe('pair', () => {
  const rows = rowsFor(SAMPLE_SOW, SAMPLE_MINUTES)
  const byLabel = (label: string) => rows.find((r) => r.label === label)!

  it('finds the four disagreements in the sample pages', () => {
    expect(rows.filter((r) => r.status === 'conflict').map((r) => r.label).sort()).toEqual(['Build', 'Clinics', 'Go-live', 'Owner'])
  })

  it('sees agreement when both pages give the same value', () => {
    expect(byLabel('Testing').status).toBe('agree')
  })

  it('keeps what only one page says, without guessing a partner', () => {
    const lonely = rowsFor('Build: $96,000\nTraining: $4,000', 'Build: $96,000')
    expect(lonely.find((r) => r.label === 'Training')!.status).toBe('only-a')
  })

  it('never pairs values of different kinds', () => {
    for (const r of rows) if (r.a && r.b) expect(r.a.field).toBe(r.b.field)
  })
})

describe('plan', () => {
  const a = read(SAMPLE_SOW)
  const b = read(SAMPLE_MINUTES)
  const rows = pair(a, b)

  it('adds up the budget from whichever page wins', () => {
    expect(buildPlan(rows, 'a', {}).budget).toBe(118_000)
    expect(buildPlan(rows, 'b', {}).budget).toBe(131_500)
  })

  it('lets a person overrule the rule, one line at a time', () => {
    const build = rows.find((r) => r.label === 'Build')!
    const plan = buildPlan(rows, 'a', { [build.key]: 'b' })
    expect(plan.budget).toBe(131_500)
    expect(plan.finish).toBe(toDay(2027, 4, 17))
    expect(plan.open).toBe(3)
  })

  it('knows which page is newer only when both pages give a date', () => {
    expect(newerSide(a, b)).toBe('b')
    expect(newerSide(b, a)).toBe('a')
    expect(newerSide(read('Go-live: May 17, 2027'), b)).toBeNull()
  })

  it('takes nothing from a line with a second amount, a bracket or a tacked-on clause', () => {
    for (const text of [
      'Build: $96,000 (was $90,000)',
      'Build: $100,000 including $20,000 testing',
      'Build: $100,000 with $20,000 for testing',
      'Testing: $20,000 (included in build)',
      'Design $32,000, build $96,000',
    ]) {
      // Nothing is added from the line, and because it names a cost field the total says something was left out.
      const plan = buildPlan(rowsFor(`Hosting: $1,000\n${text}`, ''), 'a', {})
      expect([plan.budget, plan.budgetStatus, read(text).unread.length], text).toEqual([1_000, 'unverified', 1])
    }
  })

  it('measures how far apart the two pages are', () => {
    const s = swing(rows)
    expect(s.dollars).toBe(13_500)
    expect(s.days).toBe(14)
  })
})

describe('quoteHolds', () => {
  it('fails when the text under a span has changed', () => {
    const fact = read(SAMPLE_SOW).facts[0]
    expect(quoteHolds(SAMPLE_SOW.replace('Clinics: 14', 'Clinics: 19'), fact)).toBe(false)
  })
})

describe('holidays', () => {
  it("works out Ontario's public holidays from the year", () => {
    const named = (year: number) => Object.fromEntries([...ontarioHolidays(year)].map(([day, name]) => [name, day]))
    expect(named(2027)['Victoria Day']).toBe(toDay(2027, 4, 24))
    expect(named(2027)['Good Friday']).toBe(toDay(2027, 2, 26))
    expect(named(2026)['Good Friday']).toBe(toDay(2026, 3, 3))
    expect(named(2027)['Family Day']).toBe(toDay(2027, 1, 15))
    expect(named(2027)['Labour Day']).toBe(toDay(2027, 8, 6))
    expect(named(2027)['Thanksgiving']).toBe(toDay(2027, 9, 11))
    expect(ontarioHolidays(2027).size).toBe(9)
  })
})
