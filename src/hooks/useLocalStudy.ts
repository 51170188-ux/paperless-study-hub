import { useEffect, useState } from 'react'
import { db } from '../db/database'
import { checkRollover } from '../db/rollover'
import { seedDatabase } from '../db/seed'
import { defaults, readSettings, saveSettings } from '../db/settings'
import { requestPersistentStorage } from '../db/storage'
import { getTodayLocal } from '../utils/date'
import type { StudyTask } from '../types'

export function useLocalStudy() {
  const [status, setStatus] = useState<'starting' | 'ready' | 'storageError'>('starting')
  const [today, setToday] = useState(getTodayLocal)
  const [manual, setManual] = useState<StudyTask[]>([])
  const [automatic, setAutomatic] = useState<string[]>([])
  useEffect(() => {
    let active = true
    let timer: number
    let prompted = ''
    void requestPersistentStorage()
    const initialized = readSettings().initializedAt
      ? Promise.resolve()
      : seedDatabase().then(() => {
          const current = readSettings()
          saveSettings({
            initializedAt: Date.now(),
            reminders:
              current.reminders.dailyTime === null && current.reminders.eveningTime === null
                ? { ...defaults.reminders, soundEnabled: current.reminders.soundEnabled }
                : current.reminders,
          })
        })
    async function sync() {
      window.clearTimeout(timer)
      const midnight = new Date()
      midnight.setHours(24, 0, 0, 0)
      timer = window.setTimeout(sync, Math.max(1, midnight.getTime() - Date.now()))
      try {
        await initialized
        if (!active) return
        const now = new Date()
        const date = getTodayLocal(now)
        setToday(date)
        const { lastRolloverCheckDate, rolloverMode } = readSettings()
        if (lastRolloverCheckDate !== date && (rolloverMode === 'auto' || prompted !== date)) {
          const result = await checkRollover(db, {
            today: date,
            now: now.getTime(),
            mode: rolloverMode,
            lastRolloverCheckDate,
          })
          if (!active) return
          if (result.lastRolloverCheckDate === date) saveSettings({ lastRolloverCheckDate: date })
          if (result.changes.length) setAutomatic(result.changes.map((c) => c.event.id))
          if (result.candidates.length && prompted !== date) {
            prompted = date
            setManual(result.candidates)
          }
        }
        if (active) setStatus('ready')
      } catch {
        if (active) setStatus('storageError')
      }
    }
    function visible() {
      if (document.visibilityState === 'visible') void sync()
    }
    void sync()
    window.addEventListener('focus', sync)
    window.addEventListener('study-sync', sync)
    document.addEventListener('visibilitychange', visible)
    return () => {
      active = false
      window.clearTimeout(timer)
      window.removeEventListener('focus', sync)
      window.removeEventListener('study-sync', sync)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  return { today, status, manual, setManual, automatic, setAutomatic }
}
