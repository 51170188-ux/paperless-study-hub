import { z } from 'zod'
import { parseLocalDate } from '../utils/date'
import { parseCloze } from '../utils/cloze'
import { isSafeUrl } from '../utils/url'

const text = z.string().refine((s) => !!s.trim())
const key = text.refine((s) => !['__proto__', 'prototype', 'constructor'].includes(s))
const nonnegative = z.int().nonnegative()
const timestamp = nonnegative.max(253402300799999)
const date = z.string().refine((s) => {
  try {
    parseLocalDate(s)
    return true
  } catch {
    return false
  }
})
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const minutes = z.int().min(1).max(1440)
const color = z.string().regex(/^#[0-9a-f]{6}$/i)
const entity = { id: key, createdAt: timestamp, isDemo: z.boolean().optional() }
const tagged = { subject: key, tags: z.array(text) }
const schedule = {
  easeFactor: z.number().min(1.3).max(1000),
  intervalDays: nonnegative,
  repetitions: nonnegative,
  nextReviewDate: date,
}
const card = { ...entity, ...tagged, ...schedule, updatedAt: timestamp, linkedNoteId: key.optional() }
const appFields = {
  name: text,
  url: z.string().refine(isSafeUrl),
  category: z.enum(['reading', 'video', 'practice', 'memory', 'tools']),
  emoji: text.optional(),
  color: color.optional(),
  openMode: z.enum(['new-tab', 'split']),
  dailyMinutes: minutes,
  checkIn: z.boolean(),
}
function previewAllowed(row: { url: string; openMode: string }) {
  return row.openMode !== 'split' || /^https?:\/\//i.test(row.url)
}
export const appSchema = z
  .strictObject({ ...entity, ...appFields, sortOrder: nonnegative })
  .refine(previewAllowed)
export const kitSchema = z.strictObject({
  version: z.literal(1),
  apps: z.array(z.strictObject(appFields).refine(previewAllowed)),
})
const page = z.enum(['home', 'workspace', 'cards', 'planner', 'apps', 'settings'])
const settings = z.strictObject({
  theme: z.enum(['paper', 'dark']),
  language: z.enum(['zh-CN', 'en-US']),
  dailyGoalMinutes: minutes,
  reminders: z.strictObject({
    notificationsEnabled: z.boolean().optional(),
    dailyTime: time.nullable(),
    dueTimeEnabled: z.boolean(),
    eveningTime: time.nullable(),
    focusIntervalMinutes: minutes.nullable(),
    soundEnabled: z.boolean(),
  }),
  rolloverMode: z.enum(['auto', 'manual']),
  lastRolloverCheckDate: date.optional(),
  lastBackupAt: timestamp.optional(),
  initializedAt: timestamp.optional(),
  backupDismissedOn: date.optional(),
  lastPage: page,
  lastFolderId: z.string().optional(),
  filters: z.partialRecord(page, z.record(key, z.string())),
})
const file = z.strictObject({
  ...entity,
  ...tagged,
  name: text,
  folderId: key.optional(),
  noteId: key.optional(),
  size: z.int().positive(),
  mimeType: z.enum([
    'application/pdf',
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/bmp',
  ]),
  path: z.string().regex(/^attachments\/[0-9]+\.bin$/),
})
const record = z.strictObject({
  version: z.literal(1),
  exportedAt: timestamp,
  settings,
  subjects: z.array(z.strictObject({ ...entity, name: text, color })),
  folders: z.array(z.strictObject({ ...entity, name: text, subject: key, parentId: key.optional() })),
  notes: z.array(
    z.strictObject({
      ...entity,
      ...tagged,
      title: text,
      content: z.string(),
      folderId: key.optional(),
      updatedAt: timestamp,
    }),
  ),
  flashcards: z.array(
    z.discriminatedUnion('type', [
      z.strictObject({ ...card, type: z.literal('basic'), front: text, back: text }),
      z.strictObject({
        ...card,
        type: z.literal('cloze'),
        text: text.refine((s) => parseCloze(s).some((p) => p.type === 'cloze')),
        extra: z.string().optional(),
      }),
    ]),
  ),
  reviewLogs: z.array(
    z.strictObject({
      ...entity,
      subject: key,
      cardId: key,
      reviewDate: date,
      rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
      before: z.strictObject(schedule),
      after: z.strictObject(schedule),
    }),
  ),
  tasks: z.array(
    z
      .strictObject({
        ...entity,
        title: text,
        subject: key,
        targetDate: date,
        originalDate: date,
        dueTime: time.optional(),
        estimatedMinutes: minutes.optional(),
        status: z.enum(['pending', 'completed', 'backlog', 'archived']),
        rolloverCount: nonnegative,
        priority: z.enum(['low', 'medium', 'high']),
        linkedAppId: key.optional(),
        linkedNoteId: key.optional(),
        linkedCardSubject: key.optional(),
        parentTaskId: key.optional(),
        note: z.string().optional(),
        completedAt: timestamp.optional(),
      })
      .refine((row) => (row.status === 'completed') === (row.completedAt !== undefined)),
  ),
  rolloverEvents: z.array(
    z
      .strictObject({
        ...entity,
        taskId: key,
        taskTitle: text,
        fromDate: date,
        toDate: date,
        checkedOn: date,
        reason: z.enum(['manual', 'auto']),
        undoneAt: timestamp.optional(),
      })
      .refine((row) => row.fromDate < row.toDate),
  ),
  studyApps: z.array(appSchema),
  attachments: z.array(file).optional(),
})

function unique<T extends { id: string }>(rows: T[]) {
  return new Set(rows.map((r) => r.id)).size === rows.length
}
export const backupSchema = record.refine((data) => {
  const files = data.attachments ?? []
  for (const table of [
    data.subjects,
    data.folders,
    data.notes,
    data.flashcards,
    data.reviewLogs,
    data.tasks,
    data.rolloverEvents,
    data.studyApps,
    files,
  ]) {
    if (!unique<{ id: string }>(table)) return false
  }
  if (new Set(files.map((f) => f.path)).size !== files.length) return false
  const subjects = new Set(data.subjects.map((s) => s.id))
  const folders = new Map(data.folders.map((f) => [f.id, f.subject]))
  const notes = new Set(data.notes.map((n) => n.id))
  const apps = new Set(data.studyApps.map((a) => a.id))
  const tasks = new Set(data.tasks.map((t) => t.id))
  // Historical logs deliberately outlive deleted cards and tasks.
  return (
    [...data.tasks, ...data.notes, ...data.flashcards, ...data.folders, ...data.reviewLogs, ...files].every(
      (r) => subjects.has(r.subject),
    ) &&
    [...data.notes, ...files].every((r) => !r.folderId || folders.get(r.folderId) === r.subject) &&
    data.folders.every(
      (f) => !f.parentId || (f.parentId !== f.id && folders.get(f.parentId) === f.subject),
    ) &&
    files.every((f) => !f.noteId || notes.has(f.noteId)) &&
    [...data.tasks, ...data.flashcards].every((r) => !r.linkedNoteId || notes.has(r.linkedNoteId)) &&
    data.tasks.every(
      (r) =>
        (!r.linkedAppId || apps.has(r.linkedAppId)) &&
        (!r.linkedCardSubject || subjects.has(r.linkedCardSubject)) &&
        (!r.parentTaskId || (r.parentTaskId !== r.id && tasks.has(r.parentTaskId))),
    )
  )
})
