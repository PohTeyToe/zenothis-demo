// The parts of the engine, in the order a page passes through them.
// Headings and counts on the page are built from this list.

export const PIPELINE = [
  { id: 'read', name: 'Read', file: 'engine/read.ts', entry: 'function strict(', note: 'Reads only the listed fields. A model could read instead; the same check would still decide.' },
  { id: 'pair', name: 'Pair', file: 'engine/pair.ts', entry: 'export function pair(', note: 'One row per listed field.' },
  { id: 'plan', name: 'Plan', file: 'engine/plan.ts', entry: 'export function buildPlan(', note: 'A rule proposes, a person decides.' },
  { id: 'sign', name: 'Record', file: 'engine/ledger.ts', entry: 'export function entryState(', note: 'An approval covers only the lines it saw.' },
  { id: 'check', name: 'Check', file: 'engine/check.ts', entry: 'export function checkQuote(', note: 'Passes a whole line or an exact value. Nothing else.' },
] as const

export const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']
export const numberWord = (n: number) => NUMBER_WORDS[n] ?? String(n)
export const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

export const partsTitle = (n: number) => `${capital(numberWord(n))} small part${n === 1 ? '' : 's'}.`
