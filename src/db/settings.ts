import type { AppSettings } from '../types'

const key = 'paperless-study-hub:settings'
export const defaults: AppSettings = {
  language: 'zh-CN',
  theme: 'paper',
  dailyGoalMinutes: 90,
  reminders: {
    dailyTime: '09:00',
    dueTimeEnabled: true,
    eveningTime: '21:30',
    focusIntervalMinutes: null,
    soundEnabled: false,
  },
  rolloverMode: 'auto',
  lastPage: 'home',
  filters: {},
}

export function readSettings(): AppSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<AppSettings>
    return {
      ...defaults,
      ...saved,
      language: saved.language === 'en-US' ? 'en-US' : 'zh-CN',
      theme: saved.theme === 'dark' ? 'dark' : 'paper',
      rolloverMode: saved.rolloverMode === 'manual' ? 'manual' : 'auto',
      reminders: { ...defaults.reminders, ...saved.reminders },
    }
  } catch {
    return defaults
  }
}

export function saveSettings(patch: Partial<AppSettings>): boolean {
  return replaceSettings({ ...readSettings(), ...patch })
}
export function replaceSettings(settings: AppSettings): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(settings))
    return true
  } catch {
    return false
  }
}
