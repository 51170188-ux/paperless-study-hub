import JSZip from 'jszip'
import { db } from './database'
import { backupSchema } from './schema'
import { defaults, readSettings, replaceSettings } from './settings'
import type { AppSettings, Attachment, BackupPayload } from '../types'
import { jsonFile } from '../utils/download'

const stores = [
  'subjects',
  'folders',
  'notes',
  'flashcards',
  'reviewLogs',
  'tasks',
  'rolloverEvents',
  'studyApps',
] as const
const MB = 1024 * 1024
const maxJson = 32 * MB
const maxBytes = 512 * MB
export class BackupLimit extends Error {}
export class SettingsFailure extends Error {}
function checkSize(size: number, max = maxBytes) {
  if (!Number.isSafeInteger(size) || size < 0 || size > max) throw new BackupLimit()
}

export async function createBackup(full: boolean): Promise<Blob> {
  const { data, files } = await db.transaction('r', db.tables, async () => {
    const files = full ? await db.attachments.toArray() : []
    const data: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      settings: readSettings(),
      subjects: await db.subjects.toArray(),
      folders: await db.folders.toArray(),
      notes: await db.notes.toArray(),
      flashcards: await db.flashcards.toArray(),
      reviewLogs: await db.reviewLogs.toArray(),
      tasks: await db.tasks.toArray(),
      rolloverEvents: await db.rolloverEvents.toArray(),
      studyApps: await db.studyApps.toArray(),
      attachments: full
        ? files.map(({ blob, ...metadata }, i) => ({
            ...metadata,
            size: blob.size,
            path: 'attachments/' + i + '.bin',
          }))
        : undefined,
    }
    return { data, files }
  })
  const json = jsonFile(backupSchema.parse(data))
  checkSize(json.size, maxJson)
  if (!full) return json
  checkSize(files.reduce((size, f) => size + f.blob.size, json.size))
  const zip = new JSZip()
  zip.file('data.json', await json.arrayBuffer(), { compression: 'DEFLATE' })
  for (const [i, file] of files.entries()) {
    zip.file(data.attachments![i]!.path, await file.blob.arrayBuffer(), { createFolders: false })
  }
  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip' })
  checkSize(blob.size)
  return blob
}

export interface RestoreBundle {
  data: BackupPayload
  files: Attachment[]
}
const decode = (bytes: Uint8Array) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))

// Read streams with an actual output bound, even if ZIP headers understate their size.
async function unpack(entry: JSZip.JSZipObject, limit: number) {
  // JSZip exposes the browser stream at runtime but omits it from JSZipObject's declarations.
  const stream = (
    entry as JSZip.JSZipObject & {
      internalStream(type: 'uint8array'): JSZip.JSZipStreamHelper<Uint8Array>
    }
  ).internalStream('uint8array')
  return new Promise<Uint8Array>((resolve, reject) => {
    let length = 0
    const chunks: Uint8Array[] = []
    stream
      .on('data', (bytes) => {
        length += bytes.byteLength
        if (length > limit) {
          stream.pause()
          reject(new BackupLimit())
          return
        }
        chunks.push(bytes)
      })
      .on('error', reject)
      .on('end', () => {
        const result = new Uint8Array(length)
        let offset = 0
        for (const part of chunks) {
          result.set(part, offset)
          offset += part.byteLength
        }
        resolve(result)
      })
      .resume()
  })
}
export async function parseBackup(source: Blob): Promise<RestoreBundle> {
  checkSize(source.size)
  const header = new Uint8Array(await source.slice(0, 4).arrayBuffer())
  if (header[0] !== 80 || header[1] !== 75) {
    checkSize(source.size, maxJson)
    const data = backupSchema.parse(decode(new Uint8Array(await source.arrayBuffer())))
    if (data.attachments !== undefined) throw new Error('Expected full archive')
    return { data, files: [] }
  }
  const buffer = await source.arrayBuffer()
  const zip = await JSZip.loadAsync(buffer)
  const entry = zip.file('data.json')
  if (!entry) throw new Error('Missing data.json')
  const json = await unpack(entry, maxJson)
  const data = backupSchema.parse(decode(json))
  if (!data.attachments) throw new Error('Missing manifest')
  const paths = new Set(['data.json', ...data.attachments.map((a) => a.path)])
  for (const row of Object.values(zip.files)) {
    if (row.dir && row.name === 'attachments/') continue
    if (row.unsafeOriginalName !== row.name || !paths.delete(row.name)) throw new Error('Unexpected entry')
  }
  if (paths.size) throw new Error('Incomplete archive')
  checkSize(data.attachments.reduce((n, f) => n + f.size, json.length))
  const files: Attachment[] = []
  for (const { path, ...meta } of data.attachments) {
    const item = zip.file(path)!
    const bytes = await unpack(item, meta.size)
    if (bytes.byteLength !== meta.size) throw new Error('Attachment size mismatch')
    const blob = new Blob([new Uint8Array(bytes)], { type: meta.mimeType })
    const { fileType } = await import('../components/Reader')
    const type = await fileType(new File([blob], meta.name, { type: meta.mimeType }))
    if (type !== meta.mimeType) throw new Error('Invalid attachment')
    files.push({ ...meta, blob })
  }
  // Only request the library's CRC verification after all entries have passed size checks.
  await JSZip.loadAsync(buffer, { checkCRC32: true })
  return { data, files }
}

// Validate/decompress before opening a transaction. If the settings write fails,
// Dexie aborts. A failed IndexedDB commit restores the previous preferences.
async function commit(write: () => Promise<void>, settings?: AppSettings) {
  let previous: AppSettings | undefined
  try {
    await db.transaction('rw', db.tables, async () => {
      await write()
      if (settings) {
        previous = readSettings()
        if (!replaceSettings(settings)) throw new SettingsFailure()
      }
    })
  } catch (error) {
    if (previous) replaceSettings(previous)
    throw error
  }
}

export async function restoreBackup({ data, files }: RestoreBundle, mode: 'merge' | 'replace') {
  const replace = mode === 'replace'
  await commit(
    async () => {
      if (replace) for (const table of db.tables) await table.clear()
      for (const name of stores) await db.table(name).bulkPut(data[name])
      await db.attachments.bulkPut(files)
      if (!replace) {
        // An incoming folder may have changed subject since the local snapshot.
        const folders = new Map((await db.folders.toArray()).map((f) => [f.id, f.subject]))
        for (const table of ['notes', 'attachments']) {
          await db
            .table<{ folderId?: string; subject: string }>(table)
            .toCollection()
            .modify((row) => {
              if (row.folderId && folders.get(row.folderId) !== row.subject) delete row.folderId
              else return false
            })
        }
      }
    },
    replace ? { ...data.settings, initializedAt: data.settings.initializedAt ?? Date.now() } : undefined,
  )
}

export function resetDatabase() {
  return commit(
    async () => {
      for (const table of db.tables) await table.clear()
    },
    { ...defaults, initializedAt: Date.now() },
  )
}

export function removeDemo() {
  return db.transaction('rw', db.tables, async () => {
    // Preserve subjects still needed by a user's own content.
    for (const table of db.tables) {
      if (table.name !== 'subjects') await table.filter((row) => row.isDemo === true).delete()
    }
    const needed = new Set<string>()
    for (const name of ['notes', 'folders', 'flashcards', 'reviewLogs', 'tasks', 'attachments']) {
      await db.table(name).each((row) => {
        needed.add(row.subject)
        if (row.linkedCardSubject) needed.add(row.linkedCardSubject)
      })
    }
    for (const subject of await db.subjects.toArray()) {
      if (!subject.isDemo) continue
      if (needed.has(subject.id)) await db.subjects.update(subject.id, { isDemo: false })
      else await db.subjects.delete(subject.id)
    }
    const links = [
      ['notes', 'folderId', 'folders'],
      ['attachments', 'folderId', 'folders'],
      ['attachments', 'noteId', 'notes'],
      ['folders', 'parentId', 'folders'],
      ['flashcards', 'linkedNoteId', 'notes'],
      ['tasks', 'linkedNoteId', 'notes'],
      ['tasks', 'parentTaskId', 'tasks'],
      ['tasks', 'linkedAppId', 'studyApps'],
    ] as const
    for (const [store, key, target] of links) {
      const keys = new Set(await db.table(target).toCollection().primaryKeys())
      await db
        .table(store)
        .filter((r) => r[key] && !keys.has(r[key]))
        .modify({ [key]: undefined })
    }
  })
}

export function clearTransientState() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith('paperless:unsaved:') || key.startsWith('paperless:focus'))
        sessionStorage.removeItem(key)
    }
    localStorage.removeItem('paperless:alerts')
  } catch {
    /* unavailable storage cannot hold recovery drafts */
  }
}
