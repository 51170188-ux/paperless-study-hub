import { useEffect, useRef, useState } from 'react'
import {
  Archive,
  Bell,
  Database,
  Download,
  FileUp,
  Languages,
  Moon,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Volume2,
} from 'lucide-react'
import { useHub } from '../hooks/useHub'
import { Modal } from '../components/UI'
import { readSettings, saveSettings } from '../db/settings'
import {
  BackupLimit,
  clearTransientState,
  createBackup,
  parseBackup,
  removeDemo,
  resetDatabase,
  restoreBackup,
  SettingsFailure,
  type RestoreBundle,
} from '../db/backup'
import { UserError } from '../db/actions'
import { chime, enableAudio, permission } from '../utils/reminders'
import { download } from '../utils/download'
import type { AppSettings } from '../types'

function ReminderSettings() {
  const { l, t, notify } = useHub()
  const [prefs, setPrefs] = useState(() => readSettings().reminders)
  const [access, setAccess] = useState(permission)
  const [interval, setIntervalValue] = useState(String(prefs.focusIntervalMinutes ?? 15))
  const labels = {
    unsupported: l('unavailable'),
    granted: l('granted'),
    denied: l('blockedChangeSitePermissionsToAllow'),
    default: l('notRequested'),
  }
  useEffect(() => {
    const refresh = () => setAccess(permission())
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])
  function update(patch: Partial<AppSettings['reminders']>) {
    const reminders = { ...prefs, ...patch }
    if (!saveSettings({ reminders })) {
      notify(t('preferenceError'))
      return
    }
    setPrefs(reminders)
    window.dispatchEvent(new Event('study-sync'))
  }
  async function authorize() {
    try {
      const result = await Notification.requestPermission()
      setAccess(result)
      update({ notificationsEnabled: result === 'granted' })
    } catch {
      notify(l('unableToRequestNotificationsCheckBrowserPermissions'))
    }
  }
  return (
    <section className="panel stack">
      <h2 className="row">
        <Bell />
        {l('reminders')}
      </h2>
      <div className="prefLine">
        <div>
          <strong>{l('browserNotifications')}</strong>
          <small>{labels[access]}</small>
        </div>
        {access === 'default' ? (
          <button className="secondary" onClick={() => void authorize()}>
            {l('requestPermission')}
          </button>
        ) : (
          access === 'granted' && (
            <input
              aria-label={l('enableNotifications')}
              type="checkbox"
              checked={!!prefs.notificationsEnabled}
              onChange={(e) => update({ notificationsEnabled: e.target.checked })}
            />
          )
        )}
      </div>
      {(['dailyTime', 'eveningTime'] as const).map((key) => {
        const text = key === 'dailyTime' ? l('dailyStudy') : l('eveningWrapUp')
        return (
          <div className="prefLine" key={key}>
            <label className="row">
              <input
                type="checkbox"
                checked={!!prefs[key]}
                onChange={(e) =>
                  update({ [key]: e.target.checked ? (key === 'dailyTime' ? '09:00' : '21:30') : null })
                }
              />
              {text}
            </label>
            <input
              type="time"
              aria-label={text}
              disabled={!prefs[key]}
              value={prefs[key] ?? ''}
              onChange={(e) => {
                if (e.target.value) update({ [key]: e.target.value })
              }}
            />
          </div>
        )
      })}
      <label className="row">
        <input
          type="checkbox"
          checked={prefs.dueTimeEnabled}
          onChange={(e) => update({ dueTimeEnabled: e.target.checked })}
        />
        {l('remindMeWhenTasksAreDue')}
      </label>
      <div className="prefLine">
        <label className="row">
          <input
            type="checkbox"
            checked={!!prefs.focusIntervalMinutes}
            onChange={(e) =>
              update({ focusIntervalMinutes: e.target.checked ? Number(interval) || 15 : null })
            }
          />
          {l('focusIntervalMin')}
        </label>
        <input
          type="number"
          aria-label={l('intervalMinutes')}
          disabled={!prefs.focusIntervalMinutes}
          min={1}
          max={1440}
          value={interval}
          onChange={(e) => {
            setIntervalValue(e.target.value)
            if (e.target.value && e.target.validity.valid)
              update({ focusIntervalMinutes: Number(e.target.value) })
          }}
          onBlur={() => setIntervalValue(String(prefs.focusIntervalMinutes ?? 15))}
        />
      </div>
      <div className="prefLine">
        <label className="row">
          <input
            type="checkbox"
            checked={prefs.soundEnabled}
            onChange={(e) => {
              if (e.target.checked) enableAudio()
              update({ soundEnabled: e.target.checked })
            }}
          />
          {l('reminderSound')}
        </label>
        <button
          className="link"
          disabled={!prefs.soundEnabled}
          onClick={() => {
            enableAudio()
            window.setTimeout(chime, 90)
          }}
        >
          <Volume2 />
          {l('playSound')}
        </button>
      </div>
      <small>{l('remindersOnlyRunWhileABrowserTab')}</small>
    </section>
  )
}

function Backups() {
  const { l, t, today, locale, notify, filter } = useHub()
  const [last, setLast] = useState(() => readSettings().lastBackupAt)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [bundle, setBundle] = useState<RestoreBundle>()
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    if (filter.section === 'backup') section.current?.scrollIntoView({ block: 'start' })
  }, [filter.section])
  function issue(err: unknown) {
    if (err instanceof BackupLimit) return l('limitExceededJSONUpToMBZIP')
    if (err instanceof SettingsFailure) return t('preferenceError')
    if (err instanceof Error && err.name === 'QuotaExceededError')
      return l('insufficientStorageNothingWasWrittenFreeSpace')
    return l('invalidBackupBrokenReferencesOrUnreadableAttachments')
  }
  async function exportFile(full: boolean) {
    setBusy(true)
    setError('')
    try {
      const blob = await createBackup(full)
      download(blob, 'Paperless-' + today + (full ? '.zip' : '.json'))
      const lastBackupAt = Date.now()
      if (!saveSettings({ lastBackupAt, backupDismissedOn: undefined })) setError(t('preferenceError'))
      else setLast(lastBackupAt)
      notify(l('downloadStartedCheckThatTheFileWas'))
    } catch (err) {
      setError(issue(err))
    } finally {
      setBusy(false)
    }
  }
  async function read(file: File) {
    setError('')
    setBusy(true)
    try {
      setMode('merge')
      setBundle(await parseBackup(file))
    } catch (err) {
      setError(issue(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="panel stack backup" ref={section}>
      <h2 className="row">
        <Archive />
        {l('backupAndRestore')}
      </h2>
      <small>
        {l('lastExport')} · {last ? new Date(last).toLocaleString(locale) : l('never')}
      </small>
      <div className="prefLine">
        <div>
          <strong>{l('lightweightJSON')}</strong>
          <small>{l('recordsAndPreferencesWithoutPDFsOrImages')}</small>
        </div>
        <button className="secondary" disabled={busy} onClick={() => void exportFile(false)}>
          <Download />
          JSON
        </button>
      </div>
      <div className="prefLine">
        <div>
          <strong>{l('fullZIP')}</strong>
          <small>{l('allRecordsAndOriginalAttachments')}</small>
        </div>
        <button className="primary" disabled={busy} onClick={() => void exportFile(true)}>
          <Download />
          ZIP
        </button>
      </div>
      <label>
        <span className="row">
          <FileUp />
          {l('selectABackup')}
        </span>
        <input
          type="file"
          accept=".json,.zip,application/json,application/zip"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void read(file)
          }}
        />
      </label>
      {busy && <small role="status">{l('processingLocally')}</small>}
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <small>{l('filesAreProcessedOnThisDeviceStore')}</small>
      {bundle && (
        <Modal
          title={l('restoreBackup')}
          danger={mode === 'replace'}
          close={() => setBundle(undefined)}
          action={mode === 'merge' ? l('mergeData') : l('replaceData')}
          submit={async () => {
            try {
              await restoreBackup(bundle, mode)
            } catch (err) {
              throw new UserError(
                err instanceof SettingsFailure ||
                (err instanceof Error && err.name === 'QuotaExceededError')
                  ? issue(err)
                  : l('restoreFailedAndWasRolledBackCheck'),
              )
            }
            clearTransientState()
            location.reload()
          }}
        >
          <p>{new Date(bundle.data.exportedAt).toLocaleString(locale)}</p>
          <small>
            {t('notes')} {bundle.data.notes.length} · {t('cards')} {bundle.data.flashcards.length} ·{' '}
            {t('planner')} {bundle.data.tasks.length} · {t('attachments')} {bundle.files.length}
          </small>
          <label>
            {l('importMode')}
            <select
              value={mode}
              onChange={(e) => setMode(e.target.value === 'replace' ? 'replace' : 'merge')}
            >
              <option value="merge">{l('merge')}</option>
              <option value="replace">{l('replace')}</option>
            </select>
          </label>
          {mode === 'merge' ? (
            <p>{l('keepLocalOnlyRecordsAndPreferencesIncoming')}</p>
          ) : (
            <>
              <p className="warning">{l('allLocalDataAttachmentsAndPreferencesWill')}</p>
              <label className="row">
                <input type="checkbox" required />
                {l('iConfirmReplacementOfLocalData')}
              </label>
            </>
          )}
        </Modal>
      )}
    </section>
  )
}
function Cleanup() {
  const { l } = useHub()
  const [kind, setKind] = useState<'demo' | 'all'>()
  const all = kind === 'all'
  const demo = l('removeDemoData')
  const reset = l('resetAllData')
  return (
    <section className="panel stack">
      <h2 className="row">
        <Database />
        {l('deviceData')}
      </h2>
      <div className="row wrap spread">
        <button className="secondary" onClick={() => setKind('demo')}>
          {demo}
        </button>
        <button className="red" onClick={() => setKind('all')}>
          <Trash2 />
          {reset}
        </button>
      </div>
      {kind && (
        <Modal
          title={all ? reset : demo}
          danger
          close={() => setKind(undefined)}
          action={l('confirmRemoval')}
          submit={async () => {
            if (all) await resetDatabase()
            else await removeDemo()
            clearTransientState()
            location.reload()
          }}
        >
          <p>
            {all
              ? l('allStudyRecordsAttachmentsAndPreferencesWill')
              : l('removesDemoContentIncludingEditsToIt')}
          </p>
          <label className="row">
            <input type="checkbox" required />
            {l('iUnderstandThisCannotBeUndone')}
          </label>
        </Modal>
      )}
    </section>
  )
}
export default function Settings() {
  const { theme, toggleTheme, toggleLanguage, goal, edit, l } = useHub()
  return (
    <div className="settingsGrid">
      <div className="stack">
        <section className="panel stack">
          <h2 className="row">
            <SlidersHorizontal />
            {l('studyPreferences')}
          </h2>
          <div className="prefLine">
            {l('appearance')}
            <button className="secondary" onClick={toggleTheme}>
              {theme === 'paper' ? (
                <>
                  <Sun />
                  {l('paper')}
                </>
              ) : (
                <>
                  <Moon />
                  {l('dark')}
                </>
              )}
            </button>
          </div>
          <div className="prefLine">
            {l('language')}
            <button className="secondary" onClick={toggleLanguage}>
              <Languages />
              {l('english')}
            </button>
          </div>
          <div className="prefLine">
            <div>
              <strong>
                {l('dailyGoal')} · {goal} {l('min')}
              </strong>
              <small>
                {readSettings().rolloverMode === 'auto'
                  ? l('automaticallyMoveToToday')
                  : l('askBeforeMoving')}
              </small>
            </div>
            <button className="link" onClick={() => edit({ kind: 'options' })}>
              {l('editPlanPreferences')}
            </button>
          </div>
        </section>
        <ReminderSettings />
      </div>
      <div className="stack">
        <Backups />
        <Cleanup />
        <small className="row">
          <ShieldCheck />
          {l('localStorageZeroTelemetryNoCloudSync')}
        </small>
      </div>
    </div>
  )
}
