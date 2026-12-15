import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Side } from './engine/pair'
import type { Rule } from './engine/plan'
import { entryState, reconcile, sign, withdraw, type Entry } from './engine/ledger'
import { read, tally } from './engine/read'
import { buildModel, rowsOf } from './model'
import { pageNote, type Page } from './pages'
import { CHIPS, SITE, QUOTES } from './sources'
import { SAMPLE_MINUTES, SAMPLE_SOW } from './sample'
import { fileToText } from './docx'
import { Desk } from './ui/Desk'
import { Theirs } from './ui/Theirs'
import { Cost } from './ui/Cost'
import { ChangeRecord } from './ui/Record'
import { Sneak } from './ui/Sneak'
import { Works } from './ui/Works'
import { fmtMoney, plural, useReducedMotion } from './ui/bits'

const SAMPLES: Record<Side, Page> = {
  a: { text: SAMPLE_SOW, origin: 'sample' },
  b: { text: SAMPLE_MINUTES, origin: 'sample' },
}
const SAMPLE_TEXT: Record<Side, string> = { a: SAMPLE_SOW, b: SAMPLE_MINUTES }
/** The chip on their intake screen this page opens, word for word from the saved capture. */
const CHIP = CHIPS.find((chip) => /budget/i.test(chip.text)) ?? CHIPS[0]
const pendingBudget = tally(QUOTES.pending.text).items.find(item => item.tokens.includes('budget'))!.value
// The sign-off goes through the same reader as the pages, so the owner it finds gets the same highlight.
const LAST_LINE = 'Owner: You'
const LAST_OWNER = read(LAST_LINE).facts.find((f) => f.field.kind === 'owner')

// The first view only needs the lines that set the sample budget and launch.
function excerpt(text: string) {
  const [heading, ...lines] = text.split('\n')
  return [heading, ...lines.filter(line => /^(Build|Testing):/.test(line)), ...lines.filter(line => line.startsWith('Go-live:'))].join('\n\n')
}
const shortA = excerpt(SAMPLE_SOW)
const shortB = excerpt(SAMPLE_MINUTES)

export function App() {
  const [reviewing, setReviewing] = useState(false)
  const review = () => { setPlaying(false); setReviewing(true) }
  const reduced = useReducedMotion()
  const [pages, setPages] = useState(SAMPLES)
  const [rule, setRule] = useState<Rule>('a')
  /** Every confirmation, in order. Entries are never edited, only added to or marked. */
  const [entries, setEntries] = useState<Entry[]>([])
  const [playing, setPlaying] = useState(!reduced)
  const [notice, setNotice] = useState('')
  /** Which part of the pipeline is open, if any. The plan panel can open the reader's field list. */
  const [part, setPart] = useState<number | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)
  const pagesNow = useRef(pages)
  pagesNow.current = pages

  const model = useMemo(() => buildModel(pages.a.text, pages.b.text, rule, entries), [pages, rule, entries])

  // Compare once, then stay on the original. The first manual selection cancels both timers.
  useEffect(() => {
    if (!playing || reduced) return
    const flip = () => setRule(r => r === 'a' ? 'b' : 'a')
    const first = setTimeout(flip, 1650)
    const last = setTimeout(() => { flip(); setPlaying(false) }, 4550)
    return () => { clearTimeout(first); clearTimeout(last) }
  }, [playing, reduced])

  /** Every page edit goes through here, so an approval whose evidence moved is reopened at once. */
  const changePages = useCallback((next: Record<Side, Page>) => {
    pagesNow.current = next
    setPages(next)
    setEntries((es) => reconcile(es, rowsOf(next.a.text, next.b.text), Date.now()))
  }, [])

  // "Watch one edit": retype the second page's value in the first open disagreement until the pages agree.
  const typing = useRef<number[]>([])
  const stopTyping = useCallback(() => {
    typing.current.forEach(clearTimeout)
    typing.current = []
  }, [])
  useEffect(() => stopTyping, [stopTyping])
  const editable = model.rows.find((r) => r.status === 'conflict' && r.kind === 'money') ?? model.rows.find((r) => r.status === 'conflict')
  const onWatchEdit = useCallback(() => {
    if (!editable?.a || !editable.b) return
    stopTyping()
    setPlaying(false)
    const { start, end, quote } = editable.b
    const target = editable.a.quote
    const b = pagesNow.current.b
    const [head, tail] = [b.text.slice(0, start), b.text.slice(end)]
    const write = (value: string) => changePages({ ...pagesNow.current, b: { ...b, text: head + value + tail } })
    const frames = [
      ...Array.from({ length: quote.length }, (_, i) => quote.slice(0, quote.length - 1 - i)),
      ...Array.from({ length: target.length }, (_, i) => target.slice(0, i + 1)),
    ]
    if (reduced) return write(target)
    typing.current = frames.map((frame, i) => window.setTimeout(() => write(frame), 350 + i * 75))
  }, [editable, reduced, stopTyping, changePages])

  const onText = useCallback(
    (side: Side, text: string) => {
      stopTyping()
      setPlaying(false)
      changePages({ ...pagesNow.current, [side]: { ...pagesNow.current[side], text } })
    },
    [stopTyping, changePages],
  )
  const onRule = useCallback((next: Rule) => {
    setPlaying(false)
    setRule(next)
  }, [])
  const onDecide = useCallback(
    (key: string, side: Side | null) => {
      setPlaying(false)
      const now = Date.now()
      const row = model.rows.find((r) => r.key === key)
      if (side && row) {
        const entry = sign(row, side, now, nextId.current++, model.names)
        setEntries((es) => [...es, entry])
      } else {
        setEntries((es) => es.map((e) => (e.key === key && entryState(e, es, model.rows) === 'current' ? withdraw(e, now) : e)))
      }
    },
    [model],
  )
  const onConfirmAll = useCallback(() => {
    setPlaying(false)
    const now = Date.now()
    const added = model.plan.lines
      .filter((l) => l.row.status === 'conflict' && !l.settled)
      .map((l) => sign(l.row, l.side, now, nextId.current++, model.names))
    setEntries((es) => [...es, ...added])
  }, [model])
  const onUndoAll = useCallback(() => {
    const now = Date.now()
    setEntries((es) => es.map((e) => (entryState(e, es, model.rows) === 'current' ? withdraw(e, now) : e)))
  }, [model])

  const edited = (['a', 'b'] as const).some((s) => pages[s].origin !== 'sample' || pages[s].text !== SAMPLE_TEXT[s])
  const onRestore = useCallback(() => {
    stopTyping()
    changePages(SAMPLES)
    setNotice('')
  }, [stopTyping, changePages])

  const onFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return
      stopTyping()
      setPlaying(false)
      try {
        const picked = files.slice(0, 2)
        const texts = await Promise.all(picked.map(fileToText))
        const upload = (i: number): Page => ({ text: texts[i], origin: 'upload', fileName: picked[i].name })
        const looksLikeMinutes = (i: number) => /minute|kickoff|meeting|notes/i.test(picked[i].name + texts[i].slice(0, 80))
        if (picked.length === 2) {
          const [first, second] = looksLikeMinutes(0) && !looksLikeMinutes(1) ? [1, 0] : [0, 1]
          changePages({ a: upload(first), b: upload(second) })
          setNotice('Both pages are now yours.')
        } else {
          changePages({ ...pagesNow.current, [looksLikeMinutes(0) ? 'b' : 'a']: upload(0) })
          setNotice('Drop a second file for the other page.')
        }
      } catch {
        setNotice('That file could not be read. A .docx, .txt or .md works.')
      }
    },
    [stopTyping, changePages],
  )

  const { swing: gap } = model
  /** What rides on the decision: the dollars between the two pages, or the days when the money agrees. */
  const stake = gap.dollars ? fmtMoney(gap.dollars) : gap.days ? plural(gap.days, 'day') : ''
  const notes = { a: pageNote(pages.a, SAMPLE_SOW), b: pageNote(pages.b, SAMPLE_MINUTES) }

  const compact = !reviewing && !edited && entries.length === 0
  const overview = useMemo(() => buildModel(shortA, shortB, rule, []), [rule])

  return (
    <>
      <header className="top">
        <a className="top-name" href="#top">
          <svg viewBox="0 0 34 20" aria-hidden="true">
            <path d="M3 5c9 0 8 10 14 10S22 5 31 5" />
          </svg>
          Tiebreak
        </a>
        <span className="top-by">by Abdallah Safi</span>
        <nav className="top-links" aria-label="Links">
          <a href="https://github.com/PohTeyToe">GitHub</a>
          <a href="https://abdallah-safi.vercel.app">Portfolio</a>
        </nav>
      </header>

      <main id="top">
        <section className="hero">
          <div className="hero-head">
            <div>
              <h1>Zenothis shows <em>{pendingBudget} budget entries</em> awaiting approval.</h1>
              <a className="lede-src" href="#theirs">Zenothis intake · “{CHIP.text}” ↓</a>
            </div>
            <div className="lede">
              {compact ? (
                <p>My sample files disagree by <b>{stake}</b>. Try <b>Preview {rule === 'a' ? 'minutes' : 'SOW'}</b> to compare.</p>
              ) : (
                <p>{model.plan.open ? 'Pick a value to confirm it, or confirm all proposals.' : 'Edit either page to compare new values.'} {stake && <>The documents differ by <b>{stake}</b>.</>}</p>
              )}
            </div>
          </div>

          <Desk
            model={compact ? overview : model}
            overview={compact ? { review } : undefined}
            rule={rule}
            playing={playing && !reduced}
            notes={notes}
            onText={onText}
            onRule={onRule}
            onDecide={onDecide}
            onConfirmAll={onConfirmAll}
            onUndoAll={onUndoAll}
            onPlaying={setPlaying}
            onFiles={onFiles}
            onShowFields={() => {
              setPart(0)
              document.getElementById('works-h')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' })
            }}
          />

          <div className="desk-foot">
            <p>
              {compact ? <button type="button" className="linkish" onClick={() => {
                review()
                requestAnimationFrame(() => document.querySelector<HTMLElement>('.sheet-a [contenteditable=plaintext-only]')?.focus())
              }}>Edit sample files</button> : <b>Edit either page</b>} or{' '}
              <button type="button" className="linkish" onClick={() => fileRef.current?.click()}>
                drop in a file
              </button>
              .
            </p>
            <span className="desk-buttons">
              {!compact && editable?.a && editable.b && (
                <button type="button" className="btn" onClick={onWatchEdit}>
                  <span className="icon-play" aria-hidden="true" />
                  Watch one edit
                </button>
              )}
              {edited && (
                <button type="button" className="btn btn-quiet" onClick={onRestore}>
                  Put the samples back
                </button>
              )}
            </span>
            <span className="fine" aria-live="polite">
              {notice}
            </span>
            <input
              ref={fileRef}
              type="file"
              accept=".docx,.txt,.md,text/plain"
              multiple
              hidden
              onChange={(e) => {
                onFiles([...(e.target.files ?? [])])
                e.target.value = ''
              }}
            />
          </div>
        </section>

        <Theirs />
        <Cost model={model} onDecide={onDecide} />
        <ChangeRecord model={model} onDecide={onDecide} onConfirmAll={onConfirmAll} />
        <Sneak model={model} />
        <Works model={model} open={part} onOpen={setPart} />
      </main>

      <footer className="foot">
        <p className="foot-pad">
          Action item: ask Abdallah how he built this.{' '}
          {LAST_OWNER ? (
            <>
              {LAST_LINE.slice(0, LAST_OWNER.start)}
              <mark>{LAST_OWNER.quote}</mark>
              {LAST_LINE.slice(LAST_OWNER.end)}
            </>
          ) : (
            LAST_LINE
          )}
        </p>
        <p>
          Built for Zenothis by <b>Abdallah Safi</b>, an undergraduate Computer Engineering student at Toronto Metropolitan
          University who builds full-stack web apps and AI agent features.
        </p>
        <p className="foot-links">
          <a href="https://github.com/PohTeyToe">github.com/PohTeyToe</a>
          <a href="https://abdallah-safi.vercel.app">abdallah-safi.vercel.app</a>
        </p>
        <p className="fine">
          Not affiliated with Zenothis. Quotes and screenshot: <a href={SITE}>their public site</a>.
        </p>
      </footer>
    </>
  )
}
