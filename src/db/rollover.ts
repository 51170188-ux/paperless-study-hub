import type { Id, Timestamp } from '../types'
import { rolloverOverdue, undoRollover, type RolloverOptions } from '../utils/rollover'
import type { StudyDatabase } from './database'

/** Read and write in one transaction, including across simultaneous tabs. */
export function checkRollover(db: StudyDatabase, options: RolloverOptions) {
  return db.transaction('rw', db.tasks, db.rolloverEvents, async () => {
    const tasks = await db.tasks.where('[status+targetDate]')
      .between(['pending', ''], ['pending', options.today], true, false).toArray()
    const history = await db.rolloverEvents.where('checkedOn').equals(options.today).toArray()
    const result = rolloverOverdue(tasks, history, options)
    if (result.changes.length) {
      await db.tasks.bulkPut(result.changes.map(change => change.task))
      await db.rolloverEvents.bulkAdd(result.changes.map(change => change.event))
    }
    return result
  })
}

export function undoEvent(db: StudyDatabase, eventId: Id, now: Timestamp) {
  return db.transaction('rw', db.tasks, db.rolloverEvents, async () => {
    const event = await db.rolloverEvents.get(eventId)
    if (!event) return false
    const task = await db.tasks.get(event.taskId)
    if (!task) return false
    const change = undoRollover(task, event, now)
    if (!change) return false
    await db.tasks.put(change.task)
    await db.rolloverEvents.put(change.event)
    return true
  })
}
