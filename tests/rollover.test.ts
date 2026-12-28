import { describe, expect, it } from 'vitest'
import type { StudyTask } from '../src/types'
import { deferTask, deferToday, needsIntervention, rolloverOverdue, undoRollover } from '../src/utils/rollover'

const options = { today: '2026-01-01', now: 1234, mode: 'auto' } as const
const task: StudyTask = {
  id: 't1', title: '求导', subject: 'math', status: 'pending', originalDate: '2025-12-12',
  targetDate: '2025-12-29', rolloverCount: 2, priority: 'high', createdAt: 1,
  linkedNoteId: 'n1', linkedCardSubject: 'math', linkedAppId: 'a1', parentTaskId: 't0',
}
const change = rolloverOverdue([task], [], options).changes[0]!

describe('rollover', () => {
  it('moves a multi-day overdue task once without changing its key, links or original date', () => {
    expect(change.task).toEqual({ ...task, targetDate: options.today, rolloverCount: 3 })
    expect(change.event).toMatchObject({
      taskId: 't1', taskTitle: '求导', fromDate: '2025-12-29', toDate: options.today, reason: 'auto',
    })
    expect(task.rolloverCount).toBe(2)
    expect(task.targetDate).toBe('2025-12-29')
  })
  it('excludes today, future, completed, archived and backlog', () => {
    const result = rolloverOverdue([
      { ...task, targetDate: options.today }, { ...task, targetDate: '2026-01-03' },
      { ...task, status: 'completed' }, { ...task, status: 'archived' }, { ...task, status: 'backlog' },
    ], [], options)
    expect(result.changes).toEqual([])
    expect(result.lastRolloverCheckDate).toBe(options.today)
  })
  it('deduplicates repeated IDs, persisted dates and replayed events independently', () => {
    expect(rolloverOverdue([task, task], [], options).changes).toHaveLength(1)
    expect(rolloverOverdue([task], [], { ...options, lastRolloverCheckDate: options.today }).changes).toEqual([])
    expect(rolloverOverdue([task], [change.event], options).changes).toEqual([])
    expect(rolloverOverdue([change.task], [], options).changes).toEqual([])
  })
  it('offers manual candidates without writing and supports multiple selections in batches', () => {
    const manual = { ...options, mode: 'manual' } as const
    const tasks = [task, { ...task, id: 't2' }]
    const preview = rolloverOverdue(tasks, [], manual)
    expect(preview.candidates).toEqual(tasks)
    expect(preview.changes).toEqual([])
    const first = rolloverOverdue(tasks, [], { ...manual, selectedIds: ['t2', 't2', 'missing'] })
    expect(first.changes.map(c => c.event)).toMatchObject([{ taskId: 't2', reason: 'manual' }])
    expect(first.candidates).toEqual([task])
    expect(first.lastRolloverCheckDate).toBeUndefined()
    const second = rolloverOverdue(tasks, [first.changes[0]!.event], { ...manual, selectedIds: ['t1', 't2'] })
    expect(second.changes.map(c => c.task.id)).toEqual(['t1'])
    expect(second.lastRolloverCheckDate).toBe(options.today)
  })
  it('undo restores the prior state once and blocks reapplication until tomorrow', () => {
    const undone = undoRollover(change.task, change.event, 2000)!
    expect(undone.task).toEqual(task)
    expect(undone.event.undoneAt).toBe(2000)
    expect(undoRollover(undone.task, undone.event, 3000)).toBeNull()
    expect(rolloverOverdue([undone.task], [undone.event], options).changes).toEqual([])
    const next = rolloverOverdue([undone.task], [undone.event], { ...options, today: '2026-01-02' })
    expect(next.changes).toHaveLength(1)
  })
  it('does not undo a different, completed or later deferred task', () => {
    expect(undoRollover({ ...change.task, id: 'x' }, change.event, 3000)).toBeNull()
    expect(undoRollover({ ...change.task, status: 'completed' }, change.event, 3000)).toBeNull()
    const deferred = deferTask(change.task, options.today, 2000)
    expect(undoRollover(deferred.task, change.event, 3000)).toBeNull()
  })
  it('flags active tasks from the third rollover', () => {
    expect(needsIntervention(task)).toBe(false)
    expect(needsIntervention(change.task)).toBe(true)
    expect(needsIntervention({ ...task, rolloverCount: 4 })).toBe(true)
    expect(needsIntervention({ ...change.task, status: 'backlog' })).toBe(false)
  })
  it('defers only today’s pending tasks to tomorrow or a chosen future date', () => {
    const batch = deferToday([task, change.task, { ...change.task, status: 'completed' }], options.today, 2000)
    expect(batch).toHaveLength(1)
    expect(batch[0]?.event).toMatchObject({ reason: 'manual', fromDate: options.today, toDate: '2026-01-02' })
    expect(deferTask(change.task, options.today, 2000, '2026-01-20').task.targetDate).toBe('2026-01-20')
    expect(() => deferTask(change.task, options.today, 2000, options.today)).toThrow()
  })
})
