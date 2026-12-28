import { createContext, useContext, useEffect, useState } from 'react'
import { liveQuery } from 'dexie'
import { db } from '../db/database'
import type { Flashcard, Folder, Subject, StudyTask, Page, Theme, StudyApp } from '../types'
import type { useI18n } from '../i18n'

export type Screen = Page
export interface FocusSession {
  appId: string
  taskId?: string
  start: number
  end: number
}
export type Editor =
  | { kind: 'subject'; item?: Subject }
  | { kind: 'folder'; item?: Folder; subject: string }
  | { kind: 'card'; item?: Flashcard }
  | { kind: 'task'; item?: StudyTask; date?: string; noteId?: string; cardSubject?: string; appId?: string }
  | { kind: 'options' }

async function readData() {
  const [subjects, folders, notes, cards, logs, tasks, events, apps] = await Promise.all([
    db.subjects.orderBy('createdAt').toArray(),
    db.folders.orderBy('name').toArray(),
    db.notes.orderBy('updatedAt').reverse().toArray(),
    db.flashcards.orderBy('nextReviewDate').toArray(),
    db.reviewLogs.toArray(),
    db.tasks.toArray(),
    db.rolloverEvents.orderBy('createdAt').reverse().toArray(),
    db.studyApps.orderBy('sortOrder').toArray(),
  ])
  return { subjects, folders, notes, cards, logs, tasks, events, apps }
}
export type Data = Awaited<ReturnType<typeof readData>>
export function useLive<T>(query: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState(false)
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({ next: setData, error: () => setError(true) })
    return () => subscription.unsubscribe()
  }, [query])
  return { data, error }
}
export const useData = () => useLive(readData)
export type Filters = Record<string, string>
export interface Hub extends Data, ReturnType<typeof useI18n> {
  page: Screen
  today: string
  goal: number
  filter: Filters
  subject: string
  go: (page: Screen, patch?: Filters) => void
  edit: (editor: Editor | null) => void
  notify: (text: string, undo?: () => void) => void
  run: (fn: () => Promise<unknown>) => void
  undo: (ids: string[]) => void
  setGoal: (goal: number) => void
  openApp: (appId: string, taskId?: string, focus?: boolean) => void
  preview?: StudyApp
  closePreview: () => void
  focus?: FocusSession
  stopFocus: () => void
  theme: Theme
  toggleTheme: () => void
  toggleLanguage: () => void
  commands: () => void
}
export const HubContext = createContext<Hub | null>(null)
export function useHub() {
  const hub = useContext(HubContext)
  if (!hub) throw new Error('Hub context missing')
  return hub
}
