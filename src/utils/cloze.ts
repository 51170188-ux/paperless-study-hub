export type ClozePart =
  | { type: 'text'; text: string }
  | { type: 'cloze'; index: number; answer: string; hint?: string }

export function parseCloze(source: string): ClozePart[] {
  const parts: ClozePart[] = []
  const pattern = /\{\{c([1-9]\d*)::([^{}]+?)\}\}/g
  let cursor = 0
  for (const match of source.matchAll(pattern)) {
    const index = Number(match[1])
    const [answer, ...hints] = match[2]!.split('::')
    if (!answer?.trim() || !Number.isSafeInteger(index)) continue
    if (match.index > cursor) parts.push({ type: 'text', text: source.slice(cursor, match.index) })
    const hint = hints.join('::').trim()
    parts.push({ type: 'cloze', index, answer: answer.trim(), ...(hint && { hint }) })
    cursor = match.index + match[0].length
  }
  if (cursor < source.length) parts.push({ type: 'text', text: source.slice(cursor) })
  return parts
}

export function maskCloze(source: string, index?: number): string {
  return parseCloze(source).map(part => {
    if (part.type === 'text') return part.text
    return index === undefined || part.index === index ? `[${part.hint || '…'}]` : part.answer
  }).join('')
}
