// Three regressions from the sixth check. Written before the code.
//
// Y1 cleaning a page's line separators never moves the caret relative to the text, so what is typed next lands where it was typed.
// Y2 a sum too large to hold to the cent says that, not that an amount is left out.
// Y3 the page states no count of tests: the one it had was counted wrong.

import { describe, expect, it } from 'vitest'
import { buildModel, totalNote } from '../model'
import { relined, tidy } from '../pages'

type Page = { text: string; caret: number }

/** What the editor does with one edit: the browser puts the text in at the caret, then `relined` looks at the page. */
const edit = (page: Page, data: string): Page => {
  const text = page.text.slice(0, page.caret) + data + page.text.slice(page.caret)
  const caret = page.caret + data.length
  return relined(text, caret) ?? { text, caret }
}
/** A script's insert in one piece, then the visitor's keys one at a time. */
const insertThenType = (page: Page, inserted: string, keys: string) => [...keys].reduce(edit, edit(page, inserted))
const ownerLine = (text: string) => text.split('\n').find((line) => line.startsWith('Owner'))

const SEPARATORS = { 'U+2028': ' ', 'U+2029': ' ', 'U+0085': '\u0085', '\\r': '\r', '\\r\\n': '\r\n', '\\v': '\v', '\\f': '\f' }

describe('Y1 cleaning line separators leaves the caret where the visitor sees it', () => {
  for (const [name, sep] of Object.entries(SEPARATORS)) {
    it(`Y1 text inserted with ${name}, then typed after: the Owner line reads exactly what was typed`, () => {
      // Into an empty page, ending in a space: the name typed next follows that space.
      expect(insertThenType({ text: '', caret: 0 }, `Build: $96,000${sep}Owner: `, 'Dana Kim')).toEqual({
        text: 'Build: $96,000\nOwner: Dana Kim',
        caret: 'Build: $96,000\nOwner: Dana Kim'.length,
      })
      // In front of text already on the line: the caret stays after the space, not before it.
      const before = insertThenType({ text: 'Kim\nTesting: $22,000', caret: 0 }, `Build: $96,000${sep}Owner: `, 'Dana ')
      expect(ownerLine(before.text)).toBe('Owner: Dana Kim')
      expect(before.text).toBe('Build: $96,000\nOwner: Dana Kim\nTesting: $22,000')
      // In the middle of a page, between two lines.
      const middle = insertThenType({ text: 'Build: $96,000\nTesting: $22,000', caret: 'Build: $96,000'.length }, `${sep}Owner: Dana`, ' Kim')
      expect(ownerLine(middle.text)).toBe('Owner: Dana Kim')
      expect(middle.text).toBe('Build: $96,000\nOwner: Dana Kim\nTesting: $22,000')
    })
  }

  it('Y1 a key typed at the cleaned caret lands where it would have in the text as it was, at every caret', () => {
    const raw = 'Build: $96,000  Owner:  Dana​ Kim \r\nTesting:\t$22,000     Go-live: May 17, 2027 '
    for (let caret = 0; caret <= raw.length; caret++) {
      // The caret is not put inside a \r\n: a browser holds that pair as one line break.
      if (raw[caret - 1] === '\r') continue
      const fixed = relined(raw, caret)!
      const withKey = relined(raw.slice(0, caret) + 'x' + raw.slice(caret), caret + 1)!
      expect(fixed.text.slice(0, fixed.caret) + 'x' + fixed.text.slice(fixed.caret), `caret ${caret}`).toBe(withKey.text)
      expect(withKey.caret, `caret ${caret}`).toBe(fixed.caret + 1)
      // Nothing but the cleaning `tidy` does, and at most the spaces just before the caret kept.
      expect(fixed.text.replace(/ +$/gm, ''), `caret ${caret}`).toBe(tidy(raw))
    }
  })

  it('Y1 a page with no separator but the line break is never rewritten, whatever is typed', () => {
    for (const text of ['Owner: ', 'Build: $1 \nOwner: X', 'a\tb\n\nc ', 'Owner: ​X ', '']) {
      for (let caret = 0; caret <= text.length; caret++) expect(relined(text, caret), JSON.stringify(text)).toBeNull()
    }
  })
})

describe('Y2 a sum too large to hold to the cent says so', () => {
  const note = (page: string) => totalNote(buildModel(page, '', 'a', []))

  it('Y2 $60T + $60T: the total says it is too large to add up to the cent, not that an amount is left out', () => {
    const costs = 'Design: $60,000,000,000,000\nBuild: $60,000,000,000,000'
    expect(buildModel(costs, '', 'a', []).plan.unverified).toEqual([])
    expect(note(costs)).toBe('unverified: too large to add up to the cent')
    expect(note(`${costs}\nTotal: $120,000,000,000,000`)).toBe('unverified: too large to add up to the cent')
    expect(note('Design: $40,000,000,000,000.00\nBuild: $35,000,000,000,000.01')).toBe('unverified: too large to add up to the cent')
  })

  it('Y2 every other total keeps the reason it had', () => {
    expect(note('Design: $60,000\nBuild: $60,000')).toBe('')
    expect(note('Design: $60,000\nBuild: $60,000\nTotal: $120,000')).toBe('matches the total the page states')
    expect(note('Total: $120,000')).toBe('as the page states it')
    expect(note('Design: $60,000\nBuild: $60,000\nTotal: $130,000')).toBe('unverified: an amount is left out, or the stated total differs')
    expect(note('Design: $60,000\nBuild: $60,000\nBuild: $70,000')).toBe('unverified: an amount is left out, or the stated total differs')
    expect(note('Design: $60,000\nTravel: $5,000')).toBe('read fields only: a line was not read')
    // Large amounts whose sum is exact are not too large.
    expect(note('Design: $20,000,000,000,000.01\nBuild: $20,000,000,000,000.00\nTotal: $40,000,000,000,000.01')).toBe('matches the total the page states')
  })
})

describe('Y3 the page states no count of tests', () => {
  it('Y3 no test count is built into the page or typed on it', () => {
    const files = {
      ...import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
      ...import.meta.glob('../../{index.html,vite.config.ts}', { query: '?raw', import: 'default', eager: true }),
    } as Record<string, string>
    const checked = Object.entries(files).filter(([name]) => !name.includes('.test.'))
    expect(checked.length).toBeGreaterThan(12)
    expect(checked.some(([name]) => name.endsWith('vite.config.ts'))).toBe(true)
    for (const [name, text] of checked) expect(text, name).not.toMatch(/TEST_COUNT|\btests cover\b|\d+ tests\b/i)
  })
})
