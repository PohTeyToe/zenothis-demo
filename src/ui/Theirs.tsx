import { useState } from 'react'
import { tally } from '../engine/read'
import { capital, numberWord } from '../pipeline'
import { CHIPS, QUOTES, THEIR_DOCUMENTS, THEIR_IMAGES, readOn } from '../sources'
import { CropOf, Rolling, Source, useSeen } from './bits'

// Their own published sentences, counted by the reader's list rule: every "N things" in the sentence.
const EXTRACTED = tally(QUOTES.extracted.text)
const PENDING = tally(QUOTES.pending.text)
/** The figure their home page gives for the same walkthrough. */
const STATED = Number(QUOTES.records.text.match(/\d+/)?.[0])
const SHOT = THEIR_IMAGES[0]

type View = 'all' | 'waiting'

export function Theirs() {
  const [view, setView] = useState<View>('all')
  const [shotOk, setShotOk] = useState(true)
  const [ref, seen] = useSeen<HTMLElement>()
  const shown = view === 'all' ? EXTRACTED : PENDING
  let n = 0

  return (
    <section ref={ref} id="theirs" className={`band theirs${seen ? ' in-view' : ''}`} aria-labelledby="theirs-h">
      <div className="band-head">
        <h2 id="theirs-h">Your intake screen, counted by rules.</h2>
        <div className="switch" role="radiogroup" aria-label="Show">
          {(
            [
              ['all', `Extracted: ${EXTRACTED.total}`],
              ['waiting', `Waiting on a yes: ${PENDING.total}`],
            ] as const
          ).map(([value, label]) => (
            <button key={value} type="button" role="radio" aria-checked={view === value} onClick={() => setView(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <figure className="shot">
        {shotOk ? (
          <CropOf url={SHOT.url} fullW={SHOT.fullW} crop={SHOT.crop} alt={SHOT.alt} onError={() => setShotOk(false)} />
        ) : (
          <blockquote className="shot-text">
            “{QUOTES.extracted.text}” … “{QUOTES.pending.text}”
          </blockquote>
        )}
        <figcaption className="fine">
          <Source url={QUOTES.extracted.url} read={readOn(QUOTES.extracted.read)}>
            Your screenshot, {shotOk ? 'shown from' : 'quoted from'}
          </Source>
          .
        </figcaption>
      </figure>

      <div className="tray" data-view={view}>
        <p className="tray-sum">
          <b>
            <Rolling value={shown.total} format={String} />
          </b>
          <span>{view === 'all' ? `records from ${numberWord(THEIR_DOCUMENTS)} documents` : 'approvals your product rightly holds for a person'}</span>
        </p>
        <ul className="tray-groups" key={view}>
          {shown.items.map((item, g) => (
            <li key={item.start} style={{ '--g': g } as React.CSSProperties}>
              <span className="slips" aria-hidden="true">
                {Array.from({ length: item.value as number }, (_, i) => (
                  <i key={i} style={{ '--n': n++, '--r': ((i * 37 + g * 11) % 9) - 4 } as React.CSSProperties} />
                ))}
              </span>
              {item.quote}
            </li>
          ))}
        </ul>
        <p className="tray-check fine">
          {view === 'all' ? (
            <>
              <span className={`stamp stamp-small ${EXTRACTED.total === STATED ? 'stamp-supported' : 'stamp-contradicted'}`}>
                {EXTRACTED.total === STATED ? 'Adds up' : 'Does not add up'}
              </span>
              Your <a href={QUOTES.records.url}>home page</a> says “{QUOTES.records.text}”. These{' '}
              {numberWord(EXTRACTED.items.length)} counts add to {EXTRACTED.total}.
            </>
          ) : (
            <>
              {capital(numberWord(CHIPS.length))} {CHIPS.length === 1 ? 'chip' : 'chips'} on that screen read{CHIPS.length === 1 ? 's' : ''}{' '}
              {CHIPS.map((chip) => `“${chip.text}”`).join(' and ')}. Your public site doesn't show what opens next. Tiebreak is my take on it.
            </>
          )}
        </p>
      </div>
    </section>
  )
}
