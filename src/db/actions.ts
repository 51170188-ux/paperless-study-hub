import type { Table } from 'dexie'
import type { Flashcard, Rating, StudyTask, ReviewSchedule } from '../types'
import { reviewCard } from '../utils/sm2'
import { deferTask, undoRollover } from '../utils/rollover'
import { db } from './database'

export class UserError extends Error {}
export const id = () => crypto.randomUUID()
export function grade(card: Flashcard, rating: Rating, today: string) {
  return db.transaction('rw', db.flashcards, db.reviewLogs, async () => {
    const current = await db.flashcards.get(card.id)
    if (!current || current.nextReviewDate > today || current.updatedAt !== card.updatedAt) return false
    const { easeFactor, intervalDays, repetitions, nextReviewDate } = current
    const before: ReviewSchedule = { easeFactor, intervalDays, repetitions, nextReviewDate }
    const after = reviewCard(before, rating, today)
    const now = Date.now()
    await db.flashcards.update(card.id, { ...after, updatedAt: now })
    await db.reviewLogs.add({
      id: id(),
      createdAt: now,
      cardId: current.id,
      subject: current.subject,
      reviewDate: today,
      rating,
      before,
      after,
      isDemo: current.isDemo,
    })
    return true
  })
}

export function postpone(tasks: StudyTask[], today: string, toDate: string) {
  return db.transaction('rw', db.tasks, db.rolloverEvents, async () => {
    const rows = await db.tasks.bulkGet(tasks.map((task) => task.id))
    const now = Date.now()
    const changes = rows.flatMap((task, i) => {
      if (!task || task.status !== 'pending' || task.targetDate !== tasks[i]?.targetDate) return []
      return [deferTask(task, today, now, toDate)]
    })
    await db.tasks.bulkPut(changes.map((c) => c.task))
    await db.rolloverEvents.bulkAdd(changes.map((c) => c.event))
    return changes.map((c) => c.event.id)
  })
}

export function undoBatch(ids: string[]) {
  return db.transaction('rw', db.tasks, db.rolloverEvents, async () => {
    let count = 0
    for (const key of ids) {
      const event = await db.rolloverEvents.get(key)
      if (!event) continue
      const task = await db.tasks.get(event.taskId)
      const change = task && undoRollover(task, event, Date.now())
      if (!change) continue
      await db.tasks.put(change.task)
      await db.rolloverEvents.put(change.event)
      count++
    }
    return count
  })
}

export function splitTask(parent: StudyTask, titles: string[]) {
  return db.transaction('rw', db.tasks, async () => {
    const task = await db.tasks.get(parent.id)
    if (!task || task.status !== 'pending' || titles.length < 2) throw new Error('Invalid split')
    const total = task.estimatedMinutes ?? 0
    const children = titles.map(
      (title, i): StudyTask => ({
        ...task,
        id: id(),
        title,
        parentTaskId: task.id,
        createdAt: Date.now() + i,
        originalDate: task.targetDate,
        rolloverCount: 0,
        isDemo: false,
        estimatedMinutes:
          Math.floor(total / titles.length) + (i < total % titles.length ? 1 : 0) || undefined,
      }),
    )
    await db.tasks.update(task.id, { status: 'archived' })
    await db.tasks.bulkAdd(children)
    return children
  })
}

export function removeNote(key: string) {
  return db.transaction('rw', db.notes, db.tasks, db.flashcards, db.attachments, async () => {
    await db.tasks.where('linkedNoteId').equals(key).modify({ linkedNoteId: undefined })
    await db.flashcards.where('linkedNoteId').equals(key).modify({ linkedNoteId: undefined })
    await db.attachments.where('noteId').equals(key).modify({ noteId: undefined })
    await db.notes.delete(key)
  })
}
export function removeFolder(key: string) {
  return db.transaction('rw', db.folders, db.notes, db.attachments, async () => {
    await db.notes.where('folderId').equals(key).modify({ folderId: undefined })
    await db.attachments.where('folderId').equals(key).modify({ folderId: undefined })
    await db.folders.where('parentId').equals(key).modify({ parentId: undefined })
    await db.folders.delete(key)
  })
}
export function removeSubject(key: string, target: string, warning: string) {
  return db.transaction('rw', db.tables, async () => {
    const tables: Table<{ subject: string }, string>[] = [
      db.folders,
      db.notes,
      db.attachments,
      db.flashcards,
      db.tasks,
      db.reviewLogs,
    ]
    const destination = target && target !== key && (await db.subjects.get(target))
    for (const table of tables) {
      const rows = table.where('subject').equals(key)
      if (await rows.count()) {
        if (!destination) throw new UserError(warning)
        await rows.modify({ subject: destination.id })
      }
    }
    const linked = db.tasks.where('linkedCardSubject').equals(key)
    if (await linked.count()) {
      if (!destination) throw new UserError(warning)
      await linked.modify({ linkedCardSubject: destination.id })
    }
    await db.subjects.delete(key)
  })
}
