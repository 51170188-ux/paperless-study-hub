import { expect, it, vi } from 'vitest'
import { dueAlerts, remaining, systemAlert, permission, enableAudio, chime } from '../src/utils/reminders'
import { matchScore } from '../src/utils/search'
import { defaults } from '../src/db/settings'
import { labels } from '../src/i18n/labels'
import { messages } from '../src/i18n/messages'
import type { StudyTask } from '../src/types'

const time = (hour: number, minute = 0) => new Date(2026, 1, 2, hour, minute).getTime()
const settings = defaults.reminders
const task: StudyTask = {
  id: 'id',
  createdAt: 0,
  title: 'Due',
  subject: 'math',
  targetDate: '2026-02-02',
  originalDate: '2026-02-02',
  status: 'pending',
  dueTime: '12:45',
  priority: 'high',
  rolloverCount: 0,
}

it('delivers wake-up reminders but does not replay the entire day on startup', () => {
  expect(dueAlerts(time(10), time(8), settings, []).map((a) => a.kind)).toEqual(['daily'])
  expect(dueAlerts(time(10), time(10), settings, [])).toEqual([])
  expect(dueAlerts(time(21, 30), time(8), settings, []).map((a) => a.kind)).toEqual(['evening'])
  expect(dueAlerts(time(21, 30), time(21, 29), settings, [])[0]?.kind).toBe('evening')
  expect(dueAlerts(time(9), time(8), { ...settings, dailyTime: null }, [])).toEqual([])
})
it('uses stable per-task keys and filters out non-pending or future tasks', () => {
  const due = dueAlerts(time(12, 45), time(12, 44), settings, [
    task,
    { ...task, status: 'completed' },
    { ...task, targetDate: '2026-02-03' },
  ])
  expect(due).toHaveLength(1)
  expect(due[0]?.key).toBe(dueAlerts(time(12, 45) + 30000, time(12, 45), settings, [task])[0]?.key)
  expect(dueAlerts(time(12, 45), time(12, 44), { ...settings, dueTimeEnabled: false }, [task])).toEqual([])
})
it('computes countdown and interval reminders from elapsed wall time', () => {
  const focus = { appId: 'timer', start: time(10), end: time(10, 25) }
  const hits = (minute: number) =>
    dueAlerts(time(10, minute), time(10), { ...settings, focusIntervalMinutes: 10 }, [], focus)
  expect(hits(9)).toEqual([])
  expect(hits(22)[0]).toMatchObject({ kind: 'interval', minutes: 20 })
  expect(hits(25)[0]?.kind).toBe('finished')
  expect(remaining(focus.end, time(10, 23) + 1000)).toBe('01:59')
  expect(remaining(focus.end, time(11))).toBe('00:00')
})
it('ranks substrings ahead of ordered fuzzy matches', () => {
  expect(matchScore('数学笔记', '数笔')).toBeLessThan(Infinity)
  expect(matchScore('Math', 'MA')).toBeLessThan(matchScore('My analysis', 'ma'))
  expect(matchScore('math', 'tm')).toBe(Infinity)
})
it('provides both locales and matching interpolation slots for every label', () => {
  expect(Object.keys(messages['zh-CN']).sort()).toEqual(Object.keys(messages['en-US']).sort())
  for (const [zh, en] of Object.values(labels)) {
    expect(zh.trim()).not.toBe('')
    expect(en.trim()).not.toBe('')
    expect(zh.match(/\{\d+\}/g)?.sort()).toEqual(en.match(/\{\d+\}/g)?.sort())
  }
})

it('never requests permission from the scheduler and uses the service worker only after permission', async () => {
  const showNotification = vi.fn()
  const requestPermission = vi.fn()
  try {
    vi.stubGlobal('navigator', {
      serviceWorker: { getRegistration: async () => ({ active: {}, showNotification }) },
    })
    vi.stubGlobal('Notification', { permission: 'default', requestPermission })
    await systemAlert('private')
    expect(requestPermission).not.toHaveBeenCalled()
    expect(showNotification).not.toHaveBeenCalled()
    vi.stubGlobal('Notification', { permission: 'granted', requestPermission })
    await systemAlert('study')
    expect(showNotification).toHaveBeenCalledWith(
      'Paperless Study Hub',
      expect.objectContaining({ body: 'study', silent: true }),
    )
  } finally {
    vi.unstubAllGlobals()
  }
})
it('tolerates unavailable notification and audio APIs', async () => {
  try {
    vi.stubGlobal('Notification', undefined)
    vi.stubGlobal('AudioContext', undefined)
    expect(permission()).toBe('unsupported')
    await expect(systemAlert('example')).resolves.toBeUndefined()
    expect(() => {
      enableAudio()
      chime()
    }).not.toThrow()
  } finally {
    vi.unstubAllGlobals()
  }
})
