import type { AppSettings, StudyTask } from '../types'
import type { FocusSession } from '../hooks/useHub'
import { formatLocalDate, parseLocalDate } from './date'

export type AlertKind = 'daily' | 'due' | 'evening' | 'interval' | 'finished'
export interface StudyAlert {
  key: string
  kind: AlertKind
  title?: string
  minutes?: number
  taskId?: string
}
export function dueAlerts(
  now: number,
  previous: number,
  config: AppSettings['reminders'],
  tasks: StudyTask[],
  focus?: FocusSession,
) {
  const day = formatLocalDate(new Date(now))
  const hits: StudyAlert[] = []
  const since = Math.min(now, previous)
  function check(kind: AlertKind, time: string | null, task?: StudyTask) {
    if (!time) return
    const when = parseLocalDate(day)
    when.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0)
    const lateness = now - when.getTime()
    if (
      lateness >= 0 &&
      (lateness < 60000 || (when.getTime() > since && (kind === 'due' || lateness <= 3600000)))
    ) {
      hits.push({ kind, key: [day, kind, time, task?.id].join('/'), title: task?.title, taskId: task?.id })
    }
  }
  check('daily', config.dailyTime)
  if (config.dueTimeEnabled) {
    for (const task of tasks) {
      if (task.status === 'pending' && task.targetDate === day && task.dueTime)
        check('due', task.dueTime, task)
    }
  }
  check('evening', config.eveningTime)
  if (focus) {
    const elapsed = now - focus.start
    if (now >= focus.end) hits.push({ kind: 'finished', key: 'finish/' + focus.start })
    else if (config.focusIntervalMinutes) {
      const step = config.focusIntervalMinutes
      const minutes = Math.floor(elapsed / (60000 * step)) * step
      if (minutes > 0) hits.push({ kind: 'interval', key: 'focus/' + focus.start + '/' + minutes, minutes })
    }
  }
  return hits
}

export function remaining(end: number, now: number) {
  const seconds = Math.max(0, Math.ceil((end - now) / 1000))
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0')
}
let audio: AudioContext | undefined
export function enableAudio() {
  try {
    audio ??= new AudioContext()
    void audio.resume().catch(() => undefined)
  } catch {
    /* text reminders remain available */
  }
}
export function chime() {
  try {
    if (!audio || audio.state !== 'running') return
    const wave = audio.createOscillator()
    const volume = audio.createGain()
    const at = audio.currentTime
    wave.frequency.value = 660
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.045, at + 0.02)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.4)
    wave.connect(volume).connect(audio.destination)
    wave.start(at)
    wave.stop(at + 0.42)
  } catch {
    /* sound is optional */
  }
}
export function permission(): NotificationPermission | 'unsupported' {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}
export async function systemAlert(body: string) {
  if (permission() !== 'granted') return
  try {
    const registration = await navigator.serviceWorker?.getRegistration()
    const options = { body, icon: import.meta.env.BASE_URL + 'icon-192.png', silent: true }
    if (registration?.active) await registration.showNotification('Paperless Study Hub', options)
    else new Notification('Paperless Study Hub', options)
  } catch {
    /* some browsers block notifications in private mode */
  }
}
