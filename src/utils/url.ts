const protocols = new Set(['https:', 'http:', 'obsidian:', 'anki:'])

export function isSafeUrl(value: string): boolean {
  if (typeof value !== 'string' || /[\p{Cc}\\]/u.test(value)) return false
  const input = value.trim()
  if (!/^[a-z]+:\/\/[^/?#\s]/i.test(input)) return false
  try {
    const url = new URL(input)
    return protocols.has(url.protocol) && !!url.hostname && !url.username && !url.password
  } catch {
    return false
  }
}
