// The fixed field list. Written before the code.
//
// The reader no longer trusts a label as a field name. It knows one short list of fields, each with its
// label and a few exact synonyms. A line is read only when its whole label is one of those. Any other
// label is not read. A not-read line that names a field leaves that field unverified on both pages:
// no value passes the check and it is in no total until the page is edited.
// T1 to T3 are the findings of the fourth claims check; the rest pin the design.

import { describe, expect, it } from 'vitest'
import { read, toDay } from './read'
import { pair, whyUnverified, type Row } from './pair'
import { buildPlan, swing } from './plan'
import { checkField, checkQuote } from './check'
import { FIELDS } from './fields'
import { buildModel } from '../model'
import { fmtMoney, fmtValue } from '../ui/bits'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'

const rowsFor = (a: string, b = '') => pair(read(a), read(b))
const planFor = (a: string, b = '') => buildPlan(rowsFor(a, b), 'a', {})
const row = (rows: Row[], label: string) => rows.find((r) => r.label === label)!
const notRead = (text: string) => read(text).unread.map((u) => u.line)

describe('the three findings of the fourth claims check', () => {
  it('T1 a not-read line about a field leaves it unverified on both pages, with the reason beside it', () => {
    const a = 'Testing: $22,000'
    const b = 'Testing: about $30,000'
    const rows = rowsFor(a, b)
    const testing = row(rows, 'Testing')
    expect(testing.status).toBe('unverified')
    expect(whyUnverified(testing)).toMatch(/not read/)
    for (const value of [22_000, 30_000]) expect(checkField(testing, value).verdict, String(value)).toBe('unverified')
    expect(checkField(testing, 22_000).evidence.map((e) => [e.side, e.line, e.agrees])).toEqual([
      ['a', 'Testing: $22,000', true],
      ['b', 'Testing: about $30,000', false],
    ])
    // Quoting either line word for word is not a pass: the other line is shown against it.
    expect(checkQuote(a, { a, b }, rows).verdict).toBe('disputed')
    expect(checkQuote(b, { a, b }, rows).verdict).toBe('disputed')
    // It is in no line and no total until the page is edited.
    const plan = buildPlan(rows, 'a', {})
    expect([plan.budget, plan.budgetStatus, plan.lines.length]).toEqual([0, 'unverified', 0])
    expect(plan.unverified.map((r) => r.label)).toEqual(['Testing'])
    const edited = rowsFor(a, 'Testing: $22,000')
    expect(checkField(row(edited, 'Testing'), 22_000).verdict).toBe('supported')
  })

  it('T1 the not-read line can be prose, on the same page, and about an owner or a date', () => {
    for (const [a, b, label] of [
      ['Testing: $22,000\nTesting is now $30,000', '', 'Testing'],
      ['Testing: $22,000', 'Testing was $30,000 last year', 'Testing'],
      ['Owner: Priya Nair', 'Marco Diaz is the owner now', 'Owner'],
      ['Go-live: May 17, 2027', 'Go-live: before May 31, 2027', 'Go-live'],
      ['Clinics: 14', 'Two more clinics joined', 'Clinics'],
    ]) {
      const rows = rowsFor(a, b)
      expect(row(rows, label).status, a + ' / ' + b).toBe('unverified')
      expect(checkField(row(rows, label), row(rows, label).a!.value).verdict, a).toBe('unverified')
      expect(buildPlan(rows, 'a', {}).lines, a).toEqual([])
    }
  })

  it('T2 a label with a word added is not that field: its amount is never added to the budget', () => {
    for (const extra of ['Included testing: $20,000', "Last year's testing: $22,000", 'Testing (est.): $22,000', 'Testing contingency: $5,000']) {
      const text = `Build: $100,000\n${extra}`
      expect(read(text).facts.map((f) => f.field.name), extra).toEqual(['Build'])
      expect(notRead(text), extra).toEqual([extra])
      const plan = planFor(text)
      expect(plan.budget, extra).toBe(100_000)
      expect(plan.budgetLines.map((l) => l.row.label), extra).toEqual(['Build'])
      // The line names Testing, so the total says it left something out.
      expect(plan.unverified.map((r) => r.label), extra).toEqual(['Testing'])
      expect(plan.budgetStatus, extra).toBe('unverified')
    }
  })

  it('T3 cents are shown when an amount has them, and they add up', () => {
    const plan = planFor('Design: $0.49\nBuild: $0.49')
    expect(plan.budget).toBe(0.98)
    expect(plan.budgetLines.map((l) => fmtMoney(l.fact.value as number))).toEqual(['$0.49', '$0.49'])
    expect(fmtMoney(plan.budget)).toBe('$0.98')
    expect(fmtMoney(118_000)).toBe('$118,000')
    expect(fmtMoney(22_000.5)).toBe('$22,000.50')
    // Dimes do not drift: 0.10 + 0.20 is the stated 0.30.
    expect(planFor('Design: $0.10\nBuild: $0.20\nTotal: $0.30').budgetStatus).toBe('matches-total')
    expect(swing(rowsFor('Build: $0.30', 'Build: $0.10')).dollars).toBe(0.2)
  })

  it('T3 the same day in two years is shown with its year', () => {
    const model = buildModel('Go-live: May 17, 2027', 'Go-live: May 17, 2035', 'a', [])
    const { a, b } = row(model.rows, 'Go-live')
    expect(model.years).toBe(true)
    expect([a!.value, b!.value].map((v) => fmtValue('date', v, model.years))).toEqual(['May 17, 2027', 'May 17, 2035'])
    // The sample is all in one year, so it keeps the short form.
    const sample = buildModel(SAMPLE_SOW, SAMPLE_MINUTES, 'a', [])
    expect(sample.years).toBe(false)
    expect(fmtValue('date', toDay(2027, 4, 17), sample.years)).toBe('May 17')
  })
})

describe('the reader knows one fixed list of fields', () => {
  it('the list is short and fixed', () => {
    expect(FIELDS.map((f) => [f.name, f.kind, f.role ?? ''])).toEqual([
      ['Design', 'money', 'cost'],
      ['Build', 'money', 'cost'],
      ['Testing', 'money', 'cost'],
      ['Training', 'money', 'cost'],
      ['Hosting', 'money', 'cost'],
      ['Total', 'money', 'total'],
      ['Kickoff date', 'date', ''],
      ['Go-live', 'date', ''],
      ['Clinics', 'count', ''],
      ['Owner', 'owner', ''],
      ['Lead', 'owner', ''],
      ['Signed', 'date', 'page date'],
    ])
    for (const f of FIELDS) expect(f.labels.length, f.name).toBeLessThanOrEqual(3)
  })

  it('every listed label is read as its field, case aside, and synonyms pair across pages', () => {
    const example = { money: '$5,000', date: 'May 17, 2027', count: '14', owner: 'Priya Nair' }
    for (const f of FIELDS.filter((f) => f.role !== 'page date'))
      for (const label of f.labels) {
        expect(read(`${label.toUpperCase()}: ${example[f.kind]}`).facts.map((x) => x.field), label).toEqual([f])
      }
    expect(rowsFor('Development: $96,000', 'Build: $96,000').map((r) => [r.label, r.status])).toEqual([['Build', 'agree']])
    expect(rowsFor('Go live: May 17, 2027', 'Go-live date: May 31, 2027').map((r) => [r.label, r.status])).toEqual([['Go-live', 'conflict']])
  })

  it('an unlisted label is not read, whatever comes after it', () => {
    for (const line of ['Travel: $5,000', 'Contingency: $9,000', 'Budget: $5,000', 'Phase: 2', 'Review: Mar 3, 2027', 'Clinic: 14', 'Sites: 14']) {
      expect(read(line).facts, line).toEqual([])
      expect(notRead(line), line).toEqual([line])
      const plan = planFor(`Hosting: $1,000\n${line}`)
      expect([plan.budget, plan.lines.length], line).toEqual([1_000, 1])
    }
    // No digit and no listed field on the line: it is left as plain text.
    expect(notRead('Sponsor: Dana Kim\nVendor: Acme')).toEqual([])
  })

  it('a listed label with a qualifier word added is not read, and the field it names is unverified', () => {
    for (const [line, label] of [
      ['Included testing: $20,000', 'Testing'],
      ["Last year's testing: $22,000", 'Testing'],
      ['Previous build: $90,000', 'Build'],
      ['Testing (est.): $22,000', 'Testing'],
      ['Build contingency: $9,000', 'Build'],
      ['No testing: $22,000', 'Testing'],
      ['Former owner: Priya Nair', 'Owner'],
      ['Go-live target: May 17, 2027', 'Go-live'],
      ['Clinics planned: 14', 'Clinics'],
      ['Grand total: $150,000', 'Total'],
    ]) {
      expect(read(line).facts, line).toEqual([])
      const rows = rowsFor(line)
      expect(rows.map((r) => [r.label, r.status, r.a]), line).toEqual([[label, 'unverified', null]])
      expect(rows[0].unread, line).toEqual([{ side: 'a', line }])
    }
  })

  it('a listed label takes only its own kind of value', () => {
    for (const line of ['Testing: 14', 'Testing: May 17, 2027', 'Clinics: $14', 'Go-live: 14', 'Owner: $5,000', 'Total: Priya Nair'])
      expect([read(line).facts, notRead(line)], line).toEqual([[], [line]])
  })

  it('Total is compared with the sum of the cost fields and never added, however often it is stated', () => {
    const costs = 'Build: $60,000\nTesting: $40,000'
    for (const [a, b] of [
      [`${costs}\nTotal: $100,000`, ''],
      [`${costs}\nTotal: $100,000`, 'Total budget: $100,000'],
      [`${costs}\nTotal: $100,000\nTotal: $100,000`, 'Total: $100,000'],
    ]) {
      const plan = planFor(a, b)
      expect([plan.budget, plan.budgetStatus, plan.budgetLines.map((l) => l.row.label)], a + ' / ' + b).toEqual([100_000, 'matches-total', ['Build', 'Testing']])
    }
    expect([planFor(`${costs}\nTotal: $120,000`).budget, planFor(`${costs}\nTotal: $120,000`).budgetStatus]).toEqual([100_000, 'unverified'])
    expect([planFor('Total: $100,000').budget, planFor('Total: $100,000').budgetStatus]).toEqual([100_000, 'stated'])
  })

  it('the sample pages stay inside the list, and their numbers are unchanged', () => {
    for (const text of [SAMPLE_SOW, SAMPLE_MINUTES]) expect(read(text).unread).toEqual([])
    const rows = rowsFor(SAMPLE_SOW, SAMPLE_MINUTES)
    const gap = swing(rows)
    expect([gap.a.budget, gap.b.budget, gap.dollars, gap.days]).toEqual([118_000, 131_500, 13_500, 14])
    expect(rows.map((r) => r.label)).toEqual(['Clinics', 'Go-live', 'Build', 'Testing', 'Owner'])
  })

  it('a page that dates itself in a line that was not read has no page date', () => {
    expect(read('Signed: Jan 12, 2027').docDate?.quote).toBe('Jan 12, 2027')
    expect(read('Signed: Jan 12, 2027\nSigned again: about Jan 30, 2027').docDate).toBeNull()
  })
})
