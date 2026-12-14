import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { Side } from '../engine/pair'
import type { Line } from '../engine/plan'
import type { Model } from '../model'

const DAY = 86_400_000

/** Whole dollars as they are; cents whenever the amount has them. */
export const fmtMoney = (n: number) =>
  '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
export const fmtDate = (day: number, withYear = false) =>
  new Date(day * DAY).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
    year: withYear ? 'numeric' : undefined,
    timeZone: 'UTC',
  })
/** `years` is the model's flag: dates carry their year when two of them could otherwise look the same. */
export const fmtValue = (kind: string, value: number | string, years: boolean) =>
  kind === 'money' ? fmtMoney(value as number) : kind === 'date' ? fmtDate(value as number, years) : String(value)
export const fmtTime = (ms: number) =>
  new Date(ms).toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit', second: '2-digit' })
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

const motionQuery = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
export function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      motionQuery?.addEventListener('change', cb)
      return () => motionQuery?.removeEventListener('change', cb)
    },
    () => motionQuery?.matches ?? false,
  )
}

/** True once the element has scrolled into view. Used to start a section's motion when someone can see it. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { threshold: 0.15 })
    observer.observe(el)
    return () => observer.disconnect()
  }, [seen])
  return [ref, seen] as const
}

/** A number that counts its way to the next value instead of jumping. */
export function Rolling({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(value)
  const at = useRef(value)
  useEffect(() => {
    if (reduced || at.current === value) {
      at.current = value
      setShown(value)
      return
    }
    const from = at.current
    const start = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 560)
      at.current = p < 1 ? from + (value - from) * (1 - Math.pow(1 - p, 4)) : value
      setShown(at.current)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, reduced])
  // Whole steps on the way, the exact value (cents and all) once it arrives.
  return <>{format(shown === value ? value : Math.round(shown))}</>
}

/** The two values of one disagreement, as a pair of buttons. Tapping one is the PM's decision. */
export function Choice({
  line,
  model: { names, years },
  onDecide,
}: {
  line: Line
  model: Pick<Model, 'names' | 'years'>
  onDecide: (key: string, side: Side | null) => void
}) {
  return (
    <span className="choice">
      {(['a', 'b'] as const).map((side) => {
        const fact = line.row[side]!
        const picked = line.side === side
        const state = picked ? (line.settled ? 'confirmed' : 'proposed') : 'passed'
        const shown = fmtValue(line.row.kind, fact.value, years)
        return (
          <button
            key={side}
            type="button"
            className={`chip chip-${state}`}
            aria-pressed={picked && line.settled}
            aria-label={`${line.row.label}: ${shown} from the ${names[side]}. ${
              picked && line.settled ? 'Confirmed, press to undo' : 'Press to confirm'
            }`}
            onClick={() => onDecide(line.row.key, picked && line.settled ? null : side)}
          >
            {shown}
          </button>
        )
      })}
    </span>
  )
}

/** A small "where this came from" line for anything taken from their site. */
export function Source({ url, read, children }: { url: string; read: string; children: React.ReactNode }) {
  return (
    <span className="source">
      {children}{' '}
      <a href={url} target="_blank" rel="noreferrer">
        {new URL(url).hostname}
      </a>
      , read {read}
    </span>
  )
}

export interface Crop {
  x: number
  y: number
  w: number
  h: number
}

/** A window onto part of an image that lives on their server. Nothing is copied: the browser fetches it from them. */
export function CropOf({ url, fullW, crop, alt, onError }: { url: string; fullW: number; crop: Crop; alt: string; onError: () => void }) {
  return (
    <span className="crop" style={{ aspectRatio: `${crop.w} / ${crop.h}` }}>
      <img
        src={url}
        alt={alt}
        style={{ width: `${(fullW / crop.w) * 100}%`, left: `${(-crop.x / crop.w) * 100}%`, top: `${(-crop.y / crop.h) * 100}%` }}
        onError={onError}
      />
    </span>
  )
}
