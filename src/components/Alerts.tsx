import { useEffect, useRef, useState } from 'react'
import { Bell, Check, Timer, X } from 'lucide-react'
import { useHub, type FocusSession } from '../hooks/useHub'
import { chime, dueAlerts, enableAudio, remaining, systemAlert, type StudyAlert } from '../utils/reminders'
import { addDays } from '../utils/date'
import { db } from '../db/database'
import { postpone } from '../db/actions'
import { readSettings } from '../db/settings'
import { Icon } from './UI'

const focusKey = 'paperless:focus'
export function readFocus(): FocusSession | undefined {
  try {
    const row = JSON.parse(sessionStorage.getItem(focusKey) ?? 'null')
    if (
      row &&
      typeof row.appId === 'string' &&
      Number.isFinite(row.start) &&
      Number.isFinite(row.end) &&
      row.end > row.start
    )
      return row
  } catch {
    /* timer can run without storage */
  }
}
export function storeFocus(focus?: FocusSession) {
  try {
    if (focus) sessionStorage.setItem(focusKey, JSON.stringify(focus))
    else sessionStorage.removeItem(focusKey)
  } catch {
    /* timer can run without storage */
  }
}
function alertKeys(): string[] {
  try {
    const keys = JSON.parse(localStorage.getItem('paperless:alerts') ?? '[]')
    if (Array.isArray(keys)) return keys
  } catch {
    /* use the in-memory set */
  }
  return []
}
export function Alerts() {
  const { tasks, focus, apps, stopFocus, l, go, today, run, notify, undo } = useHub()
  const [now, tick] = useState(Date.now)
  const [alerts, setAlerts] = useState<StudyAlert[]>([])
  const previous = useRef(now)
  const seen = useRef(new Set<string>())
  useEffect(() => {
    setAlerts((rows) => rows.filter((row) => row.key.startsWith(today + '/')))
  }, [today])
  const app = apps.find((a) => a.id === focus?.appId)
  const finished = focus && focus.end <= now
  const linked = tasks
    .filter((task) => task.status === 'pending' && task.linkedAppId === app?.id)
    .sort((a, b) => Number(b.id === focus?.taskId) - Number(a.id === focus?.taskId))
  const pending = tasks.filter((task) => task.targetDate === today && task.status === 'pending')
  function message(alert: StudyAlert) {
    switch (alert.kind) {
      case 'daily':
        return l('timeToStudyCheckYourPlanFor')
      case 'evening':
        return l('eveningCheckInReviewYourRemainingTasks')
      case 'due':
        return l('taskDue') + alert.title
      case 'interval':
        return l('focusedForMin', alert.minutes)
      case 'finished':
        return l('focusSessionComplete')
    }
  }
  useEffect(() => {
    function sync() {
      tick(Date.now())
    }
    function activate() {
      if (readSettings().reminders.soundEnabled) enableAudio()
    }
    const timer = window.setInterval(sync, focus ? 500 : 10000)
    sync()
    window.addEventListener('focus', sync)
    window.addEventListener('study-sync', sync)
    window.addEventListener('pointerdown', activate)
    window.addEventListener('keydown', activate)
    document.addEventListener('visibilitychange', sync)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', sync)
      window.removeEventListener('study-sync', sync)
      window.removeEventListener('pointerdown', activate)
      window.removeEventListener('keydown', activate)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [focus])
  useEffect(() => {
    const settings = readSettings().reminders
    const hits = dueAlerts(now, previous.current, settings, tasks, focus)
    previous.current = now
    if (!hits.length) return
    const cache = new Set(alertKeys())
    const fresh = hits.filter((hit) => !cache.has(hit.key) && !seen.current.has(hit.key))
    if (!fresh.length) return
    for (const hit of fresh) {
      cache.add(hit.key)
      seen.current.add(hit.key)
      if (settings.notificationsEnabled) void systemAlert(message(hit))
    }
    try {
      localStorage.setItem('paperless:alerts', JSON.stringify([...cache].slice(-500)))
    } catch {
      /* in memory */
    }
    if (settings.soundEnabled) chime()
    const visible = fresh.filter((a) => a.kind !== 'finished')
    setAlerts((old) => [...old.filter((a) => a.kind !== 'interval'), ...visible])
  }, [now, focus, tasks])
  function dismiss(key: string) {
    setAlerts((old) => old.filter((a) => a.key !== key))
  }
  return (
    <>
      {focus && app && (
        <div className="banner row wrap timer">
          <Timer />
          <strong>{app.name}</strong>
          {finished ? (
            <>
              <strong>{l('focusComplete')}</strong>
              {app.checkIn &&
                (linked.length ? (
                  linked.map((task) => (
                    <button
                      className="secondary"
                      key={task.id}
                      onClick={() =>
                        run(async () => {
                          await db.tasks.update(task.id, { status: 'completed', completedAt: Date.now() })
                          notify(l('taskCompleted'))
                        })
                      }
                    >
                      <Check />
                      {task.title}
                    </button>
                  ))
                ) : (
                  <small>{l('noLinkedTasksLeft')}</small>
                ))}
            </>
          ) : (
            <output>{remaining(focus.end, now)}</output>
          )}
          <button
            className="link push"
            onClick={() => {
              stopFocus()
              setAlerts((old) => old.filter((a) => a.kind !== 'interval'))
            }}
          >
            {finished ? l('done') : l('stopFocus')}
          </button>
        </div>
      )}
      {alerts
        .filter((alert) => !alert.taskId || pending.some((task) => task.id === alert.taskId))
        .map((alert) => (
          <div key={alert.key} role="status" className="banner row wrap">
            <Bell />
            <span className="grow">{message(alert)}</span>
            {alert.kind === 'evening' && !!pending.length && (
              <button
                className="secondary"
                onClick={() =>
                  run(async () => {
                    const ids = await postpone(pending, today, addDays(today, 1))
                    notify(l('movedToTomorrow'), () => undo(ids))
                    dismiss(alert.key)
                  })
                }
              >
                {l('deferRemainingTasks')}
              </button>
            )}
            {alert.kind !== 'interval' && (
              <button className="link" onClick={() => go('planner', { view: 'today', subject: '' })}>
                {l('viewPlan')}
              </button>
            )}
            <Icon label={l('close')} onClick={() => dismiss(alert.key)}>
              <X />
            </Icon>
          </div>
        ))}
    </>
  )
}
