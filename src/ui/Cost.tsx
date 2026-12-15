import type { Side } from '../engine/pair'
import { toDay } from '../engine/read'
import { totalNote, undisputed, type Model } from '../model'
import { Choice, Rolling, fmtDate, fmtMoney, plural, useSeen } from './bits'

const DAY = 86_400_000
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const dow = (day: number) => new Date(day * DAY).getUTCDay()

/** Easter Sunday by the standard Gregorian computus, as a day number. */
function easter(year: number) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31) - 1
  return toDay(year, month, ((h + l - 7 * m + 114) % 31) + 1)
}

/** Ontario's nine public holidays for a year, as day numbers. */
export function ontarioHolidays(year: number) {
  const nthMonday = (month: number, n: number) => {
    const first = toDay(year, month, 1)
    return first + ((8 - dow(first)) % 7) + 7 * (n - 1)
  }
  let victoria = toDay(year, 4, 24)
  while (dow(victoria) !== 1) victoria--
  return new Map<number, string>([
    [toDay(year, 0, 1), "New Year's Day"],
    [nthMonday(1, 3), 'Family Day'],
    [easter(year) - 2, 'Good Friday'],
    [victoria, 'Victoria Day'],
    [toDay(year, 6, 1), 'Canada Day'],
    [nthMonday(8, 1), 'Labour Day'],
    [nthMonday(9, 2), 'Thanksgiving'],
    [toDay(year, 11, 25), 'Christmas'],
    [toDay(year, 11, 26), 'Boxing Day'],
  ])
}

function Calendar({ model }: { model: Model }) {
  const finish = model.plan.finishLine!
  const day = finish.fact.value as number
  const date = new Date(day * DAY)
  const [year, month] = [date.getUTCFullYear(), date.getUTCMonth()]
  const first = toDay(year, month, 1)
  const length = toDay(year, month + 1, 1) - first
  const contested = finish.row.status === 'conflict'
  const other = contested ? ((finish.side === 'a' ? finish.row.b : finish.row.a)!.value as number) : null
  const [lo, hi] = other === null ? [day, day] : [Math.min(day, other), Math.max(day, other)]
  const holidays = ontarioHolidays(year)
  const notes = new Map<number, string>()
  for (const line of model.plan.lines) {
    if (line.row.kind === 'date' && line !== finish) notes.set(line.fact.value as number, line.row.label)
  }
  const holidayBetween = [...holidays].find(([d]) => d > lo && d <= hi)

  return (
    <figure className="calendar">
      <figcaption>
        <b>{date.toLocaleDateString('en-CA', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</b>
        <span>
          {finish.row.label} on a {date.toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' })}
        </span>
      </figcaption>
      <div className="calendar-grid" role="img" aria-label={`${finish.row.label} is ${fmtDate(day, true)}`}>
        {WEEKDAYS.map((w) => (
          <span key={w} className="calendar-dow" data-n={w} />
        ))}
        {Array.from({ length: dow(first) }, (_, i) => (
          <span key={`lead${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const d = first + i
          const cls = [
            'calendar-day',
            dow(d) === 0 || dow(d) === 6 ? 'is-weekend' : '',
            holidays.has(d) ? 'is-holiday' : '',
            d > lo && d < hi ? 'is-between' : '',
            d === other ? 'is-other' : '',
            d === day ? 'is-finish' : '',
          ]
          return (
            <span key={d} className={cls.join(' ')}>
              <i data-n={i + 1} />
              {(holidays.get(d) || notes.get(d) || (d === day && finish.row.label)) && (
                <em>{d === day ? finish.row.label : (holidays.get(d) ?? notes.get(d))}</em>
              )}
              {d === day && (
                <svg key={day} className="calendar-ring" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path pathLength={1} d="M52 7C24 4 6 24 8 52s24 43 47 41 40-22 38-48S70 6 42 9" />
                </svg>
              )}
            </span>
          )
        })}
      </div>
      {other !== null && (
        <p className="fine">
          {plural(hi - lo, 'day')} apart
          {holidayBetween ? `, ${holidayBetween[1]} (${fmtDate(holidayBetween[0])}) in between` : ''}. Ontario public holidays.
        </p>
      )}
    </figure>
  )
}

function Tape({ model }: { model: Model }) {
  const { plan } = model
  const top = Math.max(1, ...plan.budgetLines.flatMap((l) => [l.row.a, l.row.b].map((f) => (f ? (f.value as number) : 0))))
  return (
    <figure className="tape">
      <figcaption>Budget</figcaption>
      <ul>
        {plan.budgetLines.map((line) => {
          const value = line.fact.value as number
          const otherFact = line.row.status === 'conflict' ? (line.side === 'a' ? line.row.b : line.row.a) : null
          const other = otherFact ? (otherFact.value as number) : null
          return (
            <li key={line.row.key} className={other !== null ? (line.settled ? 'is-settled' : 'is-open') : ''}>
              <span className="tape-label">{line.row.label}</span>
              <span className="tape-value">
                <Rolling value={value} format={fmtMoney} />
              </span>
              <span className="tape-bar">
                {other !== null && <i className="tape-ghost" style={{ '--f': other / top } as React.CSSProperties} />}
                <i className="tape-fill" style={{ '--f': value / top } as React.CSSProperties} />
              </span>
            </li>
          )
        })}
      </ul>
      <p className="tape-total">
        <span>
          Total <small>{totalNote(model)}</small>
        </span>
        <b>
          {model.budgetScope === 'unverified' ? 'Withheld' : fmtMoney(plan.budget)}
        </b>
      </p>
    </figure>
  )
}

export function Cost({ model, onDecide }: { model: Model; onDecide: (key: string, side: Side | null) => void }) {
  const { plan } = model
  const movers = plan.lines.filter((l) => l.row.status === 'conflict' && (l.row.kind === 'date' || l.row.kind === 'money'))
  const [ref, seen] = useSeen<HTMLElement>()
  if (!plan.finishLine && !plan.budgetLines.length) return null
  const { dollars, days } = model.swing

  return (
    <section ref={ref} className={`band cost${seen ? ' in-view' : ''}`} aria-labelledby="cost-h">
      <div className="band-head">
        <h2 id="cost-h">
          {dollars || days
            ? `${[dollars ? fmtMoney(dollars) : '', days ? plural(days, 'day') : ''].filter(Boolean).join(' and ')} ride on the answer.`
            : 'What the plan adds up to.'}
        </h2>
        {movers.length > 0 ? (
          <div className="cost-controls">
            {movers.map((line) => (
              <div key={line.row.key} className="cost-control on-paper">
                <span>{line.row.label}</span>
                <Choice line={line} model={model} onDecide={onDecide} />
              </div>
            ))}
          </div>
        ) : (
          <p className="band-sub">{undisputed(plan, model.notRead.length)}</p>
        )}
      </div>
      <div className="cost-grid">
        {plan.finishLine && <Calendar model={model} />}
        {plan.budgetLines.length > 0 && <Tape model={model} />}
      </div>
    </section>
  )
}
