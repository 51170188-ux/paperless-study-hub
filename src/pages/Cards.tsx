import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  FileText,
  Flame,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react'
import { db } from '../db/database'
import { grade, id, UserError } from '../db/actions'
import { useHub } from '../hooks/useHub'
import type { Flashcard, Rating } from '../types'
import { studyStats, tags } from '../utils/study'
import { parseCloze, maskCloze } from '../utils/cloze'
import { reviewCard } from '../utils/sm2'
import {
  Empty,
  Icon,
  Modal,
  required,
  SubjectField,
  SubjectLabel,
  SubjectFilter,
  Tabs,
  value,
} from '../components/UI'

export function CardForm({ item }: { item?: Flashcard }) {
  const { edit, l, t, notes, today, subject, subjects } = useHub()
  const [kind, setKind] = useState<Flashcard['type']>(item?.type ?? 'basic')
  const [owner, setOwner] = useState(item?.subject || subject || subjects[0]?.id)
  const message = l('enterTheQuestionAndAnswer')
  return (
    <Modal
      title={item ? l('editCard') : l('newCard')}
      close={() => edit(null)}
      submit={async (f) => {
        const now = Date.now()
        const common = {
          id: item?.id ?? id(),
          createdAt: item?.createdAt ?? now,
          updatedAt: now,
          isDemo: item?.isDemo,
          subject: value(f, 'subject'),
          tags: tags(value(f, 'tags')),
          linkedNoteId: value(f, 'note') || undefined,
          easeFactor: item?.easeFactor ?? 2.5,
          repetitions: item?.repetitions ?? 0,
          intervalDays: item?.intervalDays ?? 0,
          nextReviewDate: item?.nextReviewDate ?? today,
        }
        const text = required(f, 'front', message)
        if (kind === 'cloze' && !parseCloze(text).some((p) => p.type === 'cloze'))
          throw new UserError(l('addAtLeastOneBlankSuchAs'))
        await db.flashcards.put(
          kind === 'basic'
            ? { ...common, type: kind, front: text, back: required(f, 'back', message) }
            : { ...common, type: kind, text, extra: value(f, 'back') },
        )
      }}
    >
      <Tabs items={{ basic: l('basic'), cloze: l('cloze') }} active={kind} select={(k) => setKind(k)} />
      <SubjectField initial={owner} onChange={setOwner} />
      <label>
        {kind === 'basic' ? l('front') : l('clozeText')}
        <textarea
          name="front"
          rows={3}
          required
          autoFocus
          defaultValue={item?.type === 'basic' ? item.front : item?.text}
          placeholder={kind === 'cloze' ? l('earthOrbitsTheC1Sun') : undefined}
        />
      </label>
      <label>
        {kind === 'basic' ? l('back') : l('extraOptional')}
        <textarea
          name="back"
          rows={3}
          required={kind === 'basic'}
          defaultValue={item?.type === 'basic' ? item.back : item?.extra}
        />
      </label>
      <label>
        {l('tagsCommaSeparated')}
        <input name="tags" defaultValue={item?.tags.join(', ')} />
      </label>
      <label>
        {l('linkedNote')}
        <select key={owner} name="note" defaultValue={item?.linkedNoteId ?? ''}>
          <option value="">{l('none')}</option>
          {notes
            .filter((n) => n.subject === owner)
            .map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
        </select>
      </label>
      {item && (
        <small>
          {t('cards')} · {l('nextReview')} {item.nextReviewDate}
        </small>
      )}
    </Modal>
  )
}

export function Activity() {
  const { logs, tasks, today, l } = useHub()
  const [period, setPeriod] = useState<'7' | '30'>('7')
  const { days, streak } = studyStats(logs, tasks, today)
  const series = days.slice(-Number(period))
  const max = Math.max(1, ...series.map((d) => d.count))
  const count = series.reduce((n, d) => n + d.count, 0)
  return (
    <section className="panel activity">
      <div className="row spread">
        <h2>{l('reviewHistory')}</h2>
        <Tabs items={{ '7': l('7d'), '30': l('30d') }} active={period} select={setPeriod} />
      </div>
      <div className="row spread">
        <span>
          {count} {l('reviews')}
        </span>
        <span className="row">
          <Flame className="orange" />
          {l('streak')} {streak} {l('days')}
        </span>
      </div>
      <div className="chart">
        {series.map((d, i) => (
          <div key={d.date} title={d.date + ' · ' + d.count} aria-label={d.date + ' · ' + d.count}>
            <div>
              <i style={{ height: (d.count / max) * 100 + '%' }} />
            </div>
            <small>{period === '7' || i % 7 === 0 ? d.date.slice(8) : ' '}</small>
          </div>
        ))}
      </div>
    </section>
  )
}
function face(card: Flashcard, show = false) {
  if (card.type === 'basic') return show ? card.back : card.front
  return show
    ? parseCloze(card.text).map((p, i) => (p.type === 'text' ? p.text : <mark key={i}>{p.answer}</mark>))
    : maskCloze(card.text)
}
function Links({ card }: { card: Flashcard }) {
  const { go, l, notes, edit, tasks } = useHub()
  const [showTasks, setShowTasks] = useState(false)
  const linked = tasks.filter(
    (task) => task.linkedCardSubject === card.subject && task.status !== 'archived',
  )
  const note = notes.find((n) => n.id === card.linkedNoteId)
  return (
    <>
      {note && (
        <Icon
          label={l('openNote') + ' · ' + note.title}
          onClick={() =>
            go('workspace', {
              note: note.id,
              subject: note.subject,
              folder: note.folderId ?? '',
              mode: 'note',
              query: '',
            })
          }
        >
          <FileText />
        </Icon>
      )}
      <Icon
        label={l('planAReview')}
        onClick={() => edit({ kind: 'task', cardSubject: card.subject, noteId: card.linkedNoteId })}
      >
        <CalendarPlus />
      </Icon>
      {!!linked.length && (
        <button className="link" onClick={() => setShowTasks(true)}>
          {l('tasks')} {linked.length}
        </button>
      )}
      {showTasks && (
        <Modal title={l('linkedReviewTasks')} close={() => setShowTasks(false)}>
          {linked.map((task) => (
            <button
              key={task.id}
              className="row spread"
              type="button"
              onClick={() => {
                setShowTasks(false)
                edit({ kind: 'task', item: task })
              }}
            >
              {task.title}
              <small>{task.targetDate}</small>
            </button>
          ))}
        </Modal>
      )}
    </>
  )
}

function Review({ card }: { card: Flashcard }) {
  const { today, t, l, run } = useHub()
  const [shown, show] = useState(false)
  const lock = useRef(false)
  function rate(rating: Rating) {
    if (!shown || lock.current) return
    lock.current = true
    run(async () => {
      try {
        await grade(card, rating, today)
      } finally {
        lock.current = false
      }
    })
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        document.querySelector('dialog[open]') ||
        (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]'))
      )
        return
      if (e.code === 'Space') {
        e.preventDefault()
        show((s) => !s)
      }
      if (shown && /^[1-4]$/.test(e.key)) {
        e.preventDefault()
        rate(Number(e.key) as Rating)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  const choices = [t('again'), t('hard'), t('good'), t('easy')]
  return (
    <section className="panel review">
      <div className="row spread">
        <SubjectLabel id={card.subject} />
        <div className="row">
          <Links card={card} />
        </div>
      </div>
      <button className="face" onClick={() => show(!shown)}>
        <strong>{face(card, shown && card.type === 'cloze')}</strong>
        {shown && <span>{card.type === 'basic' ? card.back : card.extra}</span>}
        <small>
          {shown ? l('hideAnswer') : l('showAnswer')}　<kbd>{l('spaceKey')}</kbd>
        </small>
      </button>
      {shown && (
        <div className="ratings">
          {choices.map((label, i) => {
            const rating = (i + 1) as Rating
            return (
              <button key={rating} onClick={() => rate(rating)}>
                <span>
                  <kbd>{rating}</kbd> {label}
                </span>
                <small>
                  {reviewCard(card, rating, today).intervalDays} {l('days2')}
                </small>
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default function Cards() {
  const { cards, today, l, subject, filter, go, edit, subjects } = useHub()
  const [query, setQuery] = useState('')
  const [remove, setRemove] = useState<Flashcard>()
  const [expanded, setExpanded] = useState('')
  const scoped = cards.filter((c) => !subject || c.subject === subject)
  const allTags = [...new Set(scoped.flatMap((c) => c.tags))]
  const tag = allTags.includes(filter.tag ?? '') ? filter.tag : ''
  const list = scoped.filter(
    (c) =>
      (!tag || c.tags.includes(tag)) &&
      (c.type === 'basic' ? c.front + ' ' + c.back : c.text + ' ' + (c.extra ?? ''))
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const due = list.filter((c) => c.nextReviewDate <= today)
  const mode = filter.mode === 'review' ? 'review' : 'list'
  return (
    <>
      <div className="toolbar">
        <SubjectFilter />
        <select
          aria-label={l('filterTag')}
          value={tag}
          onChange={(e) => go('cards', { tag: e.target.value })}
        >
          <option value="">{l('allTags')}</option>
          {allTags.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <div className="search">
          <Search />
          <input placeholder={l('searchCards')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button
          className="primary push"
          onClick={() => edit(subjects.length ? { kind: 'card' } : { kind: 'subject' })}
        >
          <Plus />
          {subjects.length ? l('newCard') : l('newSubject')}
        </button>
      </div>
      <div className="columns">
        <div className="stack">
          <Tabs
            active={mode}
            select={(mode) => go('cards', { mode })}
            items={{
              list: l('library') + ' · ' + list.length,
              review: l('dueToday') + ' · ' + due.length,
            }}
          />
          {mode === 'review' ? (
            due[0] ? (
              <Review key={due[0].id} card={due[0]} />
            ) : (
              <div className="panel empty">
                <CheckCircle2 />
                {l('noCardsDueForThisFilter')}
              </div>
            )
          ) : (
            <section className="panel">
              {!list.length && <Empty>{l('noMatchingCards')}</Empty>}
              {list.map((c) => (
                <article className="cardRow" key={c.id}>
                  <button
                    className="cardText"
                    aria-expanded={expanded === c.id}
                    onClick={() => setExpanded(expanded === c.id ? '' : c.id)}
                  >
                    <strong>{face(c)}</strong>
                    {expanded === c.id && (
                      <span>
                        {face(c, true)} {c.type === 'cloze' && c.extra}
                      </span>
                    )}
                    <small className="row wrap">
                      <SubjectLabel id={c.subject} />
                      {c.type === 'cloze' ? l('cloze') : l('basic2')} ·{' '}
                      {c.nextReviewDate <= today ? l('due') : c.nextReviewDate}{' '}
                      {c.tags.map((s) => ' #' + s)}
                    </small>
                  </button>
                  <div className="row tight">
                    <Links card={c} />
                    <Icon label={l('editCard')} onClick={() => edit({ kind: 'card', item: c })}>
                      <Pencil />
                    </Icon>
                    <Icon label={l('deleteCard')} onClick={() => setRemove(c)}>
                      <Trash2 />
                    </Icon>
                  </div>
                </article>
              ))}
            </section>
          )}
        </div>
        <aside className="stack">
          {mode === 'list' && (
            <section className="panel stack">
              <h2>
                {l('dueToday')} · {due.length}
              </h2>
              <button
                className="primary"
                disabled={!due.length}
                onClick={() => go('cards', { mode: 'review' })}
              >
                {l('startReview')}
                <ArrowRight />
              </button>
            </section>
          )}
          <Activity />
        </aside>
      </div>
      {remove && (
        <Modal
          title={l('deleteCard2')}
          danger
          action={l('delete')}
          close={() => setRemove(undefined)}
          submit={() => db.flashcards.delete(remove.id)}
        >
          <p>{face(remove)}</p>
        </Modal>
      )}
    </>
  )
}
