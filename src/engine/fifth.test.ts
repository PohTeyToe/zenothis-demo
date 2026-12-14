// The fifth claims check, and a paste bug. Written before the code.
//
// P1 an approval names the document it was made on, and keeps that name when the page is replaced.
// P2 while any line is not read, agreement and the budget say they cover the read fields only.
// P3 pasted text goes through the same cleaning as an uploaded file, so both give the same read.
// P4 pins what the README says about quoting a line that was not read.

import { describe, expect, it } from 'vitest'
import { checkQuote } from './check'
import { read } from './read'
import { reconcile, sign } from './ledger'
import { buildModel, nothingToConfirm, rowsOf } from '../model'
import { fileText, pasteInto, tidy } from '../pages'
import { storedRows } from '../ui/Record'
import { SAMPLE_MINUTES, SAMPLE_SOW } from '../sample'
import recordSource from '../ui/Record.tsx?raw'

describe('P1 an approval keeps the document it was made on', () => {
  const before = buildModel(SAMPLE_SOW, SAMPLE_MINUTES, 'a', [])
  const entry = sign(before.rows.find((r) => r.label === 'Build')!, 'a', 1_000, 1, before.names)
  const memo = 'Replacement memo\nBuild: $50,000'
  const after = buildModel(memo, SAMPLE_MINUTES, 'a', reconcile([entry], rowsOf(memo, SAMPLE_MINUTES), 2_000))

  it('P1 the entry holds the name of each document and its exact line, frozen', () => {
    expect(entry.kept).toMatchObject({ doc: 'SOW', line: 'Build: $96,000' })
    expect(entry.passed).toMatchObject({ doc: 'minutes', line: 'Build: $109,500' })
    expect(Object.isFrozen(entry.kept)).toBe(true)
  })

  it('P1 replacing the page leaves the stored row naming the document that was approved', () => {
    expect(after.names.a).toBe('Replacement memo')
    expect(after.states.get(entry.id)).toBe('changed')
    expect(storedRows(after)[0]).toMatchObject({ source_doc: 'SOW', kept_quote: 'Build: $96,000', kept_value: '$96,000' })
  })

  it('P1 the record never names an old approval after the page as it is now', () => {
    expect(recordSource).not.toMatch(/names\[/)
  })
})

describe('P2 a line that was not read is never covered by "agree" or by a total', () => {
  const both = 'Testing: $22,000\nGo-live: May 17, 2027'
  const model = (a: string, b: string) => buildModel(a, b, 'a', [])

  it('P2 an unread amount beside agreeing pages: agreement covers the fields read, and says how many lines were not', () => {
    const m = model(both, both + '\nTest budget: $30,000')
    expect(m.notRead).toEqual([{ side: 'b', line: 'Test budget: $30,000' }])
    expect(nothingToConfirm(m.plan, m.notRead.length)).toBe('Agree on every field read · 1 line not read')
    expect(nothingToConfirm(m.plan, m.notRead.length)).not.toMatch(/pages agree/i)
    expect(m.plan.budget).toBe(22_000)
    expect(m.budgetScope).toBe('read-only')
  })

  it('P2 it holds on either page and for any line the reader marks, and counts them', () => {
    const m = model(both + '\nTravel: $5,000\nRoom 4', both)
    expect(m.notRead.map((u) => u.side)).toEqual(['a', 'a'])
    expect(nothingToConfirm(m.plan, m.notRead.length)).toBe('Agree on every field read · 2 lines not read')
    expect(m.budgetScope).toBe('read-only')
  })

  it('P2 with every line read, the pages agree and the budget carries no such mark', () => {
    const m = model(both, both)
    expect(m.notRead).toEqual([])
    expect(nothingToConfirm(m.plan, 0)).toBe('The pages agree. Nothing to confirm.')
    expect(m.budgetScope).toBe('computed')
    expect(model(SAMPLE_SOW, SAMPLE_MINUTES).budgetScope).toBe('computed')
  })

  it('P2 a budget that is already unverified stays unverified: that says more', () => {
    const m = model(both, both + '\nTesting: about $30,000')
    expect(m.budgetScope).toBe('unverified')
    expect(nothingToConfirm(m.plan, m.notRead.length)).not.toMatch(/agree/i)
  })
})

describe('P3 a paste and an upload are cleaned by the same function', () => {
  // The sample as a word processor or a Windows clipboard hands it over.
  const messy =
    '﻿' +
    SAMPLE_SOW.replace('Go-live: May 17, 2027', 'Go‑live:\tMay 17, 2027  ')
      .replace('Owner: Priya Nair', 'Owner: Priya Nair\t')
      .replace('\n\nBuild', '\n\n\n\nBuild')
      .replace(/\n/g, '\r\n') +
    '\r\n\r\n'

  it('P3 pasting the sample over a whole page gives the same text, and the same read, as uploading it', () => {
    const pasted = pasteInto('Old page\nBuild: $1', 0, 'Old page\nBuild: $1'.length, messy)
    expect(pasted.text).toBe(fileText(messy))
    expect(pasted.text).toBe(SAMPLE_SOW)
    expect(pasted.caret).toBe(SAMPLE_SOW.length)
    expect(read(pasted.text)).toEqual(read(SAMPLE_SOW))
    expect(rowsOf(pasted.text, SAMPLE_MINUTES).every((r) => r.status !== 'unverified')).toBe(true)
  })

  it('P3 the raw clipboard text is what broke: uncleaned, its lines are not read', () => {
    expect(read(messy.replace(/\r\n/g, '\n')).unread.length).toBeGreaterThan(0)
    expect(read(tidy(messy)).unread).toEqual([])
  })

  it('P3 a paste into the middle of a page replaces the selection and leaves the rest alone', () => {
    const page = 'Build: $1\nOwner: X'
    const pasted = pasteInto(page, 7, 9, '$96,000 \r\nTesting: $22,000')
    expect(pasted.text).toBe('Build: $96,000\nTesting: $22,000\nOwner: X')
    expect(pasted.caret).toBe('Build: $96,000\nTesting: $22,000'.length)
  })

  it('P3 line endings, odd spaces, tabs, smart quotes and trailing spaces all come out plain', () => {
    expect(tidy('a\r\nb\rc d')).toBe('a\nb\nc\nd')
    expect(tidy('Lead: Dana O’Neil \t\n“x” ‘y’')).toBe('Lead: Dana O\'Neil\n"x" \'y\'')
    expect(tidy('a\tb​')).toBe('a b')
  })
})

describe('P4 a quote says the words are on the page, not that they were read', () => {
  const verdict = (a: string, b: string, claim: string) => checkQuote(claim, { a, b }, rowsOf(a, b)).verdict
  const old = 'Testing was $22,000 last year'

  it('P4 a not-read line that stands alone passes as a quote, word for word, and gives no value', () => {
    expect(read(old).facts).toEqual([])
    expect(verdict(old, '', old)).toBe('supported')
    expect(verdict(old, '', 'Testing was $22,000')).toBe('unverified')
  })

  it('P4 the same quote is disputed as soon as another line gives or names the field', () => {
    expect(verdict(old, 'Testing: $30,000', old)).toBe('disputed')
    expect(verdict(old + '\nTesting: about $30,000', '', old)).toBe('disputed')
  })
})
