import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  CalendarPlus,
  Check,
  Download,
  ExternalLink,
  FileUp,
  Pencil,
  Plus,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import { db } from '../db/database'
import { id, UserError } from '../db/actions'
import { appKit, deleteApp, importKit, swapApps } from '../db/apps'
import { appSchema, kitSchema } from '../db/schema'
import type { StudyApp } from '../types'
import { useHub } from '../hooks/useHub'
import { Empty, Icon, Modal, required, value } from '../components/UI'
import { isSafeUrl } from '../utils/url'
import { download, jsonFile } from '../utils/download'

function useCategories() {
  const { l } = useHub()
  return {
    reading: l('reading'),
    video: l('video'),
    practice: l('practice'),
    memory: l('memory'),
    tools: l('tools'),
  }
}
function AppForm({ item, close }: { item?: StudyApp; close: () => void }) {
  const { l, apps, go } = useHub()
  const categories = useCategories()
  const [url, setUrl] = useState(item?.url ?? '')
  const [split, setSplit] = useState(item?.openMode === 'split')
  const custom = /^(anki|obsidian):/i.test(url.trim())
  return (
    <Modal
      title={item ? l('editApp') : l('addApp')}
      close={close}
      submit={async (f) => {
        if (!isSafeUrl(url)) throw new UserError(l('enterAValidHttpsHttpObsidianOr'))
        const row = appSchema.safeParse({
          ...item,
          id: item?.id ?? id(),
          createdAt: item?.createdAt ?? Date.now(),
          name: required(f, 'name', l('enterAnAppName')),
          url: url.trim(),
          category: value(f, 'category'),
          openMode: split && !custom ? 'split' : 'new-tab',
          dailyMinutes: Number(value(f, 'minutes')),
          checkIn: f.has('checkIn'),
          emoji: value(f, 'emoji') || undefined,
          sortOrder: item?.sortOrder ?? (apps.at(-1)?.sortOrder ?? -1) + 1,
        })
        if (!row.success) throw new UserError(l('checkTheAddressAndDuration'))
        await db.studyApps.put(row.data)
        go('apps', { category: '', app: row.data.id })
      }}
    >
      <label>
        {l('appName')}
        <input name="name" autoFocus required maxLength={80} defaultValue={item?.name} />
      </label>
      <label>
        {l('appURL')}
        <input
          type="text"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          placeholder="https://"
          required
        />
      </label>
      <div className="pair">
        <label>
          {l('category')}
          <select name="category" defaultValue={item?.category ?? 'tools'}>
            {Object.entries(categories).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l('emojiOptional')}
          <input name="emoji" defaultValue={item?.emoji} maxLength={12} placeholder={l('automaticColor')} />
        </label>
        <label>
          {l('openIn')}
          <select
            value={split && !custom ? 'split' : 'new-tab'}
            onChange={(e) => setSplit(e.target.value === 'split')}
          >
            <option value="new-tab">{l('newTab')}</option>
            <option disabled={custom} value="split">
              {l('splitPreview')}
            </option>
          </select>
        </label>
        <label>
          {l('minutesPerDay')}
          <input
            name="minutes"
            type="number"
            defaultValue={item?.dailyMinutes ?? 25}
            min={1}
            max={1440}
            required
          />
        </label>
      </div>
      <label className="row">
        <input name="checkIn" type="checkbox" defaultChecked={item?.checkIn ?? true} />
        {l('showLinkedTasksWhenFocusEnds')}
      </label>
    </Modal>
  )
}

function AppPreview({ app }: { app: StudyApp }) {
  const { l, closePreview, openApp, focus } = useHub()
  return (
    <section className="panel appPreview stack">
      <div className="row spread wrap">
        <h2>{app.name}</h2>
        <div className="row">
          <a className="link row" href={app.url} target="_blank" rel="noopener noreferrer">
            {l('openInNewWindow')}
            <ExternalLink />
          </a>
          <Icon label={l('closePreview')} onClick={closePreview}>
            <X />
          </Icon>
        </div>
      </div>
      <small>{l('someSitesBlockEmbeddingIfThisView')}</small>
      <iframe
        key={app.url}
        title={app.name}
        src={app.url}
        referrerPolicy="no-referrer"
        sandbox="allow-forms allow-scripts allow-popups allow-presentation"
      />
      {!focus && (
        <button className="secondary" onClick={() => openApp(app.id, undefined, true)}>
          <Timer />
          {l('startFocus')}
        </button>
      )}
    </section>
  )
}
export default function Apps() {
  const {
    l,
    apps,
    go,
    filter,
    edit,
    openApp,
    preview,
    run,
    notify,
    focus,
    stopFocus,
    closePreview,
    subjects,
    tasks,
  } = useHub()
  const categories = useCategories()
  const [form, setForm] = useState<StudyApp | 'add' | 'import'>()
  const [remove, setRemove] = useState<StudyApp>()
  const close = () => setForm(undefined)
  const rows = apps.filter((a) => !filter.category || a.category === filter.category)
  const selected = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!preview) selected.current?.scrollIntoView({ block: 'nearest' })
  }, [filter.app, preview])
  const colors = ['#2e7364', '#8e6333', '#4e688f', '#87577d', '#685fa0']
  return (
    <>
      <div className="toolbar">
        <select
          aria-label={l('filterCategory')}
          value={filter.category ?? ''}
          onChange={(e) => go('apps', { category: e.target.value, app: '' })}
        >
          <option value="">{l('allCategories')}</option>
          {Object.entries(categories).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
        <button className="secondary push" onClick={() => setForm('import')}>
          <FileUp />
          {l('importKit')}
        </button>
        <button
          className="secondary"
          disabled={!apps.length}
          onClick={() => download(jsonFile(appKit(apps)), 'study-apps.json')}
        >
          <Download />
          {l('exportKit')}
        </button>
        <button className="primary" onClick={() => setForm('add')}>
          <Plus />
          {l('addApp')}
        </button>
      </div>
      <div className={preview ? 'appSplit' : 'stack'}>
        <div className="appGrid">
          {rows.length === 0 && <Empty>{l('noAppsInThisCategory')}</Empty>}
          {rows.map((app, i) => {
            const linked = tasks.filter((row) => row.linkedAppId === app.id && row.status === 'pending')
            const color = app.color ?? colors[app.name.charCodeAt(0) % colors.length]
            return (
              <section
                key={app.id}
                ref={filter.app === app.id ? selected : null}
                className={'panel stack appCard' + (filter.app === app.id ? ' selected' : '')}
              >
                <div className="row">
                  <span className="appIcon" style={{ background: app.emoji ? undefined : color }}>
                    {app.emoji || Array.from(app.name)[0]}
                  </span>
                  <div className="grow">
                    <h2 className="truncate" title={app.name}>
                      {app.name}
                    </h2>
                    <small>
                      {categories[app.category]} · {app.dailyMinutes} {l('min')}
                    </small>
                  </div>
                  <Icon label={l('editApp')} onClick={() => setForm(app)}>
                    <Pencil />
                  </Icon>
                </div>
                <div className="row spread">
                  <small className="truncate" title={app.url}>
                    {app.url}
                  </small>
                  {app.checkIn && (
                    <small className="row tight checkin">
                      <Check />
                      {l('checkIn')}
                    </small>
                  )}
                </div>
                <div className="row wrap">
                  <button className="secondary" onClick={() => openApp(app.id)}>
                    {app.openMode === 'split' ? l('preview') : l('open')}
                    <ArrowUpRight />
                  </button>
                  <button
                    className="primary grow"
                    disabled={!!focus}
                    title={focus ? l('finishYourCurrentSessionFirst') : undefined}
                    onClick={() => openApp(app.id, undefined, true)}
                  >
                    <Timer />
                    {l('openFocus')}
                  </button>
                </div>
                <div className="row tight appTools">
                  <Icon
                    label={l('moveUp')}
                    disabled={i === 0}
                    onClick={() => run(() => swapApps(app.id, rows[i - 1]!.id))}
                  >
                    <ArrowUp />
                  </Icon>
                  <Icon
                    label={l('moveDown')}
                    disabled={i === rows.length - 1}
                    onClick={() => run(() => swapApps(app.id, rows[i + 1]!.id))}
                  >
                    <ArrowDown />
                  </Icon>
                  <button
                    className="link push"
                    onClick={() =>
                      edit(subjects.length ? { kind: 'task', appId: app.id } : { kind: 'subject' })
                    }
                  >
                    <CalendarPlus />
                    {l('newTask')}
                  </button>
                  <Icon label={l('deleteApp')} onClick={() => setRemove(app)}>
                    <Trash2 />
                  </Icon>
                </div>
                {linked.length > 0 && (
                  <div className="row wrap">
                    {linked.map((row) => (
                      <button
                        className="link"
                        key={row.id}
                        onClick={() => edit({ kind: 'task', item: row })}
                      >
                        {row.title}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
        {preview && <AppPreview app={preview} />}
      </div>
      {form && form !== 'import' && <AppForm item={form === 'add' ? undefined : form} close={close} />}
      {form === 'import' && (
        <Modal
          title={l('importAppKit')}
          close={close}
          action={l('import')}
          submit={async (f) => {
            const file = f.get('file') as File
            let source
            try {
              if (file.size > 4 * 1024 * 1024) throw new Error()
              source = kitSchema.parse(JSON.parse(await file.text()))
            } catch {
              throw new UserError(l('invalidFormatOrURLSelectAnApp'))
            }
            const n = await importKit(source)
            go('apps', { category: '', app: '' })
            notify(l('appsAddedDuplicateURLsSkipped', n))
          }}
        >
          <label>
            {l('appKitJSON')}
            <input type="file" accept=".json,application/json" name="file" required />
          </label>
          <small>{l('onlyNewAddressesAreAddedSitesWill')}</small>
        </Modal>
      )}
      {remove && (
        <Modal
          title={l('deleteApp2')}
          close={() => setRemove(undefined)}
          action={l('delete')}
          danger
          submit={async () => {
            await deleteApp(remove.id)
            if (preview?.id === remove.id) closePreview()
            if (focus?.appId === remove.id) stopFocus()
          }}
        >
          <p>
            {remove.name} · {l('linkedTasksWillBeKeptThisApp')}
          </p>
        </Modal>
      )}
    </>
  )
}
