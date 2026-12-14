// The claim check, version 3. Written before the code.
//
// The check never reads meaning. A claim passes in two ways only:
//   - words: they are one whole line of one page, word for word;
//   - a fact picked from the pages plus a value: every page that gives the fact gives that value.
// R1 to R5 are the findings of the second claims check; the rest pin the design.

import { describe, expect, it } from 'vitest'
import { read, tally, toDay } from './read'
import { pair, type Row } from './pair'
import { buildPlan } from './plan'
import { checkField, checkQuote, normalise } from './check'
import { nothingToConfirm } from '../model'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'
import { CAPTURE, CHIPS, QUOTES, THEIR_DOCUMENTS } from '../sources'
import checkSource from './check.ts?raw'
import theirsSource from '../ui/Theirs.tsx?raw'

const rowsFor = (a: string, b: string) => pair(read(a), read(b))
const quoteOn = (a: string, b: string) => (claim: string) => checkQuote(claim, { a, b }, rowsFor(a, b)).verdict
const quote = quoteOn(SAMPLE_SOW, SAMPLE_MINUTES)
const rows = rowsFor(SAMPLE_SOW, SAMPLE_MINUTES)
const row = (label: string, from: Row[] = rows) => from.find((r) => r.label === label)!
const field = (label: string, value: number | string | null) => checkField(row(label), value).verdict

describe('words pass only as one whole line of a page', () => {
  it('R1 a claim that denies a value never passes on that value', () => {
    for (const claim of [
      'No testing costs $22,000',
      'Testing is not $22,000',
      'Testing: not $22,000',
      'Testing never costs $22,000',
      'Testing does not cost $22,000',
      "Testing isn't $22,000",
      'Testing no longer costs $22,000',
      'Not true: Testing still $22,000.',
    ])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('R1 a quote cannot drop the "no" a page wrote', () => {
    const on = quoteOn('No testing costs $22,000', 'Build is not approved')
    expect(on('testing costs $22,000')).toBe('unverified')
    expect(on('Build is approved')).toBe('unverified')
    expect(on('No testing costs $22,000')).toBe('supported')
  })

  it('R2 before, after and by do not pass on a date the page gives', () => {
    const on = quoteOn('Go-live: May 17, 2027', 'Go-live is May 17, 2027')
    for (const claim of [
      'before May 17, 2027',
      'after May 17, 2027',
      'by May 17, 2027',
      'Go-live: before May 17, 2027',
      'Go-live is after May 17, 2027',
      'Go-live is by May 17, 2027',
    ])
      expect(on(claim), claim).toBe('unverified')
    // The second page's line names Go-live and was not read, so even the exact line is not a clean pass.
    expect(on('Go-live: May 17, 2027')).toBe('disputed')
    expect(quoteOn('Go-live: May 17, 2027', '')('Go-live: May 17, 2027')).toBe('supported')
  })

  it('R3 an extra number or year leaves the claim unverified', () => {
    for (const claim of [
      'Testing costs $22,000 in 2035',
      'Testing: $22,000 in 2035',
      'Testing: $22,000 2035',
      'Testing still $22,000 for 3 clinics',
      '2 Testing: $22,000',
    ])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('an added clause leaves the claim unverified', () => {
    for (const claim of [
      'Testing still $22,000 and the regulator approved it',
      'Testing still $22,000, as approved by the regulator',
      'Testing still $22,000 per month',
      'The regulator-approved Testing: $22,000',
    ])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('a paraphrase is unverified, even a true one', () => {
    for (const claim of ['Testing costs $22,000', 'Testing is $22,000', 'There are 14 clinics', 'The scope grew by two clinics', 'Training costs $4,000'])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('an owner no page names is unverified as words', () => {
    for (const claim of ['Dana Kim is the owner', 'Owner: Dana Kim', 'Owner is now Dana Kim.', 'Owner is Marco'])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('a whole line passes, whatever its case, spacing or closing punctuation', () => {
    for (const claim of ['Testing: $22,000.', '  testing:   $22,000 ', 'Testing: $22,000!', 'testing $22,000', 'Kickoff minutes', 'Moved past the long weekend', 'Signed: Jan 12, 2027'])
      expect(quote(claim), claim).toBe('supported')
    const { evidence } = checkQuote('testing $22,000', { a: SAMPLE_SOW, b: SAMPLE_MINUTES }, rows)
    expect(evidence).toEqual([
      { side: 'a', line: 'Testing: $22,000', from: 0, to: 16, agrees: true },
      { side: 'b', line: 'Testing: $22,000', from: 0, to: 16, agrees: true },
    ])
  })

  it('part of a line, or two lines run together, never passes', () => {
    for (const claim of ['Testing:', '$22,000', 'the long weekend', 'Clinics: 1', 'Testing: $22,000 Owner: Priya Nair', 'Statement of Work Signed: Jan 12, 2027'])
      expect(quote(claim), claim).toBe('unverified')
  })

  it('every digit and every mark inside a number has to match', () => {
    for (const claim of ['Testing: $22,00', 'Testing: $122,000', 'Testing: $22,000.50', 'Testing: 22,000', 'Testing: -$22,000', 'Testing: $22,000?'])
      expect(quote(claim), claim).toBe('unverified')
    const on = quoteOn('Rate: .5\nFee: $1.5M\nAdjustment: (5,000)\nCredit: -$300', '')
    expect(on('Adjustment: 5,000')).toBe('unverified')
    expect(on('Credit: $300')).toBe('unverified')
    expect(on('Rate: 5')).toBe('unverified')
    expect(on('Fee: $15M')).toBe('unverified')
    expect(on('fee $1.5m')).toBe('supported')
  })

  it('a claim with no words in it is never a pass', () => {
    const on = quoteOn('Build: $96,000\n\n...\n---', '\n\n')
    for (const claim of ['.', '!!!', '"', ') (', '...']) expect(on(claim), claim).toBe('unverified')
    for (const claim of ['', '   ', '\n']) expect(on(claim), JSON.stringify(claim)).toBe('empty')
  })

  it('a line quoted from one page is disputed when the other page gives another value', () => {
    const result = checkQuote('Build: $96,000', { a: SAMPLE_SOW, b: SAMPLE_MINUTES }, rows)
    expect(result.verdict).toBe('disputed')
    expect(result.evidence.map((e) => [e.side, e.line, e.agrees])).toEqual([
      ['a', 'Build: $96,000', true],
      ['b', 'Build: $109,500', false],
    ])
    expect(quote('Go-live: May 31, 2027')).toBe('disputed')
    expect(quote('Owner: Marco Diaz')).toBe('disputed')
  })

  it('normalise keeps every word and every inner mark', () => {
    expect(normalise('  Go-live   moved to May 31, after the long weekend. ')).toBe('go-live moved to may 31 after the long weekend')
    expect(normalise('Build: $1.5M!')).toBe('build $1.5m')
    expect(normalise('“Fee” (5,000)')).toBe('“fee” (5,000)')
    expect(normalise('Is it $22,000?')).toBe('is it $22,000?')
    expect(normalise('.5')).toBe('.5')
    expect(normalise('... ,')).toBe('')
  })
})

describe('a fact picked from the pages, plus a value', () => {
  it('the right value passes, with the lines that give it', () => {
    const result = checkField(row('Testing'), 22_000)
    expect(result.verdict).toBe('supported')
    expect(result.evidence.map((e) => [e.side, e.line.slice(e.from, e.to), e.agrees])).toEqual([
      ['a', '$22,000', true],
      ['b', '$22,000', true],
    ])
    const alone = rowsFor('Go-live: May 17, 2027', '')
    expect(checkField(row('Go-live', alone), toDay(2027, 4, 17)).verdict).toBe('supported')
  })

  it('a wrong value gets "pages say otherwise"', () => {
    expect(field('Testing', 30_000)).toBe('contradicted')
    expect(field('Testing', 22_000.5)).toBe('contradicted')
    expect(field('Clinics', 20)).toBe('contradicted')
    expect(field('Go-live', toDay(2027, 4, 18))).toBe('contradicted')
    expect(field('Go-live', toDay(2035, 4, 17))).toBe('contradicted')
  })

  it('a wrong owner gets "pages say otherwise", and half a name is not the name', () => {
    expect(field('Owner', 'Dana Kim')).toBe('contradicted')
    expect(field('Owner', 'Marco')).toBe('contradicted')
    const agreed = rowsFor('Owner: Priya Nair', 'Owner: Priya Nair.')
    expect(checkField(row('Owner', agreed), '  priya   NAIR ').verdict).toBe('supported')
    expect(checkField(row('Owner', agreed), 'Priya').verdict).toBe('contradicted')
  })

  it('a value only one of the two pages gives is disputed, not passed', () => {
    expect(field('Build', 96_000)).toBe('disputed')
    expect(field('Build', 109_500)).toBe('disputed')
    expect(field('Clinics', 16)).toBe('disputed')
    expect(field('Owner', 'marco diaz')).toBe('disputed')
    expect(field('Go-live', toDay(2027, 4, 31))).toBe('disputed')
  })

  it('an amount written both accepted ways is the same amount', () => {
    const scaled = rowsFor('Build: $1005.00', 'Build: 1,005 dollars')
    expect(scaled[0].status).toBe('agree')
    expect(checkField(scaled[0], 1_005).verdict).toBe('supported')
    expect(checkField(scaled[0], 1_005.01).verdict).toBe('contradicted')
  })

  it('a value never equals a value of another type', () => {
    expect(field('Testing', '22000')).toBe('contradicted')
    expect(field('Owner', 0)).toBe('contradicted')
  })

  it('no value is no claim', () => {
    for (const value of [null, '', '   ', Number.NaN]) expect(field('Testing', value)).toBe('empty')
  })

  it('an amount the page hedges is not read, so there is nothing to pick', () => {
    expect(rowsFor('Travel: up to $5,000 if needed', 'Travel: up to $5,000 if needed')).toEqual([])
  })

  it('R1 a value on a page line that starts with "no" is not read as a fact', () => {
    const { facts, unread } = read('No testing costs $22,000\nBuild: $96,000')
    expect(facts.map((f) => f.quote)).toEqual(['$96,000'])
    expect(unread).toMatchObject([{ start: 0, end: 24 }])
  })
})

describe('the check is small enough to read', () => {
  it('has no negation, clause or word-overlap logic, and reads no values itself', () => {
    expect(checkSource).not.toMatch(/NEGATION|tokenize|splitClauses|scan\(|read\(|lineTokens/)
    expect(checkSource.split('\n').length).toBeLessThan(90)
  })
})

describe('R4 the plan panel says "agree" only when something agreed', () => {
  const note = (a: string, b: string) => nothingToConfirm(buildPlan(rowsFor(a, b), 'a', {}))

  it('R4 facts that sit on one page each are called unmatched, not agreeing', () => {
    expect(note('Go-live: May 17, 2027', 'Hosting: $5,000')).toMatch(/matched/i)
    expect(note('Go-live: May 17, 2027', 'Hosting: $5,000')).not.toMatch(/agree/i)
    expect(note('Go-live: May 17, 2027', '')).not.toMatch(/agree/i)
  })

  it('R4 pages that agree on some facts and not on all are not called agreeing', () => {
    expect(note('Go-live: May 17, 2027\nBuild: $5,000', 'Go-live: May 17, 2027')).not.toMatch(/pages agree/i)
  })

  it('R4 "the pages agree" needs every fact on both pages with the same value', () => {
    expect(note('Go-live: May 17, 2027', 'Go-live: 2027-05-17')).toBe('The pages agree. Nothing to confirm.')
    expect(note('', '')).toMatch(/found yet/)
  })
})

describe('R5 counts in the intake section come from their saved text', () => {
  it('R5 the number of documents is read from their sentence', () => {
    expect(THEIR_DOCUMENTS).toBe(tally(QUOTES.records.text).items.find((i) => i.tokens.includes('document'))!.value)
    expect(QUOTES.records.text).toContain(`${THEIR_DOCUMENTS} documents`)
  })

  it('R5 the conflict chips are the lines of their screen that say so', () => {
    const screen = CAPTURE.excerpts.find((e) => e.id === 'intake-image')!.text.split('\n')
    expect(CHIPS.map((c) => c.text)).toEqual(screen.filter((line) => /^Resolve .+ conflict$/.test(line)))
    expect(CHIPS.length).toBeGreaterThan(0)
  })

  it('R5 no count is typed as a word in the intake section', () => {
    expect(theirsSource).not.toMatch(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten)\b/i)
  })
})
