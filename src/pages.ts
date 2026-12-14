// The two pages on the desk, and where each one came from.

export interface Page {
  text: string
  /** A sample stays a sample however it is edited. Only a file the visitor brings replaces it. */
  origin: 'sample' | 'upload'
  fileName?: string
}

/** The small label beside a page. Every page that started as my sample says so. */
export function pageNote(page: Page, sampleText: string): string {
  if (page.origin === 'upload') return `${page.fileName ?? 'Your file'}, read in your browser`
  return page.text === sampleText ? 'Sample, made up' : 'Sample, edited by you'
}

const MAX_CHARS = 20_000

/**
 * Text from outside, made plain: one kind of line break, one kind of space, straight quotes, a plain hyphen,
 * nothing invisible, no space at the end of a line. A pasted clipboard and an uploaded file both come through here.
 */
export function tidy(raw: string): string {
  return raw
    .replace(/\r\n?|[\u2028\u2029\u0085\v\f]/g, '\n')
    .replace(/[\u200b\u200c\u200d\u2060\ufeff\u00ad]/g, '')
    .replace(/[\t\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/g, ' ')
    .replace(/[\u2018\u2019\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201f]/g, '"')
    .replace(/[\u2010\u2011]/g, '-')
    .replace(/ +$/gm, '')
}

/** A whole document from outside: cleaned, long gaps closed, no blank lines around it, and not endless. */
export const fileText = (raw: string) => tidy(raw).replace(/\n{3,}/g, '\n\n').trim().slice(0, MAX_CHARS)

/** A paste over characters start to end of a page. Over the whole page it is that document, exactly as an upload would read. */
export function pasteInto(text: string, start: number, end: number, clip: string): { text: string; caret: number } {
  if (start <= 0 && end >= text.length) {
    const whole = fileText(clip)
    return { text: whole, caret: whole.length }
  }
  const head = text.slice(0, start) + tidy(clip)
  return { text: head + text.slice(end), caret: head.length }
}

/**
 * Text a browser is about to put into a page in one piece (dictation, autofill, a script). Where `tidy` finds a
 * line break in it, it goes in as a paste does. One line is left to the browser, so typing is untouched.
 */
export const insertInto = (text: string, start: number, end: number, data: string) =>
  tidy(data).includes('\n') ? pasteInto(text, start, end, data) : null

/**
 * A page's text after an edit that was not a paste. A script can put text in without the browser saying so first, and
 * leave a line separator the reader does not split on. Only a page that holds one is rewritten. It is cleaned by `tidy`
 * on each side of the caret, so the caret stays after the same text, a space just before it included. Otherwise null:
 * the text stays exactly as typed.
 */
export function relined(text: string, caret: number): { text: string; caret: number } | null {
  if (!text.split('\n').some((line) => tidy(line).includes('\n'))) return null
  // The mark stands for whatever is typed next, so `tidy` does not take a space before the caret for the end of a line.
  const head = tidy(text.slice(0, caret) + '|').slice(0, -1)
  return { text: head + tidy(text.slice(caret)), caret: head.length }
}
