import { useState } from 'react'
import { db } from '../db/database'
import { id, removeFolder, removeSubject, UserError } from '../db/actions'
import { readSettings, saveSettings } from '../db/settings'
import { useHub, type Editor } from '../hooks/useHub'
import { Modal, value, required, SubjectField } from './UI'

export function Structure({ editor }: { editor: Extract<Editor, { kind: 'subject' | 'folder' }> }) {
  const { l, subjects, folders, edit, go, page, subject, filter } = useHub()
  const [deleting, setDeleting] = useState(false)
  const item = editor.item
  const isSubject = editor.kind === 'subject'
  const name = isSubject ? l('subject') : l('folder')
  const close = () => edit(null)
  const others = subjects.filter((s) => s.id !== item?.id)
  const warning = l('createAnotherSubjectAndChooseItAs')
  if (item && deleting)
    return (
      <Modal
        title={l('delete2') + name + ' · ' + item.name}
        close={close}
        danger
        action={l('confirmDeletion')}
        submit={async (f) => {
          if (isSubject) {
            const target = value(f, 'target')
            await removeSubject(item.id, target, warning)
            if (subject === item.id) go(page, { subject: target, folder: '' })
          } else {
            await removeFolder(item.id)
            if (filter.folder === item.id) go(page, { folder: '' })
          }
        }}
      >
        {isSubject ? (
          <label>
            {l('moveLinkedContentTo')}
            <select name="target">
              <option value="">{l('onlyDeleteIfEmpty')}</option>
              {others.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>{l('notesAndFilesWillStayInTheir')}</p>
        )}
      </Modal>
    )
  return (
    <Modal
      title={(item ? l('manage') : l('new')) + name}
      close={close}
      submit={async (f) => {
        const title = required(f, 'name', l('enterAName'))
        const key = item?.id ?? id()
        const createdAt = item?.createdAt ?? Date.now()
        const owner = editor.kind === 'folder' ? editor.item?.subject || value(f, 'subject') : ''
        if (
          (isSubject ? subjects : folders.filter((x) => x.subject === owner)).some(
            (x) => x.id !== key && x.name === title,
          )
        )
          throw new UserError(l('nameAlreadyInUse'))
        if (isSubject) {
          await db.subjects.put({ ...item, id: key, name: title, createdAt, color: value(f, 'color') })
          if (!item)
            go(page === 'home' ? 'workspace' : page, {
              subject: key,
              folder: '',
              note: '',
              file: '',
              tag: '',
            })
        } else {
          await db.folders.put({ ...item, id: key, name: title, createdAt, subject: owner })
          if (!item) go('workspace', { subject: owner, folder: key, note: '', file: '' })
        }
      }}
    >
      {editor.kind === 'folder' && !item && <SubjectField initial={editor.subject} />}
      <label>
        {l('name')}
        <input name="name" autoFocus defaultValue={item?.name} maxLength={64} required />
      </label>
      {editor.kind === 'subject' && (
        <label>
          {l('color')}
          <input type="color" name="color" defaultValue={editor.item?.color ?? '#427c74'} />
        </label>
      )}
      {item && (
        <button className="red" type="button" onClick={() => setDeleting(true)}>
          {l('delete2') + name}
        </button>
      )}
    </Modal>
  )
}

export function Options() {
  const { l, edit, goal, setGoal, t } = useHub()
  return (
    <Modal
      title={l('planPreferences')}
      close={() => edit(null)}
      submit={async (f) => {
        const dailyGoalMinutes = Number(value(f, 'minutes'))
        const rolloverMode = value(f, 'mode') === 'auto' ? 'auto' : 'manual'
        if (!saveSettings({ dailyGoalMinutes, rolloverMode })) throw new UserError(t('preferenceError'))
        setGoal(dailyGoalMinutes)
        window.dispatchEvent(new Event('study-sync'))
      }}
    >
      <label>
        {l('dailyGoalMinutes')}
        <input type="number" name="minutes" required min={1} max={1440} defaultValue={goal} />
      </label>
      <label>
        {l('overdueTasks')}
        <select name="mode" defaultValue={readSettings().rolloverMode}>
          <option value="auto">{l('automaticallyMoveToToday')}</option>
          <option value="manual">{l('askBeforeMoving')}</option>
        </select>
      </label>
    </Modal>
  )
}
