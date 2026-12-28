import type { Id, LocalDate, RolloverEvent, StudyTask, Timestamp } from '../types'
import { addDays, parseLocalDate } from './date'

export interface RolloverOptions {
  today: LocalDate
  now: Timestamp
  mode: RolloverEvent['reason']
  lastRolloverCheckDate?: LocalDate
  selectedIds?: readonly Id[]
}

export function needsIntervention(task: StudyTask): boolean {
  return task.status === 'pending' && task.rolloverCount >= 3
}

/** A change replaces the existing row with the same key. All inputs stay immutable. */
function move(task: StudyTask, toDate: LocalDate, options: RolloverOptions) {
  const event: RolloverEvent = {
    id: JSON.stringify([task.id, options.now, task.targetDate, toDate]),
    taskId: task.id,
    taskTitle: task.title,
    fromDate: task.targetDate,
    toDate,
    reason: options.mode,
    checkedOn: options.today,
    createdAt: options.now,
    isDemo: task.isDemo,
  }
  return {
    task: { ...task, targetDate: toDate, rolloverCount: task.rolloverCount + 1 },
    event,
  }
}

export function rolloverOverdue(
  tasks: readonly StudyTask[],
  history: readonly RolloverEvent[],
  options: RolloverOptions,
) {
  const { today, mode, selectedIds, lastRolloverCheckDate } = options
  parseLocalDate(today)
  // Manual confirmation can be split across batches. An undo is still a decision for today.
  const checked = mode === 'auto' && lastRolloverCheckDate === today
  const handled = new Set(history.filter(e => e.checkedOn === today && e.toDate === today)
    .map(e => e.taskId))
  const selected = new Set(selectedIds)
  const candidates: StudyTask[] = []
  const changes: ReturnType<typeof move>[] = []
  if (!checked) {
    for (const task of tasks) {
      if (task.status !== 'pending' || task.targetDate >= today || handled.has(task.id)) continue
      handled.add(task.id)
      if (mode === 'manual' && !selected.has(task.id)) candidates.push(task)
      else changes.push(move(task, today, options))
    }
  }
  return {
    changes,
    candidates,
    lastRolloverCheckDate: mode === 'auto' || !candidates.length ? today : lastRolloverCheckDate,
  }
}

export function deferTask(task: StudyTask, today: LocalDate, now: Timestamp, toDate = addDays(today, 1)) {
  parseLocalDate(toDate)
  if (task.status !== 'pending' || toDate <= today || toDate <= task.targetDate) {
    throw new RangeError('只能将待办顺延到更晚的未来日期')
  }
  return move(task, toDate, { today, now, mode: 'manual' })
}

export function deferToday(tasks: readonly StudyTask[], today: LocalDate, now: Timestamp) {
  return tasks.filter(task => task.targetDate === today && task.status === 'pending')
    .map(task => deferTask(task, today, now))
}

export function undoRollover(task: StudyTask, event: RolloverEvent, now: Timestamp) {
  if (task.id !== event.taskId || event.undoneAt !== undefined || task.targetDate !== event.toDate ||
      task.status !== 'pending' || task.rolloverCount < 1) return null
  return {
    task: { ...task, targetDate: event.fromDate, rolloverCount: task.rolloverCount - 1 },
    event: { ...event, undoneAt: now },
  }
}
