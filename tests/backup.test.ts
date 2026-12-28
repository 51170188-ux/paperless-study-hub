import 'fake-indexeddb/auto'
import JSZip from 'jszip'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { db } from '../src/db/database'
import { seedDatabase } from '../src/db/seed'
import {
  createBackup,
  parseBackup,
  removeDemo,
  resetDatabase,
  restoreBackup,
  SettingsFailure,
} from '../src/db/backup'
import { readSettings, saveSettings } from '../src/db/settings'
import { backupSchema } from '../src/db/schema'
import { appKit, deleteApp, importKit, swapApps } from '../src/db/apps'
import type { BackupPayload } from '../src/types'

let stored: string | null
beforeEach(async () => {
  stored = null
  vi.stubGlobal('localStorage', {
    getItem: () => stored,
    setItem: (_: string, v: string) => {
      stored = v
    },
  })
  await db.open()
  await seedDatabase()
  saveSettings({
    theme: 'dark',
    lastPage: 'settings',
    initializedAt: Date.now(),
    filters: { planner: { subject: 'demo-math' } },
  })
})
afterEach(async () => {
  await db.delete()
  vi.unstubAllGlobals()
})
const snapshot = async () => JSON.parse(await (await createBackup(false)).text()) as BackupPayload

it('round trips records and preferences but never embeds blobs in JSON', async () => {
  await db.attachments.add({
    id: 'pdf',
    name: 'demo.pdf',
    subject: 'demo-math',
    tags: [],
    size: 3,
    createdAt: 10,
    mimeType: 'application/pdf',
    blob: new Blob(['abc']),
  })
  const file = await createBackup(false)
  const bundle = await parseBackup(file)
  expect(bundle.data.attachments).toBeUndefined()
  await resetDatabase()
  expect(readSettings().theme).toBe('paper')
  await restoreBackup(bundle, 'replace')
  expect(readSettings().theme).toBe('dark')
  expect(await db.attachments.count()).toBe(0)
  expect(await db.tasks.count()).toBe(5)
  expect(await db.rolloverEvents.count()).toBe(1)
})
it('round trips the original ZIP bytes and refuses a missing attachment', async () => {
  vi.stubGlobal('createImageBitmap', async () => ({ close: () => undefined }))
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
  await db.attachments.add({
    id: 'img',
    name: '图.png',
    subject: 'demo-english',
    tags: ['png'],
    size: bytes.length,
    createdAt: 3,
    mimeType: 'image/png',
    blob: new Blob([bytes], { type: 'image/png' }),
  })
  const full = await createBackup(true)
  const parsed = await parseBackup(full)
  await resetDatabase()
  await restoreBackup(parsed, 'replace')
  const image = await db.attachments.get('img')
  expect(new Uint8Array(await image!.blob.arrayBuffer())).toEqual(bytes)
  const zip = await JSZip.loadAsync(await full.arrayBuffer())
  zip.remove('attachments/0.bin')
  await expect(parseBackup(await zip.generateAsync({ type: 'blob' }))).rejects.toThrow()
})
it('preserves local-only rows and local preferences on merge', async () => {
  const bundle = await parseBackup(await createBackup(false))
  await db.notes.put({ ...bundle.data.notes[0]!, id: 'personal', isDemo: false })
  await db.notes.update(bundle.data.notes[0]!.id, { title: 'edited' })
  saveSettings({ theme: 'paper' })
  await restoreBackup(bundle, 'merge')
  expect(await db.notes.count()).toBe(3)
  expect((await db.notes.get(bundle.data.notes[0]!.id))?.title).toBe(bundle.data.notes[0]!.title)
  expect(readSettings().theme).toBe('paper')
})
it('aborts destructive replacement on a failed settings write', async () => {
  const bundle = await parseBackup(await createBackup(false))
  await db.tasks.update('demo-t2', { title: 'keep me' })
  vi.stubGlobal('localStorage', {
    getItem: () => stored,
    setItem: () => {
      throw new Error('quota')
    },
  })
  await expect(restoreBackup(bundle, 'replace')).rejects.toBeInstanceOf(SettingsFailure)
  expect((await db.tasks.get('demo-t2'))?.title).toBe('keep me')
})
it('rolls back all stores on an IndexedDB quota failure', async () => {
  const bundle = await parseBackup(await createBackup(false))
  await db.tasks.update('demo-t2', { title: 'keep local edit' })
  const fail = () => {
    throw new DOMException('full', 'QuotaExceededError')
  }
  db.tasks.hook('creating', fail)
  try {
    await expect(restoreBackup(bundle, 'replace')).rejects.toThrow()
  } finally {
    db.tasks.hook('creating').unsubscribe(fail)
  }
  expect((await db.tasks.get('demo-t2'))?.title).toBe('keep local edit')
  expect(await db.notes.count()).toBe(2)
})
it.each(['{', 'PKbroken', '{"version":1}'])(
  'rejects corrupt files without touching storage: %s',
  async (text) => {
    await expect(parseBackup(new Blob([text]))).rejects.toThrow()
    expect(await db.tasks.count()).toBe(5)
  },
)
it('rejects invalid dates, references, types, unknown keys, duplicate ids and active schemes', async () => {
  const data = await snapshot()
  const task = data.tasks[0]!
  for (const patch of [
    { targetDate: '2025-02-29' },
    { linkedAppId: 'missing' },
    { dueTime: '24:13' },
    { estimatedMinutes: '30' },
    { extra: 'x' },
    { status: 'unknown' },
  ]) {
    expect(
      backupSchema.safeParse({ ...data, tasks: [{ ...task, ...patch }, ...data.tasks.slice(1)] }).success,
    ).toBe(false)
  }
  expect(backupSchema.safeParse({ ...data, tasks: [...data.tasks, task] }).success).toBe(false)
  data.studyApps[0]!.url = 'data:text/html,test'
  expect(backupSchema.safeParse(data).success).toBe(false)
})
it('removes demo data while preserving the subject needed by personal records', async () => {
  await db.tasks.add({ ...(await db.tasks.get('demo-t5'))!, id: 'user-task', isDemo: false })
  await removeDemo()
  const task = await db.tasks.get('user-task')
  expect(task?.linkedNoteId).toBeUndefined()
  expect(task?.linkedAppId).toBeUndefined()
  expect(await db.subjects.count()).toBe(1)
  expect(await db.tasks.count()).toBe(1)
  expect(await db.notes.count()).toBe(0)
  expect(await snapshot()).toBeDefined()
})
it('shares only app settings, skips duplicate URLs, reorders and removes task links', async () => {
  const apps = await db.studyApps.orderBy('sortOrder').toArray()
  const kit = appKit(apps)
  expect(kit.apps[0]).not.toHaveProperty('id')
  expect(await importKit(kit)).toBe(0)
  await swapApps(apps[0]!.id, apps[1]!.id)
  expect((await db.studyApps.orderBy('sortOrder').first())?.id).toBe(apps[1]!.id)
  await deleteApp('demo-timer')
  expect((await db.tasks.get('demo-t5'))?.linkedAppId).toBeUndefined()
  expect(await importKit(kit)).toBe(1)
  expect(await db.studyApps.count()).toBe(3)
})
it('validates the whole kit before adding anything', async () => {
  const item = appKit(await db.studyApps.toArray()).apps[0]!
  await expect(
    importKit({
      version: 1,
      apps: [
        { ...item, url: 'https://example.test/' },
        { ...item, url: 'javascript:alert(1)' },
      ],
    }),
  ).rejects.toThrow()
  expect(await db.studyApps.count()).toBe(3)
})
