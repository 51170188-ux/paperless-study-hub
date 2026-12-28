import type { ReviewLog, StudyTask } from '../types'
import { addDays, formatLocalDate } from './date'

export function studyStats(logs: ReviewLog[], tasks: StudyTask[], today: string) {
  const counts = new Map<string, number>()
  const active = new Set<string>()
  for (const log of logs) {
    counts.set(log.reviewDate, (counts.get(log.reviewDate) ?? 0) + 1)
    active.add(log.reviewDate)
  }
  for (const task of tasks) {
    if (task.status === 'completed' && task.completedAt != null)
      active.add(formatLocalDate(new Date(task.completedAt)))
  }
  let day = active.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (active.has(day)) {
    streak++
    day = addDays(day, -1)
  }
  const days = Array.from({ length: 30 }, (_, i) => {
    const date = addDays(today, i - 29)
    return { date, count: counts.get(date) ?? 0 }
  })
  return { streak, days, active }
}

export function taskSummary(tasks: StudyTask[], date: string) {
  const list = tasks
    .filter((task) => task.targetDate === date && ['pending', 'completed'].includes(task.status))
    .sort(
      (a, b) =>
        Number(a.status === 'completed') - Number(b.status === 'completed') ||
        (a.dueTime ?? '25').localeCompare(b.dueTime ?? '25') ||
        a.createdAt - b.createdAt,
    )
  const done = list.filter((task) => task.status === 'completed').length
  const minutes = list.reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0)
  return { list, done, minutes, percent: list.length ? Math.round((100 * done) / list.length) : 0 }
}

export function tags(value: string) {
  return [
    ...new Set(
      value
        .trim()
        .split(/[，,\s]+/)
        .filter(Boolean),
    ),
  ]
}
export function clock(ms: number) {
  const time = new Date(ms)
  return [time.getHours(), time.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}
export function monthGrid(date: string) {
  const first = date.slice(0, 7) + '-01'
  const weekday = new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1).getDay()
  return Array.from({ length: 42 }, (_, i) => addDays(first, i - ((weekday + 6) % 7)))
}
