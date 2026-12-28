import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import gfm from 'remark-gfm'
import sanitize from 'rehype-sanitize'
import { CalendarPlus, Download, Layers3, Pencil, Trash2 } from 'lucide-react'
import { db } from '../db/database'
import { id, removeNote } from '../db/actions'
import { useHub } from '../hooks/useHub'
import { clock } from '../utils/study'
import { isSafeUrl } from '../utils/url'
import type { Note } from '../types'
import { Icon, Modal, Tabs } from './UI'

function exportNote(note: Note) {
  const blob = new Blob([note.content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = note.title.replace(/[\\/:*?"<>|]/g, '_') + '.md'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function NoteEditor({
  note,
  split,
  organize,
}: {
  note: Note
  split: boolean
  organize: () => void
}) {
  const { today, l, notify, run, edit, go, filter, tasks } = useHub()
  const [text, setText] = useState(note.content)
  const [state, setState] = useState<'saved' | 'pending' | 'error'>('saved')
  const [stamp, setStamp] = useState(note.updatedAt)
  const [selection, setSelection] = useState('')
  const [removing, setRemoving] = useState(false)
  const [tab, setTab] = useState<'edit' | 'preview' | 'both'>(split ? 'edit' : 'both')
  const pending = useRef<string | undefined>(undefined)
  const timer = useRef<number>(undefined)
  const current = useRef(0)
  const key = note.id
  const draftKey = 'paperless:unsaved:' + key
  const input = useRef<HTMLTextAreaElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  async function flush() {
    window.clearTimeout(timer.current)
    const content = pending.current
    if (content === undefined) return
    const version = current.current
    const updatedAt = Date.now()
    try {
      const updated = await db.notes.update(key, { content, updatedAt })
      if (!updated) return
      if (version === current.current) {
        pending.current = undefined
        setStamp(updatedAt)
        setState('saved')
        try {
          sessionStorage.removeItem(draftKey)
        } catch {
          /* optional crash recovery */
        }
      }
    } catch {
      setState('error')
      notify(l('saveFailedCheckStorageAndRetry'))
    }
  }
  useEffect(() => {
    // Closing a tab can abort asynchronous writes. A same-tab reload can
    // recover the in-flight edit until IndexedDB confirms the durable save.
    function save() {
      if (pending.current !== undefined) {
        try {
          sessionStorage.setItem(draftKey, JSON.stringify({ text: pending.current, at: Date.now() }))
        } catch {
          /* use IndexedDB */
        }
        void flush()
      }
    }
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')
      if (typeof draft?.text === 'string' && draft.at >= note.updatedAt) {
        setText(draft.text)
        pending.current = draft.text
        setState('pending')
        void flush()
      } else sessionStorage.removeItem(draftKey)
    } catch {
      /* session storage may be disabled */
    }
    function selected() {
      const node = input.current
      const range = window.getSelection()
      if (node && document.activeElement === node) {
        setSelection(node.value.slice(node.selectionStart, node.selectionEnd).trim())
      } else if (
        range &&
        preview.current?.contains(range.anchorNode) &&
        preview.current.contains(range.focusNode)
      ) {
        setSelection(range.toString().trim())
      }
    }
    document.addEventListener('selectionchange', selected)
    function visibility() {
      if (document.hidden) save()
    }
    window.addEventListener('pagehide', save)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', save)
      document.removeEventListener('selectionchange', selected)
      document.removeEventListener('visibilitychange', visibility)
      save()
    }
  }, [key])
  const linked = tasks.filter((row) => row.linkedNoteId === key && row.status !== 'archived')
  function createCard() {
    if (!selection) return
    run(async () => {
      await flush()
      const now = Date.now()
      await db.flashcards.add({
        id: id(),
        type: 'basic',
        subject: note.subject,
        linkedNoteId: note.id,
        tags: note.tags,
        front: note.title,
        back: selection,
        createdAt: now,
        updatedAt: now,
        easeFactor: 2.5,
        intervalDays: 0,
        repetitions: 0,
        nextReviewDate: today,
      })
      setSelection('')
      notify(l('cardCreatedWithTheSelectionAsIts'))
    })
  }
  const mode = split && tab === 'both' ? 'edit' : tab
  return (
    <section className="editor">
      <div className="row spread wrap noteHead">
        <div className="row tight grow">
          <h2>{note.title}</h2>
          <Icon label={l('editNoteDetails')} onClick={organize}>
            <Pencil />
          </Icon>
        </div>
        <div className="row tight">
          <Icon label={l('planATask')} onClick={() => edit({ kind: 'task', noteId: key })}>
            <CalendarPlus />
          </Icon>
          <Icon label={l('exportMarkdown')} onClick={() => exportNote({ ...note, content: text })}>
            <Download />
          </Icon>
          <Icon label={l('deleteNote')} onClick={() => setRemoving(true)}>
            <Trash2 />
          </Icon>
        </div>
      </div>
      <div className="row wrap editorTools">
        <Tabs
          items={{
            edit: l('edit'),
            ...(!split ? { both: l('both') } : {}),
            preview: l('preview'),
          }}
          active={mode}
          select={setTab}
        />
        <button
          className="link"
          disabled={!selection}
          title={l('selectTextInTheEditorToCreate')}
          onMouseDown={(e) => e.preventDefault()}
          onClick={createCard}
        >
          <Layers3 />
          {l('makeCard')}
        </button>
        {state === 'error' ? (
          <button className="red" onClick={() => void flush()}>
            {l('retry')}
          </button>
        ) : (
          <small className="push" aria-live="polite">
            {state === 'pending' ? l('saving') : l('saved') + clock(stamp)}
          </small>
        )}
      </div>
      <div className={'writing ' + mode}>
        {mode !== 'preview' && (
          <textarea
            ref={input}
            onBlur={() => void flush()}
            aria-label={l('noteContent')}
            value={text}
            spellCheck={false}
            placeholder={l('writeInMarkdown')}
            onSelect={(e) =>
              setSelection(text.slice(e.currentTarget.selectionStart, e.currentTarget.selectionEnd).trim())
            }
            onChange={(e) => {
              const content = e.target.value
              current.current++
              pending.current = content
              setText(content)
              setState('pending')
              window.clearTimeout(timer.current)
              timer.current = window.setTimeout(() => void flush(), 450)
            }}
          />
        )}
        {mode !== 'edit' && (
          <div ref={preview} className="markdown">
            <Markdown
              remarkPlugins={[gfm]}
              rehypePlugins={[sanitize]}
              components={{
                img: ({ alt }) => <span>{alt}</span>,
                a: ({ href, children }) =>
                  href && isSafeUrl(href) ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {children}
                    </a>
                  ) : (
                    <span>{children}</span>
                  ),
              }}
            >
              {text}
            </Markdown>
          </div>
        )}
      </div>
      {!!linked.length && (
        <div className="row wrap related">
          <small>{l('tasks2')}</small>
          {linked.map((row) => (
            <button className="link" key={row.id} onClick={() => edit({ kind: 'task', item: row })}>
              {row.title}
            </button>
          ))}
        </div>
      )}
      {removing && (
        <Modal
          title={l('deleteThisNote')}
          danger
          close={() => setRemoving(false)}
          action={l('delete')}
          submit={async () => {
            await removeNote(key)
            go('workspace', { note: '', mode: filter.mode === 'split' ? 'file' : 'note' })
          }}
        >
          <p>{note.title}</p>
        </Modal>
      )}
    </section>
  )
}
