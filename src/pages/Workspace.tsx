import { useState } from 'react'
import {
  Columns2,
  FileText,
  FileUp,
  FolderPlus,
  Image,
  NotebookPen,
  PanelLeft,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { db } from '../db/database'
import { id, UserError } from '../db/actions'
import { useHub, useLive } from '../hooks/useHub'
import type { Attachment, Note } from '../types'
import { tags } from '../utils/study'
import {
  Empty,
  Icon,
  Modal,
  required,
  SubjectField,
  SubjectFilter,
  SubjectLabel,
  Tabs,
  value,
} from '../components/UI'
import { NoteEditor } from '../components/NoteEditor'
import { Reader, fileType } from '../components/Reader'

const loadFiles = () => db.attachments.orderBy('createdAt').reverse().toArray()
function ResourceForm({
  kind,
  note,
  file,
  close,
}: {
  kind: 'note' | 'file'
  note?: Note
  file?: Attachment
  close: () => void
}) {
  const { l, subjects, subject, folders, filter, go } = useHub()
  const item = kind === 'note' ? note : file
  const [owner, setOwner] = useState(item?.subject || subject || subjects[0]?.id)
  const folder = folders.find((f) => f.id === (item ? item.folderId : filter.folder) && f.subject === owner)
  const title =
    kind === 'note'
      ? item
        ? l('editNoteDetails')
        : l('newNote')
      : item
        ? l('editFile')
        : l('importMaterial')
  return (
    <Modal
      title={title}
      close={close}
      submit={async (f) => {
        const key = item?.id ?? id()
        const now = Date.now()
        const common = {
          id: key,
          createdAt: item?.createdAt ?? now,
          folderId: value(f, 'folder') || undefined,
          subject: value(f, 'subject'),
          tags: tags(value(f, 'tags')),
        }
        const name = () => required(f, 'name', l('enterAName'))
        if (kind === 'note') {
          const patch = { ...common, title: name(), updatedAt: now }
          if (note) await db.notes.update(key, patch)
          else await db.notes.add({ ...patch, content: '' })
        } else if (file) {
          await db.attachments.update(key, { ...common, name: name() })
        } else {
          const source = f.get('file')
          const error = l('chooseAReadablePDFOrPNGJPEG')
          if (!(source instanceof File)) throw new UserError(error)
          const mimeType = await fileType(source)
          if (!mimeType) throw new UserError(error)
          await db.attachments.add({
            ...common,
            mimeType,
            name: source.name,
            size: source.size,
            blob: source,
          })
        }
        go('workspace', {
          subject: common.subject,
          folder: common.folderId ?? '',
          [kind]: key,
          mode: kind,
          query: '',
        })
      }}
    >
      {kind === 'file' && !file ? (
        <label>
          {l('pdfOrImage')}
          <input
            type="file"
            name="file"
            accept="application/pdf,image/png,image/jpeg,image/gif,image/webp,image/avif,image/bmp"
            required
          />
        </label>
      ) : (
        <label>
          {l('name')}
          <input name="name" autoFocus required defaultValue={note?.title ?? file?.name} />
        </label>
      )}
      <SubjectField initial={owner} onChange={setOwner} />
      <label>
        {l('folder')}
        <select key={owner} name="folder" defaultValue={folder?.id ?? ''}>
          <option value="">{l('unfiled')}</option>
          {folders
            .filter((f) => f.subject === owner)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        {l('tagsCommaSeparated')}
        <input name="tags" defaultValue={item?.tags.join(', ')} />
      </label>
    </Modal>
  )
}

export default function Workspace() {
  const { data: files = [], error } = useLive(loadFiles)
  const { go, l, t, subjects, subject, filter, edit, folders, notes } = useHub()
  const [modal, setModal] = useState<'note' | 'file' | 'editNote' | 'editFile' | 'remove'>()
  const [hidden, hide] = useState(false)
  const owner = subjects.find((s) => s.id === subject)
  const folder = folders.find((f) => f.id === filter.folder && (!subject || f.subject === subject))
  const query = (filter.query ?? '').trim().toLowerCase()
  const scope = (item: Note | Attachment) =>
    (!subject || item.subject === subject) && (!folder || item.folderId === folder.id)
  const matches = (item: Note | Attachment) =>
    ['title' in item ? item.title : item.name, ...item.tags].join(' ').toLowerCase().includes(query)
  const scopedNotes = notes.filter(scope)
  const scopedFiles = files.filter(scope)
  const note = scopedNotes.find((n) => n.id === filter.note) ?? scopedNotes[0]
  const file = scopedFiles.find((n) => n.id === filter.file) ?? scopedFiles[0]
  const mode =
    filter.mode === 'split' && note && file
      ? 'split'
      : filter.mode === 'file' || (filter.mode !== 'note' && !note && file)
        ? 'file'
        : 'note'
  const split = mode === 'split'
  const select = (key: 'note' | 'file', id: string) =>
    go('workspace', { [key]: id, mode: split ? 'split' : key })
  const create = (kind: 'note' | 'file') => (subjects.length ? setModal(kind) : edit({ kind: 'subject' }))
  const close = () => setModal(undefined)
  return (
    <>
      <div className="toolbar">
        <Icon label={l('toggleLibrary')} onClick={() => hide(!hidden)}>
          <PanelLeft />
        </Icon>
        <SubjectFilter />
        {owner && (
          <Icon label={l('manageSubject')} onClick={() => edit({ kind: 'subject', item: owner })}>
            <Pencil />
          </Icon>
        )}
        <select
          aria-label={l('filterFolder')}
          value={folder?.id ?? ''}
          onChange={(e) => {
            const key = e.target.value
            go('workspace', {
              folder: key,
              subject: folders.find((f) => f.id === key)?.subject ?? subject,
              note: '',
              file: '',
              query: '',
            })
          }}
        >
          <option value="">{l('allFolders')}</option>
          {folders
            .filter((f) => !owner || f.subject === owner.id)
            .map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
        </select>
        {folder && (
          <Icon
            label={l('manageFolder')}
            onClick={() => edit({ kind: 'folder', subject: folder.subject, item: folder })}
          >
            <Pencil />
          </Icon>
        )}
        <Icon
          label={l('newFolder')}
          onClick={() => edit(subjects.length ? { kind: 'folder', subject } : { kind: 'subject' })}
        >
          <FolderPlus />
        </Icon>
        <button className="secondary push" onClick={() => create('file')}>
          <FileUp />
          {l('import2')}
        </button>
        <button className="primary" onClick={() => create('note')}>
          <Plus />
          {l('newNote')}
        </button>
      </div>
      <div className={'desk' + (hidden ? ' collapsed' : '')}>
        {!hidden && (
          <aside className="panel library">
            <div className="search">
              <Search />
              <input
                type="search"
                value={filter.query ?? ''}
                placeholder={l('nameOrTag')}
                onChange={(e) => go('workspace', { query: e.target.value })}
              />
            </div>
            <div className="shelf">
              <h3>
                {t('notes')} · {scopedNotes.filter(matches).length}
              </h3>
              {scopedNotes.filter(matches).map((n) => (
                <button
                  className="resource"
                  key={n.id}
                  aria-pressed={mode !== 'file' && n.id === note?.id}
                  onClick={() => select('note', n.id)}
                >
                  <NotebookPen />
                  <span>
                    {n.title}
                    <small>{n.tags.join(' · ') || <SubjectLabel id={n.subject} />}</small>
                  </span>
                </button>
              ))}
            </div>
            <div className="shelf">
              <h3>
                {t('attachments')} · {scopedFiles.filter(matches).length}
              </h3>
              {scopedFiles.filter(matches).map((f) => (
                <button
                  className="resource"
                  key={f.id}
                  aria-pressed={mode !== 'note' && f.id === file?.id}
                  onClick={() => select('file', f.id)}
                >
                  {f.mimeType === 'application/pdf' ? <FileText /> : <Image />}
                  <span>
                    {f.name}
                    <small>{f.tags.join(' · ') || Math.ceil(f.size / 1024) + ' KB'}</small>
                  </span>
                </button>
              ))}
              {!scopedFiles.length && (
                <button className="upload" onClick={() => create('file')}>
                  <FileUp />
                  {l('addPDFOrImage')}
                </button>
              )}
              {error && <span className="red">{t('storageError')}</span>}
            </div>
          </aside>
        )}
        <div className="panel studio">
          <div className="row wrap studioBar">
            <Tabs
              items={{ note: t('notes'), file: t('attachments') }}
              active={split ? '' : mode}
              select={(mode) => go('workspace', { mode })}
            />
            <button
              className={split ? 'primary' : 'secondary'}
              disabled={!file || !note}
              onClick={() => go('workspace', { mode: split ? 'note' : 'split' })}
              title={l('selectAFolderWithBothANote')}
            >
              <Columns2 />
              {split ? l('exitSplit') : l('splitView')}
            </button>
            {file && mode !== 'note' && (
              <div className="row tight grow">
                <span className="truncate">{file.name}</span>
                <Icon label={l('editFile')} onClick={() => setModal('editFile')}>
                  <Pencil />
                </Icon>
                <Icon label={l('deleteFile')} onClick={() => setModal('remove')}>
                  <Trash2 />
                </Icon>
              </div>
            )}
          </div>
          <div className={'panes' + (split ? ' split' : '')}>
            {mode !== 'note' &&
              (file ? (
                <Reader key={file.id} file={file} />
              ) : (
                <Empty>
                  <button className="link" onClick={() => create('file')}>
                    {l('importAPDFOrImage')}
                  </button>
                </Empty>
              ))}
            {mode !== 'file' &&
              (note ? (
                <NoteEditor key={note.id} note={note} split={split} organize={() => setModal('editNote')} />
              ) : (
                <Empty>
                  <button className="link" onClick={() => create('note')}>
                    {l('createANote')}
                  </button>
                </Empty>
              ))}
          </div>
        </div>
      </div>
      {modal && modal !== 'remove' && (
        <ResourceForm
          kind={modal === 'note' || modal === 'editNote' ? 'note' : 'file'}
          note={modal === 'editNote' ? note : undefined}
          file={modal === 'editFile' ? file : undefined}
          close={close}
        />
      )}
      {modal === 'remove' && file && (
        <Modal
          title={l('deleteFile2')}
          close={close}
          danger
          action={l('delete')}
          submit={() => db.attachments.delete(file.id)}
        >
          <p>{file.name}</p>
        </Modal>
      )}
    </>
  )
}
