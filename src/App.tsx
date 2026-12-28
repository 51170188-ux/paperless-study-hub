import { lazy, Suspense, useEffect, useLayoutEffect, useState } from 'react'
import {
  ArrowRight,
  Blocks,
  Settings2,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronRight,
  CloudOff,
  Layers3,
  LayoutDashboard,
  Plus,
  SlidersHorizontal,
  Undo2,
  X,
} from 'lucide-react'
import { Preferences } from './components/Preferences'
import { Alerts, readFocus, storeFocus } from './components/Alerts'
import { Commands } from './components/Commands'
import { isSafeUrl } from './utils/url'
import { enableAudio } from './utils/reminders'
import { Icon, Modal } from './components/UI'
import { Options, Structure } from './components/Structure'
import { useLocalStudy } from './hooks/useLocalStudy'
import {
  HubContext,
  useData,
  useHub,
  type Hub,
  type Editor,
  type Screen,
  type Filters,
} from './hooks/useHub'
import { useI18n } from './i18n'
import { readSettings, saveSettings } from './db/settings'
import { undoBatch, UserError } from './db/actions'
import { db } from './db/database'
import { checkRollover } from './db/rollover'
import { parseLocalDate } from './utils/date'
import Home from './pages/Home'
import Planner, { TaskForm } from './pages/Planner'
import Cards, { CardForm } from './pages/Cards'

const Workspace = lazy(() => import('./pages/Workspace'))
const Apps = lazy(() => import('./pages/Apps'))
const Settings = lazy(() => import('./pages/Settings'))
const screens = {
  home: LayoutDashboard,
  workspace: BookOpenText,
  cards: Layers3,
  planner: CalendarDays,
  apps: Blocks,
  settings: Settings2,
}

function Navigation() {
  const { l, t, subjects, page, go, edit, subject, goal, today, cards } = useHub()
  const due = cards.filter((c) => c.nextReviewDate <= today).length
  return (
    <aside className="rail">
      <button className="brand" onClick={() => go('home')}>
        <img width="40" height="40" src={import.meta.env.BASE_URL + 'icon-192.png'} alt="" />
        <span>
          Paperless<small>STUDY HUB</small>
        </span>
      </button>
      <nav>
        {(Object.keys(screens) as Screen[]).map((key) => {
          const Symbol = screens[key]
          return (
            <button key={key} aria-current={page === key ? 'page' : undefined} onClick={() => go(key)}>
              <Symbol />
              {t(key)}
              {key === 'cards' && due > 0 && <span className="count">{due}</span>}
            </button>
          )
        })}
      </nav>
      <section className="subjects">
        <div className="row spread">
          <h3>{l('subjects')}</h3>
          <Icon label={l('newSubject')} onClick={() => edit({ kind: 'subject' })}>
            <Plus />
          </Icon>
        </div>
        {subjects.map((s) => (
          <button
            key={s.id}
            className={subject === s.id ? 'chosen' : ''}
            onClick={() =>
              go(['home', 'apps', 'settings'].includes(page) ? 'workspace' : page, {
                subject: s.id,
                folder: '',
                note: '',
                file: '',
                query: '',
                tag: '',
              })
            }
          >
            <i style={{ background: s.color }} />
            <span className="truncate">{s.name}</span>
            <ChevronRight />
          </button>
        ))}
      </section>
      <div className="railBottom">
        <button onClick={() => edit({ kind: 'options' })}>
          <SlidersHorizontal />
          {l('dailyGoal')} · {goal} {l('min')}
        </button>
        <small className="row">
          <CloudOff />
          {l('storedOnThisDevice')}
        </small>
      </div>
    </aside>
  )
}

function Rollover({ sync }: { sync: ReturnType<typeof useLocalStudy> }) {
  const { today, go, notify, l, t, undo, events } = useHub()
  const { manual, setManual, automatic, setAutomatic } = sync
  const active = automatic.filter((id) =>
    events.some((e) => e.id === id && e.undoneAt === undefined && e.checkedOn === today),
  )
  return (
    <>
      {!!active.length && (
        <div className="banner row wrap" role="status">
          <Check />
          {l('overdueTasksMovedToToday', active.length)}
          <button className="link" onClick={() => go('planner', { view: 'history', subject: '' })}>
            {l('view')}
            <ArrowRight />
          </button>
          <button
            className="link"
            onClick={() => {
              undo(active)
              setAutomatic([])
            }}
          >
            <Undo2 />
            {t('undo')}
          </button>
          <div className="push">
            <Icon label={l('close')} onClick={() => setAutomatic([])}>
              <X />
            </Icon>
          </div>
        </div>
      )}
      {!!manual.length && (
        <Modal
          title={l('moveOverdueTasksToToday')}
          close={() => setManual([])}
          action={l('moveSelectedTasks')}
          submit={async (f) => {
            const selectedIds = f.getAll('task').map(String)
            if (!selectedIds.length) throw new UserError(l('selectTasksToMove'))
            const result = await checkRollover(db, { today, mode: 'manual', now: Date.now(), selectedIds })
            if (result.lastRolloverCheckDate === today) saveSettings({ lastRolloverCheckDate: today })
            const ids = result.changes.map((c) => c.event.id)
            if (ids.length) notify(l('movedToToday'), () => undo(ids))
          }}
        >
          {manual.map((row) => (
            <label key={row.id} className="row">
              <input type="checkbox" name="task" value={row.id} defaultChecked />
              {row.title} · {row.targetDate}
            </label>
          ))}
          <small>{l('unselectedTasksStayInTheOverdueList')}</small>
        </Modal>
      )}
    </>
  )
}

export default function App() {
  const i18n = useI18n()
  const { l, t, locale } = i18n
  const { data, error } = useData()
  const sync = useLocalStudy()
  const [initial] = useState(readSettings)
  const [goal, setGoal] = useState(initial.dailyGoalMinutes)
  const [theme, setTheme] = useState(initial.theme)
  const [palette, setPalette] = useState(false)
  const [previewId, previewApp] = useState('')
  const [focus, setFocus] = useState(readFocus)
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.lang = locale
  }, [theme, locale])
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setPalette(true)
        else setPalette(false)
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])
  const [page, setPage] = useState<Screen>(
    Object.hasOwn(screens, initial.lastPage) ? (initial.lastPage as Screen) : 'home',
  )
  const [filters, setFilters] = useState(initial.filters)
  const [editor, edit] = useState<Editor | null>(null)
  const [toast, setToast] = useState<{ text: string; undo?: () => void }>()
  const notify = (text: string, undo?: () => void) => setToast({ text, undo })
  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(undefined), toast.undo ? 9000 : 4000)
    return () => window.clearTimeout(timer)
  }, [toast])
  function go(next: Screen, patch: Filters = {}) {
    if (next !== 'apps') previewApp('')
    const nextFilter = { ...filters?.[next], ...patch }
    const updated = { ...filters, [next]: nextFilter }
    setPage(next)
    setFilters(updated)
    if (
      !saveSettings({
        lastPage: next,
        filters: updated,
        ...(next === 'workspace' ? { lastFolderId: nextFilter.folder } : {}),
      })
    )
      notify(t('preferenceError'))
    if (next !== page) window.scrollTo(0, 0)
  }
  function stopFocus() {
    setFocus(undefined)
    storeFocus()
  }
  function toggleTheme() {
    const next = theme === 'paper' ? 'dark' : 'paper'
    setTheme(next)
    if (!saveSettings({ theme: next })) notify(t('preferenceError'))
  }
  function toggleLanguage() {
    if (!i18n.setLanguage(locale === 'zh-CN' ? 'en-US' : 'zh-CN')) notify(t('preferenceError'))
  }
  function openApp(appId: string, taskId?: string, startFocus = false) {
    const app = data?.apps.find((a) => a.id === appId)
    if (!app || !isSafeUrl(app.url)) {
      notify(l('invalidLink'))
      return
    }
    if (startFocus) {
      const start = Date.now()
      const session = { appId, taskId, start, end: start + app.dailyMinutes * 60000 }
      if (readSettings().reminders.soundEnabled) enableAudio()
      storeFocus(session)
      setFocus(session)
    }
    if (app.openMode === 'split' && /^https?:/i.test(app.url)) {
      previewApp(app.id)
      go('apps', { category: '', app: app.id })
    } else window.open(app.url, '_blank', 'noopener,noreferrer')
    if (startFocus || app.openMode === 'split') window.scrollTo(0, 0)
  }
  function run(fn: () => Promise<unknown>) {
    void fn().catch((err) => notify(err instanceof UserError ? err.message : t('storageError')))
  }
  function undo(ids: string[]) {
    run(async () => {
      const count = await undoBatch(ids)
      notify(l('undone', count))
    })
  }
  if (error || sync.status === 'storageError')
    return (
      <div role="alert" className="empty">
        {t('storageError')}
      </div>
    )
  if (!data || sync.status === 'starting') return <p className="empty">{t('starting')}</p>
  const { today } = sync
  const filter = filters?.[page] ?? {}
  const subject = data.subjects.find((s) => s.id === filter.subject)?.id ?? ''
  const hub: Hub = {
    ...i18n,
    ...data,
    today,
    page,
    goal,
    filter,
    subject,
    go,
    edit,
    notify,
    run,
    undo,
    setGoal,
    openApp,
    preview: data.apps.find(
      (a) => a.id === previewId && a.openMode === 'split' && isSafeUrl(a.url) && /^https?:/i.test(a.url),
    ),
    closePreview: () => previewApp(''),
    focus: focus && data.apps.some((a) => a.id === focus.appId) ? focus : undefined,
    stopFocus,
    theme,
    toggleTheme,
    toggleLanguage,
    commands: () => setPalette(true),
  }
  return (
    <HubContext.Provider value={hub}>
      <Navigation />
      <main className={'main ' + page}>
        <div className="topbar row spread">
          <div className="row">
            <h1>{page === 'home' ? l('overview') : t(page)}</h1>
            <span className="date">
              {parseLocalDate(today).toLocaleDateString(locale, {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                weekday: 'long',
              })}
            </span>
          </div>
          <Preferences />
        </div>
        <Rollover sync={sync} />
        <Alerts />
        {page === 'home' ? (
          <Home />
        ) : page === 'cards' ? (
          <Cards />
        ) : page === 'planner' ? (
          <Planner />
        ) : (
          <Suspense fallback={<p>{l('loading')}</p>}>
            {page === 'apps' ? <Apps /> : page === 'settings' ? <Settings /> : <Workspace />}
          </Suspense>
        )}
      </main>
      {palette && <Commands close={() => setPalette(false)} />}
      {editor?.kind === 'task' ? (
        <TaskForm editor={editor} />
      ) : editor?.kind === 'card' ? (
        <CardForm item={editor.item} />
      ) : editor?.kind === 'options' ? (
        <Options />
      ) : editor ? (
        <Structure editor={editor} />
      ) : null}
      {toast && (
        <div role="status" className="toast row">
          {toast.text}
          {toast.undo && (
            <button
              onClick={() => {
                setToast(undefined)
                toast.undo?.()
              }}
            >
              <Undo2 />
              {t('undo')}
            </button>
          )}
          <Icon label={l('close')} onClick={() => setToast(undefined)}>
            <X />
          </Icon>
        </div>
      )}
    </HubContext.Provider>
  )
}
