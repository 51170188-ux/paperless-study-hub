export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}
export function jsonFile(data: unknown) {
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
}
