import { useState } from 'react'
import type { EntryState } from '../engine/ledger'
import type { Model } from '../model'
import { QUOTES, readOn } from '../sources'
import type { Side } from '../engine/pair'
import { Choice, Source, fmtTime, fmtValue, plural } from './bits'

const SCHEMA = `create table plan_decision (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references project,
  item          text not null,          -- "Go-live"
  kept_value    text not null,
  kept_quote    text not null,          -- the exact words approved
  passed_value  text not null,
  passed_quote  text not null,
  source_doc    uuid not null references document,  -- as approved
  decided_by    uuid not null references app_user,
  decided_at    timestamptz not null default now(),
  -- never updated: a page edit sets this and the item goes back to pending
  evidence_changed_at timestamptz
);`

const STATE: Record<EntryState, string> = {
  current: 'Stands',
  changed: 'Page edited since: confirm again',
  replaced: 'Replaced by a later choice',
  withdrawn: 'Undone',
}

/** The rows a backend would keep. Every cell comes from the frozen entry, so a page replaced later changes none of them. */
export const storedRows = ({ entries, states, years }: Pick<Model, 'entries' | 'states' | 'years'>) =>
  entries.map((e) => ({
    item: e.label,
    kept_value: fmtValue(e.kind, e.kept.value, years),
    kept_quote: e.kept.line,
    passed_value: fmtValue(e.kind, e.passed.value, years),
    passed_quote: e.passed.line,
    source_doc: e.kept.doc,
    decided_at: new Date(e.at).toISOString(),
    evidence_changed_at: e.changedAt ? new Date(e.changedAt).toISOString() : null,
    state: states.get(e.id),
  }))

/** What a confirmation writes down. Nothing is stored. */
export function ChangeRecord({
  model,
  onDecide,
  onConfirmAll,
}: {
  model: Model
  onDecide: (key: string, side: Side | null) => void
  onConfirmAll: () => void
}) {
  const [open, setOpen] = useState(false)
  const { plan, entries, states, years } = model
  if (!plan.conflicts && !entries.length) return null
  const standing = entries.filter((e) => states.get(e.id) === 'current').length
  const pending = plan.lines.filter((l) => l.row.status === 'conflict' && !l.settled)
  const rows = storedRows(model)

  return (
    <section className="band record" aria-labelledby="record-h">
      <div className="band-head">
        <h2 id="record-h">“{QUOTES.rule.text}”</h2>
        <p className="band-sub">
          <Source url={QUOTES.rule.url} read={readOn(QUOTES.rule.read)}>
            Your rule, from
          </Source>
          .{entries.length > 0 && ` ${standing} of ${plural(entries.length, 'approval')} stand.`}
        </p>
      </div>
      <div className="ledger">
        <ol aria-live="polite">
          {entries.map((e, i) => {
            const state = states.get(e.id)!
            return (
              <li key={e.id} className={`is-${state}`}>
                <span className="ledger-n">{i + 1}</span>
                <span className="ledger-what">
                  <b>{e.label}</b>
                  <s>{fmtValue(e.kind, e.passed.value, years)}</s>
                  <strong>{fmtValue(e.kind, e.kept.value, years)}</strong>
                </span>
                <q className={`strip strip-${e.side}`} title={`From the ${e.kept.doc}, as approved`}>
                  {e.kept.line.split(e.kept.quote).flatMap((part, j) => (j ? [<mark key={j}>{e.kept.quote}</mark>, part] : [part]))}
                </q>
                <span className="ledger-when">
                  <time>{fmtTime(e.at)}</time>
                  <em>{STATE[state]}</em>
                </span>
              </li>
            )
          })}
          {pending.map((line) => (
            <li key={line.row.key} className="ledger-pending on-paper">
              <span className="ledger-n" aria-hidden="true" />
              <span className="ledger-what">
                <b>{line.row.label}</b>
              </span>
              <Choice line={line} model={model} onDecide={onDecide} />
              <span className="ledger-when">
                <em>Proposed</em>
              </span>
            </li>
          ))}
          {plan.open > 0 && (
            <li className="ledger-open">
              <span className="ledger-n" aria-hidden="true" />
              <button type="button" className="btn" onClick={onConfirmAll}>
                Confirm {plural(plan.open, 'proposal')}
              </button>
              <span className="fine">Then edit a confirmed number: it reopens.</span>
            </li>
          )}
        </ol>
        <button type="button" className="ledger-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide the rows' : 'See the stored rows'}
        </button>
        {open && (
          <div className="ledger-code">
            <figure className="code">
              <figcaption>
                plan_decision <span>a sketch of a Postgres table, not running here</span>
              </figcaption>
              <pre tabIndex={0}>
                <code>{SCHEMA}</code>
              </pre>
            </figure>
            <figure className="code">
              <figcaption>
                rows <span>built from your clicks, kept in this page only</span>
              </figcaption>
              <pre tabIndex={0}>
                <code>{rows.length ? JSON.stringify(rows, null, 2) : '[]  // confirm something above'}</code>
              </pre>
            </figure>
          </div>
        )}
      </div>
    </section>
  )
}
