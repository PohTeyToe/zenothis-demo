import type { Model } from '../model'
import { PIPELINE, partsTitle } from '../pipeline'
import { FIELDS, type Field } from '../engine/fields'
import { fmtDate, fmtMoney, plural, useSeen } from './bits'
import readSrc from '../engine/read.ts?raw'
import pairSrc from '../engine/pair.ts?raw'
import planSrc from '../engine/plan.ts?raw'
import ledgerSrc from '../engine/ledger.ts?raw'
import checkSrc from '../engine/check.ts?raw'

const SOURCE: Record<(typeof PIPELINE)[number]['id'], string> = { read: readSrc, pair: pairSrc, plan: planSrc, sign: ledgerSrc, check: checkSrc }

/** One function, cut straight from the source file that runs this page. */
function excerpt(src: string, signature: string) {
  const from = src.indexOf(signature)
  const to = src.indexOf('\n}\n', from)
  return from < 0 ? '' : src.slice(from, to < 0 ? undefined : to + 2)
}

/** The reader's field list in plain words, built from the list it runs on. */
const GROUPS: [string, (f: Field) => boolean][] = [
  ['Costs, added into the budget', (f) => f.role === 'cost'],
  ['Stated total, checked against that sum', (f) => f.role === 'total'],
  ['Dates', (f) => f.kind === 'date' && !f.role],
  ['Counts', (f) => f.kind === 'count'],
  ['People', (f) => f.kind === 'owner'],
  ["The page's own date", (f) => f.role === 'page date'],
]
const spoken = ({ labels: [name, ...more] }: Field) => name + (more.length ? ` (or ${more.join(', ')})` : '')

function FieldList() {
  return (
    <div className="fields">
      <p>
        The reader takes a line only when it is “Label: value” and the whole label is one of these {FIELDS.length} fields.
      </p>
      <dl>
        {GROUPS.map(([title, has]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{FIELDS.filter(has).map(spoken).join(', ')}</dd>
          </div>
        ))}
      </dl>
      <p>
        Any other label is not read: “Included testing”, “Previous build”, “Testing (est.)”. A not-read line that names a field takes
        that field out of the totals until the page is edited.
      </p>
    </div>
  )
}

export function Works({ model, open, onOpen }: { model: Model; open: number | null; onOpen: (part: number | null) => void }) {
  const [ref, seen] = useSeen<HTMLElement>()
  const { plan } = model
  const standing = model.entries.filter((e) => model.states.get(e.id) === 'current').length
  const live: Record<(typeof PIPELINE)[number]['id'], string> = {
    read: plural(model.found, 'value') + ' found',
    pair: `${plural(model.rows.filter((r) => r.a && r.b).length, 'pair')}, ${plan.conflicts} disagree`,
    plan:
      [model.budgetScope === 'unverified' ? 'budget withheld' : plan.budgetLines.length ? fmtMoney(plan.budget) : '', plan.finish !== null ? fmtDate(plan.finish, model.years) : ''].filter(Boolean).join(', ') ||
      'nothing yet',
    sign: model.entries.length ? `${standing} of ${model.entries.length} approvals stand` : 'No decisions yet',
    check: `${model.held} of ${model.found} quotes hold`,
  }

  return (
    <section ref={ref} className={`band works${seen ? ' in-view' : ''}`} aria-labelledby="works-h">
      <div className="band-head">
        <h2 id="works-h">{partsTitle(PIPELINE.length)} Open any.</h2>
      </div>
      <ol className="line">
        {PIPELINE.map((step, i) => (
          <li key={step.id} className={open === i ? 'is-open' : ''} style={{ '--i': i } as React.CSSProperties}>
            <button type="button" aria-expanded={open === i} onClick={() => onOpen(open === i ? null : i)}>
              <span className="tag-hole" aria-hidden="true" />
              <b>{step.name}</b>
              <strong>{live[step.id]}</strong>
            </button>
          </li>
        ))}
      </ol>
      {open !== null && (
        <figure className="code" key={open}>
          <figcaption>
            src/{PIPELINE[open].file} <span>{PIPELINE[open].note}</span>
          </figcaption>
          {PIPELINE[open].id === 'read' && <FieldList />}
          <pre tabIndex={0}>
            <code>{excerpt(SOURCE[PIPELINE[open].id], PIPELINE[open].entry)}</code>
          </pre>
        </figure>
      )}
    </section>
  )
}
