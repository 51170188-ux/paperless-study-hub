import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { db } from '../src/db/database'
import { seedDatabase } from '../src/db/seed'
import {
  grade,
  postpone,
  undoBatch,
  splitTask,
  removeFolder,
  removeSubject,
  removeNote,
} from '../src/db/actions'
import { monthGrid, studyStats, taskSummary, tags } from '../src/utils/study'
import { addDays } from '../src/utils/date'

const today = '2026-01-01'
const tomorrow = addDays(today, 1)
beforeEach(async () => {
  await db.open()
  await seedDatabase(db, new Date(2026, 0, 1, 9))
})
afterEach(async () => {
  await db.delete()
})

it('commits SM-2 and its immutable before/after log once, even for two tabs', async () => {
  const card = (await db.flashcards.get('demo-c3'))!
  const outcomes = await Promise.all([grade(card, 3, today), grade(card, 4, today)])
  expect(outcomes.filter(Boolean)).toHaveLength(1)
  const current = await db.flashcards.get(card.id)
  expect(await db.reviewLogs.toArray()).toMatchObject([
    {
      subject: card.subject,
      reviewDate: today,
      before: { repetitions: 0 },
      after: { repetitions: 1, nextReviewDate: current?.nextReviewDate },
    },
  ])
})
it('counts completed days, yesterday streaks, and review windows in local time', async () => {
  const tasks = await db.tasks.toArray()
  expect(studyStats([], tasks, today).streak).toBe(1)
  const card = (await db.flashcards.get('demo-c1'))!
  await grade(card, 1, today)
  const log = (await db.reviewLogs.toArray())[0]!
  const { days, streak } = studyStats([log, log, { ...log, reviewDate: addDays(today, -30) }], tasks, today)
  expect(streak).toBe(2)
  expect(days).toHaveLength(30)
  expect(days.reduce((n, d) => n + d.count, 0)).toBe(2)
  expect(studyStats([log], tasks, addDays(today, 2)).streak).toBe(0)
})
it('ignores deferred tasks in today totals and reverses the whole batch', async () => {
  const { list, minutes } = taskSummary(await db.tasks.toArray(), today)
  expect(list).toHaveLength(4)
  expect(minutes).toBe(50)
  const ids = await postpone(list, today, tomorrow)
  expect(ids).toHaveLength(4)
  expect(await postpone(list, today, tomorrow)).toEqual([])
  expect(taskSummary(await db.tasks.toArray(), today).list).toHaveLength(0)
  expect(await undoBatch(ids)).toBe(4)
  expect(await undoBatch(ids)).toBe(0)
  expect(taskSummary(await db.tasks.toArray(), today).minutes).toBe(minutes)
})
it('keeps the parent for history and distributes the full time without dropping links', async () => {
  const parent = (await db.tasks.get('demo-t2'))!
  const rows = await splitTask(parent, ['A', 'B', 'C'])
  expect(rows.map((r) => r.estimatedMinutes)).toEqual([4, 3, 3])
  expect(
    rows.every(
      (r) =>
        r.parentTaskId === parent.id && r.rolloverCount === 0 && r.linkedNoteId === parent.linkedNoteId,
    ),
  ).toBe(true)
  expect((await db.tasks.get(parent.id))?.status).toBe('archived')
  expect(taskSummary(await db.tasks.toArray(), today).minutes).toBe(50)
})
it('preserves note and blob records when a folder is removed', async () => {
  await db.attachments.add({
    id: 'pdf',
    createdAt: 0,
    blob: new Blob(['abc']),
    size: 3,
    name: 'demo.pdf',
    mimeType: 'application/pdf',
    subject: 'demo-math',
    tags: [],
    folderId: 'demo-analysis',
  })
  await removeFolder('demo-analysis')
  expect((await db.notes.get('demo-derivative'))?.folderId).toBeUndefined()
  expect(await (await db.attachments.get('pdf'))?.blob.text()).toBe('abc')
  expect((await db.attachments.get('pdf'))?.folderId).toBeUndefined()
})
it('requires a destination for nonempty subjects and remaps linked review targets', async () => {
  await expect(removeSubject('demo-math', '', 'choose')).rejects.toThrow('choose')
  expect(await db.subjects.count()).toBe(2)
  await removeSubject('demo-math', 'demo-english', 'choose')
  expect(await db.subjects.count()).toBe(1)
  expect(await db.tasks.get('demo-t3')).toMatchObject({
    subject: 'demo-english',
    linkedCardSubject: 'demo-english',
  })
  expect(await db.flashcards.where('subject').equals('demo-english').count()).toBe(4)
})
it('unlinks note references without deleting cards or tasks', async () => {
  await removeNote('demo-derivative')
  expect(await db.notes.count()).toBe(1)
  expect(await db.flashcards.count()).toBe(4)
  expect((await db.tasks.get('demo-t5'))?.linkedNoteId).toBeUndefined()
  expect((await db.flashcards.get('demo-c1'))?.linkedNoteId).toBeUndefined()
})
it('creates a Monday-first calendar across year and leap boundaries', () => {
  const grid = monthGrid(today)
  expect(grid[0]).toBe('2025-12-29')
  expect(grid.at(-1)).toBe('2026-02-08')
  expect(monthGrid('2024-02-10')).toContain('2024-02-29')
})
it('normalizes mixed Chinese and English tag separators', () => {
  expect(tags(' A，B, A  阅读')).toEqual(['A', 'B', '阅读'])
})
