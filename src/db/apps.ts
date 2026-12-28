import type { StudyApp } from '../types'
import { db } from './database'
import { id } from './actions'
import { kitSchema } from './schema'

export function appKit(rows: StudyApp[]) {
  return {
    version: 1,
    apps: rows.map(({ name, url, category, emoji, color, openMode, dailyMinutes, checkIn }) => ({
      name,
      url,
      category,
      emoji,
      color,
      openMode,
      dailyMinutes,
      checkIn,
    })),
  }
}
export async function importKit(source: unknown) {
  const kit = kitSchema.parse(source)
  return db.transaction('rw', db.studyApps, async () => {
    const current = await db.studyApps.orderBy('sortOrder').toArray()
    const urls = new Set(current.map((a) => new URL(a.url).href))
    let sortOrder = (current.at(-1)?.sortOrder ?? -1) + 1
    const fresh: StudyApp[] = []
    for (const item of kit.apps) {
      const url = new URL(item.url).href
      if (urls.has(url)) continue
      urls.add(url)
      fresh.push({ ...item, id: id(), createdAt: Date.now(), sortOrder: sortOrder++ })
    }
    await db.studyApps.bulkAdd(fresh)
    return fresh.length
  })
}
export function deleteApp(key: string) {
  return db.transaction('rw', db.studyApps, db.tasks, async () => {
    await db.tasks.where('linkedAppId').equals(key).modify({ linkedAppId: undefined })
    await db.studyApps.delete(key)
  })
}
export function swapApps(a: string, b: string) {
  return db.transaction('rw', db.studyApps, async () => {
    const apps = await db.studyApps.orderBy('sortOrder').toArray()
    const i = apps.findIndex((r) => r.id === a),
      j = apps.findIndex((r) => r.id === b)
    if (i < 0 || j < 0) return
    await db.studyApps.bulkPut(
      apps.map((item, k) => ({ ...item, sortOrder: k === i ? j : k === j ? i : k })),
    )
  })
}
