import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { StudyDatabase } from '../src/db/database'
import { checkRollover, undoEvent } from '../src/db/rollover'
import { seedDatabase } from '../src/db/seed'
import { isSafeUrl } from '../src/utils/url'

let db: StudyDatabase
const now = new Date(2026, 0, 1, 12)
beforeEach(() => { db = new StudyDatabase('test-study') })
afterEach(async () => { await db.delete() })

it('seeds one consistent set under concurrent startup', async () => {
  const result = await Promise.all([seedDatabase(db, now), seedDatabase(db, now)])
  expect(result.filter(Boolean)).toHaveLength(1)
  expect(db.verno).toBe(1)
  expect(await db.notes.count()).toBe(2)
  expect(await db.flashcards.count()).toBe(4)
  expect(await db.flashcards.where('type').equals('cloze').count()).toBe(1)
  expect(await db.tasks.count()).toBe(5)
  expect(await db.tasks.orderBy('targetDate').uniqueKeys()).toEqual(['2025-12-31', '2026-01-01'])
  expect(await db.tasks.where('rolloverCount').equals(2).count()).toBe(1)
  expect(await db.rolloverEvents.count()).toBe(1)
  const apps = await db.studyApps.toArray()
  expect(apps).toHaveLength(3)
  expect(apps.every(app => isSafeUrl(app.url))).toBe(true)
})

it('does not populate a database with only an attachment', async () => {
  await db.attachments.add({
    id: 'pdf', createdAt: 1, name: 'paper.pdf', mimeType: 'application/pdf',
    tags: [], subject: 'math', blob: new Blob(['abc']), size: 3,
  })
  expect(await seedDatabase(db, now)).toBe(false)
  expect(await db.notes.count()).toBe(0)
  expect(await (await db.attachments.get('pdf'))?.blob.text()).toBe('abc')
})

it('commits changes once across competing checks, and records an undo atomically', async () => {
  await seedDatabase(db, now)
  const options = { today: '2026-01-02', now: now.getTime() + 86400000, mode: 'auto' } as const
  const results = await Promise.all([checkRollover(db, options), checkRollover(db, options)])
  const changes = results.flatMap(result => result.changes)
  expect(changes).toHaveLength(4)
  expect(await db.tasks.count()).toBe(5)
  expect(await db.rolloverEvents.count()).toBe(5)
  const { event, task } = changes[0]!
  expect(await undoEvent(db, event.id, options.now + 100)).toBe(true)
  expect(await undoEvent(db, event.id, options.now + 200)).toBe(false)
  expect(await db.tasks.get(task.id)).toMatchObject({
    targetDate: '2026-01-01', rolloverCount: task.rolloverCount - 1,
  })
  expect((await checkRollover(db, options)).changes).toHaveLength(0)
})

it('rolls back task updates if the event insert fails', async () => {
  await seedDatabase(db, now)
  db.rolloverEvents.hook('creating', () => { throw new Error('quota') })
  await expect(checkRollover(db, { today: '2026-01-03', now: 12345, mode: 'auto' })).rejects.toThrow('quota')
  expect(await db.tasks.where('targetDate').equals('2026-01-03').count()).toBe(0)
  expect(await db.rolloverEvents.count()).toBe(1)
})
