import { useEffect, useRef, useState } from 'react'
import { Search, CornerDownLeft } from 'lucide-react'
import { useHub, type Screen } from '../hooks/useHub'
import { matchScore } from '../utils/search'
import { Modal } from './UI'

export function Commands({ close }: { close: () => void }) {
  const { notes, cards, tasks, apps, go, t, l, subjects, edit, toggleLanguage, toggleTheme, today } =
    useHub()
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const entries: { name: string; type: string; run: () => void; terms?: string }[] = []
  const quick = l('action')
  entries.push(
    {
      name: subjects.length ? l('newTask') : l('newSubject'),
      type: quick,
      run: () => edit(subjects.length ? { kind: 'task' } : { kind: 'subject' }),
    },
    { name: l('toggleTheme'), type: quick, run: toggleTheme },
    { name: t('switchLanguage'), type: quick, run: toggleLanguage },
  )
  for (const page of ['home', 'workspace', 'cards', 'planner', 'apps', 'settings'] as Screen[]) {
    entries.push({ name: t(page), type: l('page'), run: () => go(page) })
  }
  for (const n of notes)
    entries.push({
      name: n.title,
      type: t('notes'),
      terms: n.content + ' ' + n.tags.join(' '),
      run: () =>
        go('workspace', {
          subject: n.subject,
          folder: n.folderId ?? '',
          mode: 'note',
          note: n.id,
          query: '',
        }),
    })
  for (const task of tasks)
    entries.push({
      name: task.title,
      type: t('planner'),
      terms: task.note,
      run: () => {
        go('planner', {
          subject: '',
          view: task.status === 'backlog' ? 'backlog' : task.targetDate > today ? 'future' : 'today',
        })
        edit({ kind: 'task', item: task })
      },
    })
  for (const card of cards)
    entries.push({
      name: card.type === 'basic' ? card.front : card.text,
      type: t('cards'),
      terms: (card.type === 'basic' ? card.back : (card.extra ?? '')) + ' ' + card.tags.join(' '),
      run: () => {
        go('cards', { mode: 'list', subject: card.subject, tag: '' })
        edit({ kind: 'card', item: card })
      },
    })
  for (const app of apps)
    entries.push({
      name: app.name,
      type: t('apps'),
      terms: app.url,
      run: () => go('apps', { category: '', app: app.id }),
    })
  const results = entries
    .map((row) => ({ ...row, score: matchScore(row.name + ' ' + (row.terms ?? ''), query) }))
    .filter((row) => Number.isFinite(row.score))
    .sort((a, b) => a.score - b.score)
  useEffect(() => {
    input.current?.focus()
  }, [])
  useEffect(() => {
    list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index])
  function choose(i: number) {
    const item = results[i]
    if (item) {
      close()
      item.run()
    }
  }
  return (
    <Modal title={l('quickCommands')} close={close} wide>
      <div className="search">
        <Search />
        <input
          ref={input}
          placeholder={l('searchNotesTasksCardsAndApps')}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setIndex(0)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter') {
              e.preventDefault()
              choose(index)
            }
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
              e.preventDefault()
              setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
            }
          }}
        />
      </div>
      <div className="cmdList" ref={list}>
        {results.map((row, i) => (
          <button key={i} type="button" data-active={index === i} onClick={() => choose(i)}>
            <small>{row.type}</small>
            <span className="truncate grow">{row.name}</span>
            {index === i && <CornerDownLeft />}
          </button>
        ))}
        {!results.length && <p>{l('noResults')}</p>}
      </div>
    </Modal>
  )
}
