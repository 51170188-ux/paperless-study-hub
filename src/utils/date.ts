import type { LocalDate } from '../types'

const pad = (n: number) => String(n).padStart(2, '0')

export function formatLocalDate(value: Date): LocalDate {
  const year = value.getFullYear()
  if (!Number.isFinite(year) || year < 0 || year > 9999) throw new RangeError('日期超出范围')
  return `${String(year).padStart(4, '0')}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`
}

export function parseLocalDate(value: LocalDate): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('需要 YYYY-MM-DD 日期')
  const date = new Date(0)
  date.setHours(0, 0, 0, 0)
  date.setFullYear(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8)))
  if (formatLocalDate(date) !== value) throw new RangeError('日期不存在')
  return date
}

export function addDays(value: LocalDate, days: number): LocalDate {
  if (!Number.isInteger(days)) throw new RangeError('天数必须为整数')
  const date = parseLocalDate(value)
  date.setDate(date.getDate() + days)
  return formatLocalDate(date)
}

// Calendar difference (end - start), independent of 23/25-hour DST days.
export function diffDays(start: LocalDate, end: LocalDate): number {
  function localNoon(value: LocalDate) {
    const date = parseLocalDate(value)
    date.setHours(12)
    return date.getTime() - date.getTimezoneOffset() * 60_000
  }
  return Math.round((localNoon(end) - localNoon(start)) / 86_400_000)
}

export function getTodayLocal(now = new Date()): LocalDate {
  return formatLocalDate(now)
}
