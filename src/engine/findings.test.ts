// One test per finding from the claims check of version 1. Each was written before its fix.
// The rule behind most of them: a check passes only when it positively verified the thing.

import { describe, expect, it } from 'vitest'
import { read, tally, toDay } from './read'
import { pair } from './pair'
import { buildPlan } from './plan'
import { checkQuote } from './check'
import { decisionsFrom, entryState, reconcile, sign } from './ledger'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'
import { pageNote, type Page } from '../pages'
import { PIPELINE, numberWord, partsTitle } from '../pipeline'
import { CAPTURE, QUOTES, THEIR_IMAGES } from '../sources'

const check = (claim: string) => checkQuote(claim, { a: SAMPLE_SOW, b: SAMPLE_MINUTES }, pair(read(SAMPLE_SOW), read(SAMPLE_MINUTES))).verdict
const planFor = (a: string, b = '') => buildPlan(pair(read(a), read(b)), 'a', {})

describe('finding 1: a denied value never passes', () => {
  it('F1 a negated claim never passes on the value it denies', () => {
    // The check no longer reads "not" at all: words pass only as one whole line of a page.
    for (const claim of ['The build does not cost $96,000', "Testing isn't $22,000", 'Testing is not $30,000']) expect(check(claim), claim).toBe('unverified')
  })

  it('F1 a value on a negated line of a page is not read as that value', () => {
    const text = 'Signed: Jan 12, 2027\nGo-live is not May 17, 2027\nBuild: $96,000'
    const { facts, unread } = read(text)
    expect(facts.map((f) => f.quote)).toEqual(['$96,000'])
    expect(unread.map((u) => text.slice(u.start, u.end))).toEqual(['Go-live is not May 17, 2027'])
  })
})

describe('finding 2: nothing passes on part of a claim', () => {
  it('F2 an extra clause with no evidence leaves the claim unverified', () => {
    expect(check('Testing: $22,000.')).toBe('supported')
    expect(check('Testing: $22,000 and is approved by the regulator')).toBe('unverified')
    expect(check('The regulator approved the plan')).toBe('unverified')
  })
})

describe('finding 3: an approval covers only the evidence it saw', () => {
  const rowsFor = (b: string) => pair(read(SAMPLE_SOW), read(b))
  const rows = rowsFor(SAMPLE_MINUTES)
  const build = rows.find((r) => r.label === 'Build')!
  const docs = { a: 'SOW', b: 'minutes' }
  const entry = sign(build, 'b', 1_000, 1, docs)

  it('F3 a confirmed value holds while the pages are unchanged', () => {
    expect(entryState(entry, [entry], rows)).toBe('current')
    expect(decisionsFrom([entry], rows)).toEqual({ [build.key]: 'b' })
    expect(buildPlan(rows, 'a', decisionsFrom([entry], rows)).open).toBe(3)
  })

  it('F3 editing the confirmed value asks for a fresh confirmation', () => {
    const edited = rowsFor(SAMPLE_MINUTES.replace('$109,500', '$200,000'))
    expect(entryState(entry, [entry], edited)).toBe('changed')
    expect(decisionsFrom([entry], edited)).toEqual({})
    expect(buildPlan(edited, 'a', decisionsFrom([entry], edited)).open).toBe(4)
  })

  it('F3 the record keeps what was approved, and when', () => {
    expect(entry.kept.quote).toBe('$109,500')
    expect(entry.passed.quote).toBe('$96,000')
    expect(entry.kept.line).toBe('Build: $109,500')
    expect(entry.at).toBe(1_000)
    expect(Object.isFrozen(entry)).toBe(true)
  })

  it('F3 editing anything else on the approved line reopens the decision too', () => {
    const edited = rowsFor(SAMPLE_MINUTES.replace('Build: $109,500', 'Build: $109,500.'))
    expect(entryState(entry, [entry], edited)).toBe('changed')
    const elsewhere = rowsFor(SAMPLE_MINUTES.replace('Testing: $22,000', 'Testing: $22,000.'))
    expect(entryState(entry, [entry], elsewhere)).toBe('current')
  })

  it('F3 editing the value that lost also reopens the decision', () => {
    const edited = pair(read(SAMPLE_SOW.replace('$96,000', '$90,000')), read(SAMPLE_MINUTES))
    expect(entryState(entry, [entry], edited)).toBe('changed')
  })

  it('F3 putting the old value back does not revive the approval', () => {
    const edited = rowsFor(SAMPLE_MINUTES.replace('$109,500', '$200,000'))
    const [voided] = reconcile([entry], edited, 1_500)
    expect(voided.changedAt).toBe(1_500)
    expect(voided.at).toBe(1_000)
    expect(entryState(voided, [voided], rows)).toBe('changed')
    expect(decisionsFrom([voided], rows)).toEqual({})
    expect(reconcile([entry], rows, 1_500)[0]).toBe(entry)
  })

  it('F3 a new confirmation is a new entry and replaces the old one', () => {
    const edited = rowsFor(SAMPLE_MINUTES.replace('$109,500', '$200,000'))
    const row = edited.find((r) => r.label === 'Build')!
    const again = sign(row, 'b', 2_000, 2, docs)
    expect(entryState(entry, [entry, again], edited)).toBe('changed')
    expect(entryState(again, [entry, again], edited)).toBe('current')
    expect(again.at).toBe(2_000)
  })
})

describe('finding 4: included amounts are not added twice', () => {
  it('F4 an amount inside another amount stays out of the total', () => {
    const plan = planFor('Build: $100,000\nIncluded testing: $20,000')
    expect(plan.budget).toBe(100_000)
    expect(plan.budgetLines.map((l) => l.fact.quote)).toEqual(['$100,000'])
    expect(read('Included testing: $20,000').unread.length).toBe(1)
    // A line that also names the amount it sits inside takes that amount out too. Nothing is ever added twice.
    expect(planFor('Build: $100,000\nOf that build, testing: $20,000').budget).toBe(0)
  })

  it('F4 a stated total that matches is confirmed, one that does not is unverified', () => {
    expect(planFor('Build: $60,000\nTesting: $40,000\nTotal: $100,000').budgetStatus).toBe('matches-total')
    const off = planFor('Build: $60,000\nTesting: $40,000\nTotal: $120,000')
    expect(off.budget).toBe(100_000)
    expect(off.budgetStatus).toBe('unverified')
  })

  it('F4 an amount that may or may not apply is not read, so it is never added', () => {
    const plan = planFor('Build: $60,000\nTravel: up to $5,000 if needed')
    expect(plan.budget).toBe(60_000)
    expect(plan.budgetLines.length).toBe(1)
  })
})

describe('finding 5: every sample page keeps its sample label', () => {
  it('F5 uploading one file leaves the other page labelled as a sample', () => {
    const a: Page = { text: 'Go-live: May 17, 2027', origin: 'upload', fileName: 'real.txt' }
    const b: Page = { text: SAMPLE_MINUTES, origin: 'sample' }
    expect(pageNote(a, SAMPLE_SOW)).toMatch(/real\.txt/)
    expect(pageNote(a, SAMPLE_SOW)).not.toMatch(/sample/i)
    expect(pageNote(b, SAMPLE_MINUTES)).toMatch(/sample/i)
    expect(pageNote({ text: SAMPLE_MINUTES + '\nx', origin: 'sample' }, SAMPLE_MINUTES)).toMatch(/sample.*edited/i)
  })
})

describe('finding 6: no claim about their internals', () => {
  it('F6 nothing in the source says how their product searches', () => {
    const files = {
      ...import.meta.glob('../**/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true }),
      ...import.meta.glob('../../index.html', { query: '?raw', import: 'default', eager: true }),
    } as Record<string, string>
    const checked = Object.entries(files).filter(([name]) => !name.includes('.test.'))
    expect(checked.length).toBeGreaterThan(12)
    for (const [name, text] of checked) expect(text, name).not.toMatch(/vector search|in Zeno\b/i)
  })
})

describe('finding 7: a date is metadata only when the page says so', () => {
  it('F7 a page with one date keeps it as a date', () => {
    const { facts, docDate } = read('Go-live: May 17, 2027')
    expect(docDate).toBeNull()
    expect(facts.map((f) => [f.field.kind, f.value, f.field.name])).toEqual([['date', toDay(2027, 4, 17), 'Go-live']])
    expect(planFor('Go-live: May 17, 2027').finish).toBe(toDay(2027, 4, 17))
  })

  it('F7 signed, held and dated lines are metadata', () => {
    expect(read(SAMPLE_SOW).docDate?.quote).toBe('Jan 12, 2027')
    expect(read(SAMPLE_MINUTES).docDate?.quote).toBe('Jan 20, 2027')
    expect(read('Dated: 2027-02-01\nKickoff date: Mar 3, 2027').facts.map((f) => f.quote)).toEqual(['Mar 3, 2027'])
  })

  it('F7 a milestone that happens to be called kickoff is still a milestone', () => {
    const { facts, docDate } = read('Kickoff date: Jan 20, 2027\nGo-live: May 17, 2027')
    expect(docDate).toBeNull()
    expect(facts.map((f) => f.field.name)).toEqual(['Kickoff date', 'Go-live'])
  })
})

describe('finding 8: every quote and image from their site has a saved, dated source', () => {
  it('F8 each capture has the text, the URL and the date it was read', () => {
    expect(CAPTURE.excerpts.length).toBeGreaterThan(3)
    for (const e of CAPTURE.excerpts) {
      expect(e.text.length).toBeGreaterThan(10)
      expect(e.url).toMatch(/^https:\/\/staging\.zenothis\.ai\//)
      expect(e.read).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    }
  })

  it('F8 every quote and image the page uses is in the saved capture', () => {
    const saved = CAPTURE.excerpts.map((e) => e.text).join('\n')
    for (const quote of Object.values(QUOTES)) expect(saved).toContain(quote.text)
    for (const image of THEIR_IMAGES) expect(CAPTURE.excerpts.some((e) => e.url === image.url)).toBe(true)
  })

  it('F8 the numbers shown about their demo are computed from the saved text', () => {
    expect(tally(QUOTES.extracted.text).total).toBe(84)
    expect(tally(QUOTES.pending.text).total).toBe(23)
    expect(QUOTES.records.text).toContain(String(tally(QUOTES.extracted.text).total))
  })
})

describe('finding 9: counts in headings come from the data', () => {
  it('F9 the pipeline heading is built from the pipeline array', () => {
    expect(partsTitle(PIPELINE.length).split(' ')[0].toLowerCase()).toBe(numberWord(PIPELINE.length))
    expect(partsTitle(4)).toMatch(/^Four /)
    expect(partsTitle(3)).toMatch(/^Three /)
    expect(partsTitle(1)).toMatch(/^One .*part\b/)
  })
})
