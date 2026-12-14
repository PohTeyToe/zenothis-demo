// Reads a .docx or text file into plain text, in the browser.
// A .docx is a zip; the words live in word/document.xml. No library needed:
// find that one entry, inflate it with the platform's DecompressionStream, walk the paragraphs.

import { fileText } from './pages'

async function inflateRaw(bytes: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Response(stream).arrayBuffer()
}

async function zipEntry(buffer: ArrayBuffer, wanted: string): Promise<string> {
  const view = new DataView(buffer)
  let end = buffer.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip file')
  let at = view.getUint32(end + 16, true)
  const count = view.getUint16(end + 10, true)
  const decoder = new TextDecoder()
  for (let i = 0; i < count && view.getUint32(at, true) === 0x02014b50; i++) {
    const method = view.getUint16(at + 10, true)
    const size = view.getUint32(at + 20, true)
    const nameLen = view.getUint16(at + 28, true)
    const skip = view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
    const local = view.getUint32(at + 42, true)
    const name = decoder.decode(new Uint8Array(buffer, at + 46, nameLen))
    if (name === wanted) {
      const dataAt = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
      const data = new Uint8Array(buffer, dataAt, size)
      if (method === 0) return decoder.decode(data)
      if (method === 8) return decoder.decode(await inflateRaw(data))
      throw new Error('unsupported compression')
    }
    at += 46 + nameLen + skip
  }
  throw new Error(`${wanted} not found`)
}

function paragraphText(p: Element): string {
  let line = ''
  for (const node of p.getElementsByTagName('*')) {
    if (node.tagName === 'w:t') line += node.textContent ?? ''
    else if (node.tagName === 'w:tab') line += ' '
    else if (node.tagName === 'w:br') line += '\n'
  }
  return line
}

/** Paragraphs become lines. A table row becomes one line, cells joined by " | ". A two-cell row reads as label and value. */
export function documentXmlToText(xml: string): string {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const lines: string[] = []
  const visit = (node: Element) => {
    for (const child of node.children) {
      if (child.tagName === 'w:p') lines.push(paragraphText(child))
      else if (child.tagName === 'w:tbl') {
        for (const row of child.children) {
          if (row.tagName !== 'w:tr') continue
          const cells = [...row.children].filter((c) => c.tagName === 'w:tc')
          lines.push(cells.map((c) => [...c.getElementsByTagName('w:p')].map(paragraphText).join(' ').trim()).join(' | '))
        }
      } else visit(child)
    }
  }
  visit(doc.documentElement)
  return lines.join('\n')
}

export async function fileToText(file: File): Promise<string> {
  const isDocx = /\.docx$/i.test(file.name)
  if (!isDocx && !file.type.startsWith('text/') && !/\.(txt|md)$/i.test(file.name)) {
    throw new Error('unsupported file type')
  }
  const text = isDocx
    ? documentXmlToText(await zipEntry(await file.arrayBuffer(), 'word/document.xml'))
    : await file.text()
  return fileText(text)
}
