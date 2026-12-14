// The sixth claims check. Written before the code.
//
// X1 text inserted into a page in one piece is split into lines by `tidy`, the function an upload goes through.
// X2 the cost section says "the only reading" only when every field was read and verified.
// X3 a number a JavaScript number cannot hold exactly is not read.
// X4 a date keeps the year it was written with, and a year outside 1990 to 2100 is not read.

import { describe, expect, it } from 'vitest'
import { checkField } from './check'
import { read, toDay } from './read'
import { buildModel, rowsOf, undisputed } from '../model'
import { fileText, insertInto, relined, tidy } from '../pages'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'

const taken = (text: string) => {
  const { facts, unread } = read(text)
  return { values: facts.map((f) => f.value), unread: unread.map((u) => u.line) }
}
const expectNotRead = (line: string) => {
  expect(taken(line), line).toEqual({ values: [], unread: [line] })
  for (const r of rowsOf(line, line)) expect([r.a, r.b, r.status], line).toEqual([null, null, 'unverified'])
}
const statusOf = (a: string, b: string) => rowsOf(a, b).map((r) => r.status)

describe('X1 the editor splits inserted text into lines with the function an upload uses', () => {
  const SEPARATORS = { 'U+2028': ' ', 'U+2029': ' ', 'U+0085': '\u0085', '\\r': '\r', '\\r\\n': '\r\n', '\\v': '\v', '\\f': '\f', '\\n': '\n' }

  for (const [name, sep] of Object.entries(SEPARATORS)) {
    it(`X1 the sample inserted with ${name} between its lines reads exactly as the same file uploaded`, () => {
      const raw = SAMPLE_SOW.replace(/\n/g, sep)
      const inserted = insertInto('', 0, 0, raw)
      expect(inserted?.text).toBe(fileText(raw))
      expect(inserted?.text).toBe(SAMPLE_SOW)
      expect(read(inserted!.text)).toEqual(read(SAMPLE_SOW))
      expect(rowsOf(inserted!.text, SAMPLE_MINUTES).some((r) => r.status === 'unverified')).toBe(false)
    })

    it(`X1 two lines inserted with ${name} into the middle of a page land as two lines`, () => {
      const page = 'Build: $1\nOwner: X'
      const inserted = insertInto(page, 7, 9, `$96,000${sep}Testing: $22,000`)
      expect(inserted).toEqual({ text: 'Build: $96,000\nTesting: $22,000\nOwner: X', caret: 'Build: $96,000\nTesting: $22,000'.length })
      expect(taken(inserted!.text)).toEqual({ values: [96_000, 22_000, 'X'], unread: [] })
    })

    it(`X1 a page left holding ${name} by an edit that was not a paste is split by \`tidy\`, and reads as the upload does`, () => {
      const raw = SAMPLE_SOW.replace(/\n/g, sep)
      const fixed = relined(raw, raw.length)
      if (sep === '\n') return expect(fixed).toBeNull()
      expect(fixed).toEqual({ text: tidy(raw), caret: SAMPLE_SOW.length })
      expect(fixed!.text).toBe(SAMPLE_SOW)
      expect(rowsOf(fixed!.text, SAMPLE_MINUTES).some((r) => r.status === 'unverified')).toBe(false)
      // The caret stays after the same words.
      expect(relined(`Build: $1${sep}Owner: X`, `Build: $1${sep}Owner`.length)).toEqual({ text: 'Build: $1\nOwner: X', caret: 'Build: $1\nOwner'.length })
    })
  }

  it('X1 a page with only plain line breaks is left exactly as typed, trailing space included', () => {
    for (const text of ['Build: $1 ', 'Build: \nOwner: X', 'a\tb\n\nc ', '']) expect(relined(text, text.length), JSON.stringify(text)).toBeNull()
  })

  it('X1 what counts as several lines is whatever `tidy` turns into a line break, and nothing else', () => {
    for (const sep of Object.values(SEPARATORS)) expect(tidy(`a${sep}b`)).toBe('a\nb')
    // One line is left to the browser, so ordinary typing is untouched.
    expect(insertInto('Build: $1', 9, 9, '0')).toBeNull()
    expect(insertInto('Build: $1', 9, 9, ' ')).toBeNull()
  })
})

describe('X2 "the only reading" is said only when every field was read and verified', () => {
  const said = (a: string, b: string) => {
    const m = buildModel(a, b, 'a', [])
    return undisputed(m.plan, m.notRead.length)
  }

  it('X2 pages that agree, with nothing unverified or unread, are the only reading', () => {
    expect(said(SAMPLE_SOW, SAMPLE_SOW)).toBe('No date or amount is in dispute, so the plan below is the only reading.')
  })

  it('X2 Testing given as $22,000 and $30,000 on one page: the sentence names it, and no longer says "the only reading"', () => {
    const twice = 'Build: $96,000\nTesting: $22,000\nTesting: $30,000'
    const m = buildModel(twice, 'Build: $96,000', 'a', [])
    expect(m.plan.unverified.map((r) => r.label)).toEqual(['Testing'])
    expect(m.plan.lines.some((l) => l.row.status === 'conflict')).toBe(false)
    expect(said(twice, 'Build: $96,000')).toBe('No date or amount that was read is in dispute, but the plan below is not the only reading: Testing is unverified.')
  })

  it('X2 a line that was not read qualifies it too, with the count', () => {
    expect(said('Build: $96,000\nTravel: $5,000', 'Build: $96,000')).toMatch(/not the only reading: 1 line was not read\.$/)
    expect(said('Build: $96,000\nTravel: $5,000\nParking: $40', 'Build: $96,000')).toMatch(/not the only reading: 2 lines were not read\.$/)
  })

  it('X2 both at once are both named', () => {
    const hedged = 'Build: $96,000\nTesting: about $22,000\nGo-live: around May 17, 2027'
    expect(said(hedged, 'Build: $96,000')).toMatch(/not the only reading: Testing and Go-live are unverified and 2 lines were not read\.$/)
  })

  it('X2 whenever anything is unverified or not read, the sentence never says "is the only reading"', () => {
    const pages = ['Testing: $1\nTesting: $2', 'Build: $1\nTravel: $5', 'Build: about $1', 'Go-live: 2027-05-17\nGo-live: 2027-05-18']
    for (const page of pages) expect(said(page, 'Hosting: $9'), page).not.toMatch(/is the only reading/)
  })
})

describe('X3 a number that cannot be held exactly is not read', () => {
  it('X3 9007199254740992 and 9007199254740993 are not read, so they can never agree or pass', () => {
    expect(Number('9007199254740992')).toBe(Number('9007199254740993')) // why
    for (const digits of ['9007199254740992', '9007199254740993', '9,007,199,254,740,993', '123456789012345678901234567890']) {
      expectNotRead(`Clinics: ${digits}`)
      expectNotRead(`Build: $${digits}`)
      expectNotRead(`Total: ${digits} dollars`)
    }
    expect(statusOf('Clinics: 9007199254740992', 'Clinics: 9007199254740993')).toEqual(['unverified'])
    const [row] = rowsOf('Clinics: 9007199254740992', 'Clinics: 9007199254740993')
    expect(checkField(row, 9007199254740992).verdict).toBe('unverified')
  })

  it('X3 the largest whole number that is exact is still read, exactly', () => {
    expect(taken('Clinics: 9007199254740991')).toEqual({ values: [Number.MAX_SAFE_INTEGER], unread: [] })
    expect(statusOf('Clinics: 9007199254740991', 'Clinics: 9007199254740990')).toEqual(['conflict'])
  })

  it('X3 money is exact to the cent or it is not read: two amounts a cent apart never agree', () => {
    for (const whole of ['90071992547409', '70368744177664', '22517998136852', '4503599627370', '22000']) {
      for (let c = 0; c < 99; c++) {
        const [a, b] = [c, c + 1].map((n) => `Build: $${whole}.${String(n).padStart(2, '0')}`)
        expect(statusOf(a, b), `${a} / ${b}`).not.toEqual(['agree'])
      }
    }
    expect(taken('Build: $22,000.50')).toEqual({ values: [22_000.5], unread: [] })
    // In whole dollars the limit is the same one: the cents have to fit.
    expectNotRead('Build: $90,071,992,547,409,920')
  })

  it('X3 a sum too large to hold to the cent never matches a stated total, and is unverified', () => {
    const status = (page: string) => buildModel(page, '', 'a', []).plan.budgetStatus
    const costs = 'Design: $40,000,000,000,000.00\nBuild: $35,000,000,000,000.01'
    expect(75_000_000_000_000.01).toBe(75_000_000_000_000.02) // why: in dollars these are one number
    for (const total of ['.00', '.01', '.02']) expect(status(`${costs}\nTotal: $75,000,000,000,000${total}`), total).toBe('unverified')
    expect(status(costs)).toBe('unverified')
    // Large amounts whose sum is exact still add up and match.
    expect(status('Design: $20,000,000,000,000.01\nBuild: $20,000,000,000,000.00\nTotal: $40,000,000,000,000.01')).toBe('matches-total')
    expect(status('Design: $20,000,000,000,000.01\nBuild: $20,000,000,000,000.00\nTotal: $40,000,000,000,000.02')).toBe('unverified')
  })
})

describe('X4 a date keeps its own year, and a year outside 1990 to 2100 is not read', () => {
  it('X4 0027-05-17 and 1927-05-17 are not read, so they neither agree nor pass', () => {
    for (const date of ['0027-05-17', '1927-05-17', 'May 17, 0027', 'May 17, 1927', '1989-12-31', '2101-01-01', 'January 1, 2101', '9999-12-31']) {
      expectNotRead(`Go-live: ${date}`)
    }
    expect(statusOf('Go-live: 0027-05-17', 'Go-live: 1927-05-17')).toEqual(['unverified'])
    const [row] = rowsOf('Go-live: 0027-05-17', 'Go-live: 1927-05-17')
    expect(checkField(row, toDay(1927, 4, 17)).verdict).toBe('unverified')
    expect(checkField(row, toDay(27, 4, 17)).verdict).toBe('unverified')
  })

  it('X4 the first and last days of the range are read', () => {
    expect(taken('Kickoff date: 1990-01-01\nGo-live: December 31, 2100')).toEqual({ values: [toDay(1990, 0, 1), toDay(2100, 11, 31)], unread: [] })
  })

  it('X4 a day number holds the exact year it was given: year 27 is not 1927', () => {
    expect(toDay(27, 4, 17)).not.toBe(toDay(1927, 4, 17))
    expect(new Date(toDay(27, 4, 17) * 86_400_000).toISOString()).toBe('0027-05-17T00:00:00.000Z')
    expect(toDay(1970, 0, 1)).toBe(0)
    expect(toDay(2027, 4, 17)).toBe(Math.round(Date.UTC(2027, 4, 17) / 86_400_000))
  })

  it('X4 dates are compared whole: the same day in another year is a conflict, and a page dated outside the range has no date', () => {
    expect(statusOf('Go-live: 2027-05-17', 'Go-live: 2028-05-17')).toEqual(['conflict'])
    expect(statusOf('Go-live: 2027-05-17', 'Go-live: May 17, 2027')).toEqual(['agree'])
    expect(read('Signed: 0027-01-12\nBuild: $1').docDate).toBeNull()
  })
})
