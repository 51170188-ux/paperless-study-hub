// Rank exact substrings ahead of ordered, possibly separated characters.
export function matchScore(source: string, query: string) {
  const target = source.toLowerCase()
  const needle = query.toLowerCase().replace(/\s/g, '')
  if (!needle) return 0
  const pos = target.indexOf(needle)
  if (pos >= 0) return pos === 0 ? 0 : 1 + pos / (1 + target.length)
  let cursor = 0
  for (const char of needle) {
    const index = target.indexOf(char, cursor)
    if (index < 0) return Infinity
    cursor = index + char.length
  }
  return 2 + cursor
}
