// Everything on the page that comes from Zenothis's public site, tied to the dated capture in /sources.
// A test checks that each quote below is in that capture word for word.

import capture from '../sources/zenothis-public-site.json'
import { tally } from './engine/read'

export const CAPTURE = capture

const from = (id: string, text: string) => {
  const excerpt = capture.excerpts.find((e) => e.id === id)!
  return { text, url: excerpt.url, read: excerpt.read }
}

export const QUOTES = {
  /** What their intake screen says it pulled out of two documents. */
  extracted: from(
    'intake-image',
    'Extracted 3 risks, 1 assumption, 9 dependencies, 14 action items, 8 timeline entries, 15 budget lines, 12 scope items, 5 constraints, 5 milestones, 4 stakeholders, and 8 requirements.',
  ),
  /** What the same screen says is waiting on a person. */
  pending: from('intake-image', 'approvals remain pending for 3 risks, 1 assumption, 1 dependency, 14 action items, and 4 budget entries.'),
  /** The figure on their home page that the extracted counts should add up to. */
  records: from('home-records', '84 project records from 2 documents'),
  rule: from('home-human-commits', 'Nothing changes the plan without approval.'),
} as const

/** The chips on their intake screen that ask for a conflict to be resolved: every such line of the saved text. */
export const CHIPS = capture.excerpts
  .find((e) => e.id === 'intake-image')!
  .text.split('\n')
  .filter((line) => /^Resolve .+ conflict$/.test(line))
  .map((line) => from('intake-image', line))

/** How many documents their home page says the records came from. */
export const THEIR_DOCUMENTS = tally(QUOTES.records.text).items.find((item) => item.tokens.includes('document'))!.value as number

/** Their screenshot. Loaded from their server when the page is viewed; never copied here. */
export const THEIR_IMAGES = [
  {
    url: 'https://staging.zenothis.ai/marketing-v2/assets/img/intake.jpg',
    alt: 'Their intake screen: two files uploaded, the counts Zeno extracted, the approvals still pending, and chips to resolve a budget entries conflict and a risks conflict.',
    fullW: 1800,
    /** The summary box and the chips under it, in image pixels. */
    crop: { x: 150, y: 312, w: 1512, h: 396 },
  },
] as const

export const SITE = capture.site
export const readOn = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
