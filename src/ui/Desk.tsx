import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import type { Side } from '../engine/pair'
import type { Rule } from '../engine/plan'
import { nothingToConfirm, type Model } from '../model'
import { insertInto, pasteInto, relined } from '../pages'
import { Choice, Rolling, fmtDate, fmtMoney, plural, useReducedMotion } from './bits'

type Tone = 'agree' | 'single' | 'proposed' | 'confirmed' | 'passed' | 'unverified' | 'unread' | 'meta'

interface Mark {
  id: string
  key: string
  x: number
  y: number
  w: number
  h: number
  tone: Tone
}
interface Thread {
  id: string
  key: string
  x1: number
  y1: number
  x2: number
  y2: number
  tone: Tone
  /** On a phone the pages sit above the plan, so the strings hang down the outer edges instead of across. */
  down: boolean
  /** Which way a hanging string bows: -1 left, 1 right. */
  dir: number
  /** Hanging strings from one page each get their own lane, so they read as separate strings. */
  lane: number
}
interface Geometry {
  marks: Mark[]
  threads: Thread[]
}

/** Client rects of a character range inside an element that holds plain text. */
function rectsFor(el: HTMLElement, start: number, end: number): DOMRect[] {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  const range = document.createRange()
  let pos = 0
  let open = false
  while (walker.nextNode()) {
    const node = walker.currentNode as Text
    const len = node.data.length
    if (!open && start < pos + len) {
      range.setStart(node, start - pos)
      open = true
    }
    if (open && end <= pos + len) {
      range.setEnd(node, end - pos)
      return [...range.getClientRects()].filter((r) => r.width > 0.5)
    }
    pos += len
  }
  return []
}

/** The page's text as the browser holds it. Where a browser ends a line with a <br> or a block, that is a line break. */
function textIn(el: Node): string {
  let out = ''
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) out += (node as Text).data
    else if (node.nodeName === 'BR') out += '\n'
    else out += (out && !out.endsWith('\n') ? '\n' : '') + textIn(node)
  }
  return out
}

/** The selection inside a page as character offsets, or the end of the page when the selection is elsewhere. */
function selectionIn(el: HTMLElement): [number, number] {
  const range = getSelection()?.rangeCount ? getSelection()!.getRangeAt(0) : null
  if (!range || !el.contains(range.commonAncestorContainer)) return [textIn(el).length, textIn(el).length]
  const before = (node: Node, offset: number) => {
    const upTo = document.createRange()
    upTo.selectNodeContents(el)
    upTo.setEnd(node, offset)
    return textIn(upTo.cloneContents()).length
  }
  return [before(range.startContainer, range.startOffset), before(range.endContainer, range.endOffset)]
}

/** Put the text in the page as one plain run, which is what the highlights are measured against, and the caret back in it. */
function write(el: HTMLElement, text: string, caret: number) {
  el.textContent = text
  if (el.firstChild) getSelection()?.collapse(el.firstChild, Math.min(caret, text.length))
}

interface PaperProps {
  compact: boolean
  side: Side
  text: string
  onText: (side: Side, text: string) => void
  textRef: RefObject<HTMLDivElement | null>
  label: string
  note: string
  winning: boolean
}

/** One page. The text is real and editable; the browser owns it between edits. */
function Paper({ compact, side, text, onText, textRef, label, note, winning }: PaperProps) {
  useLayoutEffect(() => {
    const el = textRef.current
    if (el && el.textContent !== text) el.textContent = text
  }, [text, textRef])

  /** Text that arrives in one piece is cleaned exactly as an uploaded file is, then put in as plain text. */
  const put = useCallback(
    (el: HTMLElement, next: { text: string; caret: number }) => {
      write(el, next.text, next.caret)
      onText(side, next.text)
    },
    [side, onText],
  )
  // A paste is one way in. Dictation, autofill and scripts insert several lines at once without one, and a
  // browser would wrap each of those lines in a block, or keep a separator the reader does not split on.
  useEffect(() => {
    const el = textRef.current
    const onBefore = (e: InputEvent) => {
      const next = el && e.inputType === 'insertText' && e.data ? insertInto(textIn(el), ...selectionIn(el), e.data) : null
      if (!el || !next) return
      e.preventDefault()
      put(el, next)
    }
    el?.addEventListener('beforeinput', onBefore)
    return () => el?.removeEventListener('beforeinput', onBefore)
  }, [textRef, put])

  return (
    <figure className={`sheet sheet-${side}${winning ? ' is-winning' : ''}`}>
      <article className={`paper paper-${side}`}>
        {side === 'a' && (
          <svg className="clip" viewBox="0 0 26 64" aria-hidden="true">
            <path d="M8 46V14a6 6 0 0 1 12 0v36a9 9 0 0 1-18 0V18" />
          </svg>
        )}
        <div
          ref={textRef}
          className="paper-text"
          contentEditable={compact ? false : 'plaintext-only'}
          suppressContentEditableWarning
          spellCheck={false}
          role={compact ? 'group' : 'textbox'}
          aria-multiline={compact ? undefined : true}
          aria-label={compact ? `${label} excerpt` : `${label}, editable`}
          onInput={(e) => {
            const el = e.currentTarget
            const text = textIn(el)
            // Not every insert announces itself first: a script's lands here with its own line separators.
            const fixed = relined(text, selectionIn(el)[1])
            if (fixed) return put(el, fixed)
            if (el.firstElementChild) write(el, text, selectionIn(el)[1])
            onText(side, text)
          }}
          onPaste={(e) => {
            e.preventDefault()
            const el = e.currentTarget
            put(el, pasteInto(textIn(el), ...selectionIn(el), e.clipboardData.getData('text/plain')))
          }}
        />
      </article>
      {!compact && <figcaption className="fine">{note}</figcaption>}
    </figure>
  )
}

/** Must match the breakpoint in styles.css where the pages move above the plan. */
const STACKED = '(max-width: 1079px)'
const SAG = { across: [3, 64], down: [3, 15] }

/** Strings between the pages and the plan. Tension is animated by hand so it can swing. */
function Threads({ threads, reduced, hot }: { threads: Thread[]; reduced: boolean; hot: string | null }) {
  const groups = useRef(new Map<string, SVGGElement>())
  const state = useRef(new Map<string, { p: number[]; v: number[] }>())

  useEffect(() => {
    let raf = 0
    const live = new Set(threads.map((t) => t.id))
    for (const id of state.current.keys()) if (!live.has(id)) state.current.delete(id)

    const step = () => {
      let moving = false
      for (const t of threads) {
        const [taut, slack] = t.down ? SAG.down : SAG.across
        const target = [t.x1, t.y1, t.x2, t.y2, t.tone === 'passed' ? slack : taut]
        let s = state.current.get(t.id)
        if (!s || reduced) {
          // A new string starts at its pin and is pulled out to the plan.
          s = { p: reduced ? target : [t.x1, t.y1, t.x1, t.y1, slack], v: [0, 0, 0, 0, 0] }
          state.current.set(t.id, s)
        }
        for (let i = 0; i < 5; i++) {
          const gap = target[i] - s.p[i]
          if (Math.abs(gap) < 0.25 && Math.abs(s.v[i]) < 0.25) {
            s.p[i] = target[i]
            s.v[i] = 0
            continue
          }
          // Endpoints follow smoothly; the sag is a soft spring so a released string swings once.
          if (i < 4) s.p[i] += gap * 0.2
          else {
            s.v[i] = (s.v[i] + gap * 0.09) * 0.8
            s.p[i] += s.v[i]
          }
          moving = true
        }
        const g = groups.current.get(t.id)
        if (g) {
          const [x1, y1, x2, y2, sag] = s.p
          const n = (v: number) => v.toFixed(1)
          let d: string
          if (t.down) {
            const drop = y2 - y1
            const bow = t.dir * (sag + t.lane * 3.5)
            d = `M${n(x1)} ${n(y1)}C${n(x1 + bow)} ${n(y1 + drop * 0.45)} ${n(x2 + bow + t.dir * 8)} ${n(y2 - Math.min(26, drop * 0.3))} ${n(x2)} ${n(y2)}`
          } else {
            const dx = (x2 - x1) * 0.42
            d = `M${n(x1)} ${n(y1)}C${n(x1 + dx)} ${n(y1 + sag)} ${n(x2 - dx)} ${n(y2 + sag)} ${n(x2)} ${n(y2)}`
          }
          g.children[0].setAttribute('d', d)
          g.children[1].setAttribute('d', d)
          g.children[2].setAttribute('transform', `translate(${n(x1)} ${n(y1)})`)
          g.children[3].setAttribute('transform', `translate(${n(x2)} ${n(y2)})`)
        }
      }
      if (moving) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [threads, reduced])

  return (
    <svg className="threads" aria-hidden="true">
      {threads.map((t) => (
        <g
          key={t.id}
          className={`thread thread-${t.tone}${t.key === hot ? ' is-hot' : ''}`}
          ref={(el) => {
            if (el) groups.current.set(t.id, el)
            else groups.current.delete(t.id)
          }}
        >
          <path className="thread-shadow" />
          <path className="thread-line" />
          <circle className="thread-pin" r="4.5" />
          <circle className="thread-eye" r="3.5" />
        </g>
      ))}
    </svg>
  )
}

interface DeskProps {
  overview?: { review: () => void; count: number }
  model: Model
  rule: Rule
  playing: boolean
  notes: Record<Side, string>
  onText: (side: Side, text: string) => void
  onRule: (rule: Rule) => void
  onDecide: (key: string, side: Side | null) => void
  onConfirmAll: () => void
  onUndoAll: () => void
  onPlaying: (playing: boolean) => void
  onFiles: (files: File[]) => void
  /** Opens the list of fields the reader knows. */
  onShowFields: () => void
}

const BUDGET_NOTE = {
  computed: '',
  'matches-total': 'matches the stated total',
  stated: 'as stated, no line items',
  unverified: 'unverified',
  'read-only': 'read fields only',
} as const

export function Desk(props: DeskProps) {
  const { overview, model, rule, playing, notes, onText, onRule, onDecide, onConfirmAll, onUndoAll, onPlaying, onFiles, onShowFields } = props
  const { plan, names, newer } = model
  const reduced = useReducedMotion()
  const deskRef = useRef<HTMLDivElement>(null)
  const textA = useRef<HTMLDivElement>(null)
  const textB = useRef<HTMLDivElement>(null)
  const [geom, setGeom] = useState<Geometry>({ marks: [], threads: [] })
  const [dropping, setDropping] = useState(false)
  /** The plan row under the pointer or focus; its lines and strings stand out. */
  const [hot, setHot] = useState<string | null>(null)
  /** Whether the lines that were not read are listed in the plan panel. */
  const [listed, setListed] = useState(false)

  const measure = useCallback(() => {
    const desk = deskRef.current
    if (!desk) return
    const origin = desk.getBoundingClientRect()
    const down = window.matchMedia(STACKED).matches
    const marks: Mark[] = []
    const threads: Thread[] = []
    const stroke = (id: string, key: string, tone: Tone, rects: DOMRect[]) =>
      rects.forEach((r, i) =>
        marks.push({
          id: `${id}|${i}`,
          key,
          x: Math.round(r.left - origin.left),
          y: Math.round(r.top - origin.top),
          w: Math.round(r.width),
          h: Math.round(r.height),
          tone,
        }),
      )
    for (const side of ['a', 'b'] as const) {
      const el = (side === 'a' ? textA : textB).current
      if (!el) continue
      const box = el.getBoundingClientRect()
      const style = getComputedStyle(el)
      // The date a page gives for itself is underlined, so it is plain that it is not read as a milestone.
      const meta = model.meta[side]
      if (meta) stroke(`${side}|meta`, '', 'meta', rectsFor(el, meta.start, meta.end))
      // A line the reader saw and did not take gets a faint wash, so it is plain that nothing came from it.
      for (const u of model.unread[side]) stroke(`${side}|unread${u.start}`, '', 'unread', rectsFor(el, u.start, u.end))
      // An unverified field: every value a page gives for it is boxed, and none is used.
      for (const row of plan.unverified)
        for (const m of row[side] ? [row[side], ...row[side].repeats] : []) stroke(`${side}|${row.key}|${m.start}`, row.key, 'unverified', rectsFor(el, m.start, m.end))
      for (const line of plan.lines) {
        const fact = line.row[side]
        if (!fact) continue
        const rects = rectsFor(el, fact.start, fact.end)
        const tone: Tone =
          line.row.status === 'agree'
            ? 'agree'
            : line.row.status !== 'conflict'
              ? 'single'
              : line.side !== side
                ? 'passed'
                : line.settled
                  ? 'confirmed'
                  : 'proposed'
        stroke(`${side}|${line.row.key}`, line.row.key, tone, rects)
        // The same value given again on the page gets the same highlight.
        for (const m of fact.repeats) stroke(`${side}|${line.row.key}|${m.start}`, line.row.key, tone, rectsFor(el, m.start, m.end))
        if (line.row.status !== 'conflict' || !rects.length) continue
        const anchor = desk.querySelector<HTMLElement>(`[data-anchor="${CSS.escape(line.row.key)}"]`)
        if (!anchor) continue
        const to = anchor.getBoundingClientRect()
        const from = side === 'a' ? rects[rects.length - 1] : rects[0]
        // Each string is pinned where it stays off the words: after the value on the typed page and in the pad's
        // margin when the plan sits between them, on the page's outer edge when the plan sits below.
        const innerLeft = box.left + parseFloat(style.paddingLeft)
        const pin = down ? (side === 'a' ? box.left : box.right) : side === 'a' ? from.right + 5 : innerLeft - 14
        threads.push({
          id: `${side}|${line.row.key}`,
          key: line.row.key,
          x1: Math.round(pin - origin.left),
          y1: Math.round(from.top + from.height / 2 - origin.top),
          x2: Math.round(side === 'a' ? to.left - origin.left - 1 : to.right - origin.left + 1),
          y2: Math.round(to.top + to.height / 2 - origin.top),
          tone,
          down,
          dir: side === 'a' ? -1 : 1,
          lane: threads.filter((t) => t.id.startsWith(side)).length,
        })
      }
    }
    const next = { marks, threads }
    setGeom((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next))
  }, [plan, model.unread, model.meta])

  useLayoutEffect(measure)
  useEffect(() => {
    const desk = deskRef.current
    if (!desk) return
    // Anything that can move a word moves a highlight: resizes, and web fonts arriving late.
    const observer = new ResizeObserver(measure)
    observer.observe(desk)
    for (const child of desk.children) observer.observe(child)
    document.fonts?.addEventListener('loadingdone', measure)
    document.fonts?.ready.then(measure)
    return () => {
      observer.disconnect()
      document.fonts?.removeEventListener('loadingdone', measure)
    }
  }, [measure])

  const conflicts = plan.lines.filter((l) => l.row.status === 'conflict')
  const matches = plan.lines.filter((l) => l.row.status === 'agree')
  const agreeing = matches.length
  const single = plan.lines.length - conflicts.length - agreeing
  const unread = model.notRead.length
  const settledAll = plan.conflicts > 0 && plan.open === 0
  const needsReview = unread > 0 || plan.unverified.length > 0 || !plan.budgetExact || model.budgetScope === 'unverified'
  const hasBudget = plan.budgetLines.length > 0 || plan.totalLine !== null
  const sides: Side[] = ['a', 'b']
  // "Agree on every field read · 1 line not read": the count is the button that lists the lines.
  const [said, count] = nothingToConfirm(plan, unread).split(' · ')
  const notReadButton = (label: string) => (
    <button type="button" className="linkish" aria-expanded={listed} onClick={() => setListed(!listed)}>
      {label}
    </button>
  )

  return (
    <div
      className={`desk${overview ? ' compact' : ''}${dropping ? ' desk-dropping' : ''}${hot ? ' has-hot' : ''}`}
      ref={deskRef}
      onAnimationEnd={measure}
      onDragOver={(e) => {
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDropping(false)
        onFiles([...e.dataTransfer.files])
      }}
    >
      {plan.open > 0 && <div className="desk-bar">
        <div className="rule" role="radiogroup" aria-label="When the pages disagree">
          <span className="rule-options" data-on={rule}>
            {sides.map((side) => (
              <button key={side} type="button" role="radio" aria-checked={rule === side} className="rule-option" onClick={() => onRule(side)}>
                Preview {names[side]}
              </button>
            ))}
          </span>
        </div>
        {!reduced && (
          <button type="button" title="Play both previews once" className="pause" onClick={() => onPlaying(!playing)} aria-label={playing ? 'Pause' : 'Play'}>
            <span className={playing ? 'icon-pause' : 'icon-play'} aria-hidden="true" />
            <b>{playing ? 'Pause' : 'Play'}</b>
          </button>
        )}
      </div>}

      <Paper key={overview ? "short-a" : "a"} compact={!!overview} side="a" text={model.a} onText={onText} textRef={textA} label={names.a} note={notes.a} winning={rule === 'a' && plan.open > 0} />

      <aside className="tablet" aria-label="Plan panel">
        <header className="tablet-head">
          <span className="tablet-title">
            <i aria-hidden="true" />
            {needsReview ? 'Needs review' : settledAll ? 'Confirmed' : 'Preview'}
          </span>
          <small>{overview ? 'Sample excerpts' : settledAll ? 'Local record' : plan.open ? 'Confirm to record' : 'Local prototype'}</small>
        </header>

        <dl className="tablet-totals">
          <div data-anchor={overview ? plan.budgetLines.find(l => l.row.status === 'conflict')?.row.key : undefined}>
            <dt>
              Budget {BUDGET_NOTE[model.budgetScope] && <em className={`flag flag-${model.budgetScope}`}>{BUDGET_NOTE[model.budgetScope]}</em>}
            </dt>
            <dd>{hasBudget ? <Rolling value={plan.budget} format={fmtMoney} /> : 'none found'}</dd>
          </div>
          <div data-anchor={overview ? plan.finishLine?.row.key : undefined}>
            <dt>{plan.finishLine ? plan.finishLine.row.label : 'Last date'}</dt>
            <dd>{plan.finish !== null ? <Rolling value={plan.finish} format={(n) => fmtDate(n, model.years)} /> : 'none found'}</dd>
          </div>
        </dl>

        {overview ? (
          <button type="button" className="tablet-btn open-review" onClick={overview.review}>
            Review {plural(overview.count, 'difference')} →
          </button>
        ) : conflicts.length > 0 ? (
          <>
            <ul className="tablet-rows">
              {conflicts.map((line) => (
                <li
                  key={line.row.key}
                  data-anchor={line.row.key}
                  className={line.settled ? 'is-settled' : ''}
                  onPointerEnter={() => setHot(line.row.key)}
                  onPointerLeave={() => setHot(null)}
                  onFocus={() => setHot(line.row.key)}
                  onBlur={() => setHot(null)}
                >
                  <span className="tablet-what">{line.row.label}</span>
                  <Choice line={line} model={model} onDecide={onDecide} />
                </li>
              ))}
            </ul>
            <div className="tablet-actions">
              {settledAll ? (
                <button type="button" className="tablet-btn tablet-btn-quiet" onClick={onUndoAll}>
                  Undo all
                </button>
              ) : (
                <button type="button" className="tablet-btn" onClick={onConfirmAll}>
                  Confirm {plural(plan.open, 'proposal')}
                </button>
              )}
              {settledAll && <span className="tablet-hint">{plan.conflicts} confirmed</span>}
            </div>
          </>
        ) : (
          <p className="tablet-empty">
            {said}
            {count && <> · {notReadButton(count)}</>}
          </p>
        )}

        {!overview && <p className="tablet-quiet">
          {agreeing > 0 && <span>
            <i className="dot dot-agree" />
            {agreeing === 1 ? matches[0].row.label + ' matches' : plural(agreeing, 'match', 'matches')}
          </span>}
          {single > 0 && (
            <span>
              <i className="dot dot-single" />
              {single} on one page
            </span>
          )}
          {plan.unverified.length > 0 && (
            <span className="quiet-long">
              <i className="dot dot-unverified" />
              <span>
                {plan.unverified.length} unverified: {plan.unverified.map((r) => r.label).join(', ')}. Edit the page to clear.
              </span>
            </span>
          )}
          {unread > 0 && !count && (
            <span>
              <i className="dot dot-unread" />
              {notReadButton(`${plural(unread, 'line')} not read`)}
            </span>
          )}
          {newer && (
            <span className="tablet-newer">
              {names[newer.side]} newer by {plural(newer.days, 'day')}
            </span>
          )}
        </p>}
        {listed && unread > 0 && (
          <div className="tablet-unread">
            {model.notRead.map((u, i) => (
              <q key={i} className={`strip strip-${u.side}`} title={`From the ${names[u.side]}`}>
                {u.line}
              </q>
            ))}
            <button type="button" className="linkish" onClick={onShowFields}>
              See supported fields
            </button>
          </div>
        )}
      </aside>

      <Paper key={overview ? "short-b" : "b"} compact={!!overview} side="b" text={model.b} onText={onText} textRef={textB} label={names.b} note={notes.b} winning={rule === 'b' && plan.open > 0} />

      <svg className="marks" aria-hidden="true">
        {geom.marks.map((m, i) => {
          const x0 = m.x - 3
          const x1 = m.x + m.w + 3
          const top = m.y + m.h * 0.14
          const bottom = m.y + m.h * 0.94
          const mid = m.y + m.h * 0.56
          return (
            <g key={m.id} className={`mark mark-${m.tone}${m.key && m.key === hot ? ' is-hot' : ''}`} style={{ '--i': i } as React.CSSProperties}>
              <path className="mark-ink" d={`M${x0} ${top + 1.5}L${x1 - 1} ${top}L${x1} ${bottom - 1.5}L${x0 + 1} ${bottom}Z`} />
              <path
                className="mark-strike"
                pathLength={1}
                d={`M${x0 - 2} ${mid + 1}Q${m.x + m.w * 0.3} ${mid - 3} ${m.x + m.w * 0.55} ${mid}T${x1 + 3} ${mid - 1.5}`}
              />
            </g>
          )
        })}
      </svg>
      <Threads threads={geom.threads} reduced={reduced} hot={hot} />
    </div>
  )
}
