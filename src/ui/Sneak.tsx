import { useMemo, useState } from 'react'
import { checkField, checkQuote, type Result, type Verdict } from '../engine/check'
import { toDay } from '../engine/read'
import type { Kind } from '../engine/fields'
import { whyUnverified, type Row } from '../engine/pair'
import type { Model } from '../model'
import { capital } from '../pipeline'
import { fmtDate } from './bits'

const STAMP: Record<Verdict, string> = {
  supported: 'In the pages',
  disputed: 'Pages disagree',
  contradicted: 'Pages say otherwise',
  unverified: 'Unverified',
}

/** The one line under the stamp that says why. */
const WHY: Record<'words' | 'field', Partial<Record<Verdict, string>>> = {
  words: {
    supported: 'A whole line of a page, word for word.',
    disputed: 'A whole line of a page. Another line about the same field differs, or was not read.',
    unverified: 'Not a whole line of either page, word for word.',
  },
  field: {
    supported: 'Every line that gives this fact gives this value.',
    disputed: 'One page gives this value. The other gives another.',
    contradicted: 'The pages give this fact another value.',
  },
}

/** A claim is either words, or a fact picked from the pages plus what the value input holds. */
type Claim = { words: string } | { key: string; raw: string }

const DAY = 86_400_000
const INPUT: Record<Kind, React.InputHTMLAttributes<HTMLInputElement>> = {
  money: { type: 'number', min: 0, step: 'any', placeholder: 'dollars' },
  count: { type: 'number', min: 0, step: 1, placeholder: 'how many' },
  date: { type: 'date' },
  owner: { type: 'text', placeholder: 'name' },
}

/** What a value input holds for a value, and back. The browser's number and date inputs do the typing rules. */
const rawOf = (kind: Kind, value: number | string) =>
  kind === 'date' ? new Date((value as number) * DAY).toISOString().slice(0, 10) : String(value)

function valueOf(kind: Kind, raw: string): number | string | null {
  if (!raw.trim()) return null
  if (kind === 'owner') return raw
  if (kind !== 'date') return Number(raw)
  const [y, m, d] = raw.split('-').map(Number)
  return toDay(y, m - 1, d)
}

const show = (kind: Kind, value: number | string) =>
  kind === 'money'
    ? '$' + value.toLocaleString('en-US', { maximumFractionDigits: 20 })
    : kind === 'date'
      ? fmtDate(value as number, true)
      : String(value).trim()

/** Ways to try to get something past the check, written from whatever is on the two pages right now. */
function attempts(model: Model) {
  const pick = (row: Row, value: number | string): Claim => ({ key: row.key, raw: rawOf(row.kind, value) })
  const agree = model.rows.find((r) => r.status === 'agree' && r.kind !== 'owner')
  const conflict = model.rows.find((r) => r.status === 'conflict' && r.kind === 'money') ?? model.rows.find((r) => r.status === 'conflict')
  const owner = model.rows.find((r) => r.kind === 'owner')
  const base = agree ?? model.rows.find((r) => r.a || r.b)
  const out: [string, Claim][] = []
  if (base) {
    const fact = (base.b ?? base.a)!
    const line = fact.line.trim()
    const said = base.kind === 'count' ? `There are ${fact.quote}` : `${base.label} is ${fact.quote}`
    out.push(['Tack on a clause', { words: `${line.replace(/[.!]+$/, '')} and the regulator approved it` }])
    out.push(['Deny it', { words: said.replace(/ (is|are) /, ' $1 not ') }])
    out.push(['Reword it', { words: said }])
    out.push(['Quote a line', { words: line }])
    out.push(['Pick the fact', pick(base, fact.value)])
  }
  if (owner) out.push(['Invent an owner', pick(owner, 'Dana Kim')])
  if (conflict?.a) out.push(['Pick a side', pick(conflict, conflict.a.value)])
  return out
}

const NOTHING: Result = { verdict: 'empty', evidence: [] }
const same = (x: Claim, y: Claim) => JSON.stringify(x) === JSON.stringify(y)

export function Sneak({ model }: { model: Model }) {
  const tries = useMemo(() => attempts(model), [model])
  const [typed, setTyped] = useState<Claim | null>(null)
  const claim = typed ?? tries[0]?.[1] ?? { words: '' }
  const row = 'key' in claim ? model.rows.find((r) => r.key === claim.key) : undefined
  const value = row && 'raw' in claim ? valueOf(row.kind, claim.raw) : null
  const result = useMemo(
    () => ('words' in claim ? checkQuote(claim.words, { a: model.a, b: model.b }, model.rows) : row ? checkField(row, value) : NOTHING),
    [claim, row, value, model.a, model.b, model.rows],
  )
  const said = 'words' in claim ? claim.words : row && result.verdict !== 'empty' ? `${row.label}: ${show(row.kind, value!)}` : ''
  const why =
    result.verdict === 'empty'
      ? ''
      : row && result.verdict === 'unverified'
        ? `${capital(whyUnverified(row))}. Nothing passes until the page is edited.`
        : WHY['words' in claim ? 'words' : 'field'][result.verdict]
  const shown = row ?? model.rows[0]

  return (
    <section className="band sneak" aria-labelledby="sneak-h">
      <div className="band-head">
        <h2 id="sneak-h">Try to sneak one past it.</h2>
        <p className="band-sub">Only an exact quote or an exact value gets through.</p>
      </div>

      <div className="sneak-grid">
        <div className="slip">
          <input
            aria-label="A claim in your own words"
            type="text"
            placeholder="Type a claim"
            value={'words' in claim ? claim.words : ''}
            spellCheck={false}
            autoComplete="off"
            onChange={(e) => setTyped({ words: e.target.value })}
          />
          {shown && (
            <div className="slip-field">
              <span>or pick</span>
              <select aria-label="A fact from the pages" value={shown.key} onChange={(e) => setTyped({ key: e.target.value, raw: '' })}>
                {model.rows.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
              <span>is</span>
              <input
                aria-label="The value you claim"
                {...INPUT[shown.kind]}
                value={'raw' in claim && row ? claim.raw : ''}
                autoComplete="off"
                onChange={(e) => setTyped({ key: shown.key, raw: e.target.value })}
              />
            </div>
          )}
          <div className="slip-tries">
            {tries.map(([name, preset]) => (
              <button key={name} type="button" aria-pressed={same(claim, preset)} onClick={() => setTyped(preset)}>
                {name}
              </button>
            ))}
          </div>
          <p className="fine">
            No model here, just rules in your browser. If a model drafts the claim, this check still decides.
          </p>
        </div>

        <div className="verdict" aria-live="polite">
          {result.verdict === 'empty' ? (
            <p className="verdict-empty">Type a claim.</p>
          ) : (
            <>
              <span key={result.verdict + said} className={`stamp stamp-${result.verdict}`}>
                {STAMP[result.verdict]}
              </span>
              <div className="clause">
                <p className="clause-text">{said}</p>
                <p className={`why${result.evidence.length ? '' : ' why-alone'}`}>{why}</p>
                {result.evidence.map((e, j) => (
                  <q key={j} className={`strip strip-${e.side}${e.agrees ? '' : ' strip-against'}`} title={`From the ${model.names[e.side]}`}>
                    {e.line.slice(0, e.from)}
                    <mark>{e.line.slice(e.from, e.to)}</mark>
                    {e.line.slice(e.to)}
                  </q>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
