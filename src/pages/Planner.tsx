import { useState } from 'react'
import {
  ArrowRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  Clock3,
  FileText,
  Flag,
  Layers3,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Split,
  Trash2,
  Undo2,
  Boxes,
} from 'lucide-react'
import { db } from '../db/database'
import { id, postpone, splitTask, UserError } from '../db/actions'
import { useHub, type Editor } from '../hooks/useHub'
import type { StudyTask, RolloverEvent } from '../types'
import { addDays, parseLocalDate } from '../utils/date'
import { needsIntervention, undoRollover } from '../utils/rollover'
import { monthGrid, taskSummary } from '../utils/study'
import {
  Empty,
  Icon,
  Modal,
  SubjectField,
  SubjectFilter,
  SubjectLabel,
  required,
  Tabs,
  value,
} from '../components/UI'

export function TaskForm({ editor }: { editor: Extract<Editor, { kind: 'task' }> }) {
  const { today, tasks, notes, subjects, apps, l, t, edit, notify, undo } = useHub()
  const item = editor.item
  const [removing, setRemoving] = useState(false)
  const close = () => edit(null)
  const noteId = item?.linkedNoteId ?? editor.noteId
  const note = notes.find((n) => n.id === noteId)
  if (removing && item)
    return (
      <Modal
        title={l('deleteTask')}
        close={close}
        danger
        action={l('delete')}
        submit={() =>
          db.transaction('rw', db.tasks, async () => {
            await db.tasks.where('parentTaskId').equals(item.id).modify({ parentTaskId: undefined })
            await db.tasks.delete(item.id)
          })
        }
      >
        <p>{item.title}</p>
      </Modal>
    )
  return (
    <Modal
      wide
      title={item ? l('editTask') : l('newTask')}
      close={close}
      submit={async (f) => {
        const targetDate = value(f, 'date')
        parseLocalDate(targetDate)
        const row: StudyTask = {
          ...item,
          id: item?.id ?? id(),
          title: required(f, 'title', l('enterATitle')),
          subject: value(f, 'subject'),
          targetDate,
          originalDate: item?.originalDate ?? targetDate,
          status: item?.status ?? 'pending',
          priority: value(f, 'priority') as StudyTask['priority'],
          estimatedMinutes: Number(value(f, 'minutes')) || undefined,
          dueTime: value(f, 'time') || undefined,
          linkedNoteId: value(f, 'note') || undefined,
          linkedAppId: value(f, 'app') || undefined,
          linkedCardSubject: value(f, 'cards') || undefined,
          note: value(f, 'details'),
          createdAt: item?.createdAt ?? Date.now(),
          rolloverCount: item?.rolloverCount ?? 0,
        }
        const ids = await db.transaction('rw', db.tasks, db.rolloverEvents, async () => {
          if (item && item.status === 'pending' && targetDate > item.targetDate && targetDate > today) {
            const changes = await postpone([item], today, targetDate)
            if (!changes.length) throw new UserError(l('taskChangedReopenIt'))
            row.rolloverCount++
            await db.tasks.put(row)
            return changes
          }
          await db.tasks.put(row)
          return []
        })
        notify(
          ids.length ? l('movedTo') + targetDate : l('taskSaved'),
          ids.length ? () => undo(ids) : undefined,
        )
      }}
    >
      <label>
        {l('taskTitle')}
        <input autoFocus required name="title" defaultValue={item?.title ?? note?.title ?? ''} />
      </label>
      <div className="pair">
        <SubjectField initial={item?.subject ?? editor.cardSubject ?? note?.subject} />
        <label>
          {l('date')}
          <input
            name="date"
            type="date"
            min={item && item.targetDate < today ? item.targetDate : today}
            max="9999-12-31"
            defaultValue={item?.targetDate ?? editor.date ?? today}
            required
          />
        </label>
        <label>
          {l('dueTime')}
          <input name="time" type="time" defaultValue={item?.dueTime} />
        </label>
        <label>
          {l('estimateMinutes')}
          <input name="minutes" type="number" min="1" max="1440" defaultValue={item?.estimatedMinutes} />
        </label>
        <label>
          {l('priority')}
          <select name="priority" defaultValue={item?.priority ?? 'medium'}>
            <option value="high">{l('high')}</option>
            <option value="medium">{l('medium')}</option>
            <option value="low">{l('low')}</option>
          </select>
        </label>
        <label>
          {l('linkedNote')}
          <select name="note" defaultValue={noteId ?? ''}>
            <option value="">{l('none')}</option>
            {notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l('reviewSubject')}
          <select name="cards" defaultValue={item?.linkedCardSubject ?? editor.cardSubject ?? ''}>
            <option value="">{l('none')}</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {l('linkedApp')}
          <select name="app" defaultValue={item?.linkedAppId ?? editor.appId ?? ''}>
            <option value="">{l('none')}</option>
            {apps.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        {l('notes')}
        <textarea name="details" rows={2} defaultValue={item?.note} />
      </label>
      {item?.parentTaskId && (
        <small>
          {l('parent')} · {tasks.find((task) => task.id === item.parentTaskId)?.title}
        </small>
      )}
      {item && (
        <button type="button" className="red" onClick={() => setRemoving(true)}>
          <Trash2 />
          {l('deleteTask2')}
        </button>
      )}
      {item?.status === 'backlog' && <small>{t('backlog')}</small>}
    </Modal>
  )
}

function useDefer() {
  const { today, notify, undo, l } = useHub()
  return async (tasks: StudyTask[], date: string) => {
    const ids = await postpone(tasks, today, date)
    if (ids.length) notify(l('movedTo2', ids.length) + date, () => undo(ids))
  }
}

export function TaskRow({ task, compact = false }: { task: StudyTask; compact?: boolean }) {
  const { l, t, today, go, run, edit, notes, apps, openApp } = useHub()
  const [modal, setModal] = useState<'split' | 'date' | 'archive' | null>(null)
  const defer = useDefer()
  const done = task.status === 'completed'
  const backlog = task.status === 'backlog'
  const note = notes.find((n) => n.id === task.linkedNoteId)
  const app = apps.find((a) => a.id === task.linkedAppId)
  const tomorrow = addDays(today, 1)
  const next = task.targetDate > today ? addDays(task.targetDate, 1) : tomorrow
  const update = (patch: Partial<StudyTask>) => run(() => db.tasks.update(task.id, patch))
  const editTask = () => edit({ kind: 'task', item: task })
  const warning = needsIntervention(task)
  return (
    <article className={'task' + (warning ? ' atRisk' : '') + (done ? ' done' : '')}>
      <div className="row">
        {!backlog && (
          <input
            type="checkbox"
            aria-label={task.title}
            checked={done}
            onChange={() =>
              update({ status: done ? 'pending' : 'completed', completedAt: done ? undefined : Date.now() })
            }
          />
        )}
        <div className="grow">
          <div className="row tight wrap">
            <button className="plain taskName" onClick={editTask}>
              {task.title}
            </button>
            {task.priority === 'high' && (
              <Flag size={14} className="orange" fill="currentColor" aria-label={l('highPriority')} />
            )}
            {note && (
              <Icon
                label={l('openNote') + ' · ' + note.title}
                onClick={() =>
                  go('workspace', {
                    subject: note.subject,
                    folder: note.folderId ?? '',
                    note: note.id,
                    mode: 'note',
                    query: '',
                  })
                }
              >
                <FileText />
              </Icon>
            )}
            {task.linkedCardSubject && (
              <Icon
                label={l('reviewLinkedCards')}
                onClick={() => go('cards', { subject: task.linkedCardSubject!, mode: 'review', tag: '' })}
              >
                <Layers3 />
              </Icon>
            )}
            {app && (
              <Icon label={app.name} onClick={() => openApp(app.id, task.id)}>
                <Boxes />
              </Icon>
            )}
          </div>
          <small className="row wrap">
            <SubjectLabel id={task.subject} />
            {task.targetDate !== today && !backlog && <span>{task.targetDate}</span>}
            {task.dueTime && <span>{task.dueTime}</span>}
            {task.estimatedMinutes && (
              <span className="row tight">
                <Clock3 size={13} />
                {task.estimatedMinutes} {l('min')}
              </span>
            )}
            {task.rolloverCount > 0 && <span className="badge">{l('moved', task.rolloverCount)}</span>}
          </small>
        </div>
        <div className="row tight">
          {backlog ? (
            <button className="secondary" onClick={() => update({ status: 'pending', targetDate: today })}>
              <RotateCcw />
              {l('restore')}
            </button>
          ) : (
            !done && (
              <>
                {task.targetDate <= today && (
                  <button
                    className={compact ? 'icon' : 'tomorrow'}
                    aria-label={l('doTomorrow')}
                    title={l('doTomorrow')}
                    onClick={() => run(() => defer([task], tomorrow))}
                  >
                    <ChevronsRight />
                    {!compact && <span>{l('doTomorrow')}</span>}
                  </button>
                )}
                {!compact && (
                  <Icon label={l('chooseDate')} onClick={() => setModal('date')}>
                    <CalendarClock />
                  </Icon>
                )}
              </>
            )
          )}
          {!compact && (
            <Icon label={l('editTask')} onClick={editTask}>
              <Pencil />
            </Icon>
          )}
        </div>
      </div>
      {warning && (
        <div className="row wrap riskBar">
          <strong>{l('breakTheCycle')}</strong>
          <button onClick={() => setModal('split')}>
            <Split />
            {l('split')}
          </button>
          <button onClick={() => update({ status: 'backlog' })}>{l('moveToBacklog')}</button>
          <button onClick={() => setModal('archive')}>{l('archive')}</button>
        </div>
      )}
      {modal === 'date' && (
        <Modal
          title={l('chooseDate')}
          close={() => setModal(null)}
          submit={(f) => defer([task], value(f, 'date'))}
        >
          <label>
            {l('moveTo')}
            <input type="date" min={next} max="9999-12-31" defaultValue={next} required name="date" />
          </label>
        </Modal>
      )}
      {modal === 'split' && (
        <Modal
          title={l('splitIntoTasks')}
          close={() => setModal(null)}
          submit={async (f) => {
            const titles = value(f, 'titles')
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean)
            if (titles.length < 2) throw new UserError(l('enterAtLeastTwoLines'))
            await splitTask(task, titles)
          }}
        >
          <p>{task.title}</p>
          <label>
            {l('oneTaskPerLineTheParentWill')}
            <textarea name="titles" rows={5} required />
          </label>
        </Modal>
      )}
      {modal === 'archive' && (
        <Modal
          title={l('archiveTask')}
          danger
          action={t('archived')}
          close={() => setModal(null)}
          submit={() => db.tasks.update(task.id, { status: 'archived' })}
        >
          <p>{task.title}</p>
        </Modal>
      )}
    </article>
  )
}

function EventRow({ event, history = false }: { event: RolloverEvent; history?: boolean }) {
  const { today, tasks, l, t, undo } = useHub()
  const task = tasks.find((row) => row.id === event.taskId)
  const canUndo = task && undoRollover(task, event, Date.now())
  return (
    <article className="event row wrap">
      <CalendarClock />
      <div className="grow">
        {event.taskTitle}
        <small className="row wrap">
          {history ? (
            <>
              {event.fromDate} → {event.toDate} · {event.reason === 'auto' ? l('auto') : l('manual')}
            </>
          ) : (
            <>
              {event.toDate === addDays(today, 1)
                ? l('deferredToTomorrow')
                : l('deferredTo') + event.toDate}{' '}
              · {l('excludedFromTotal')}
            </>
          )}
        </small>
      </div>
      {event.undoneAt !== undefined ? (
        <small>{l('undone2')}</small>
      ) : (
        canUndo && (
          <button className="link" onClick={() => undo([event.id])}>
            <Undo2 />
            {t('undo')}
          </button>
        )
      )}
    </article>
  )
}

export function Summary({ tasks }: { tasks: StudyTask[] }) {
  const { today, l, goal } = useHub()
  const { done, list, minutes, percent } = taskSummary(tasks, today)
  return (
    <div className="summary">
      <div className="row spread wrap">
        <strong>
          {l('completed2')} {done}/{list.length}
        </strong>
        <span>
          {l('estimated2')} {minutes} / {goal} {l('min')}
        </span>
      </div>
      <progress max={100} value={percent} aria-label={l('progress2')} />
      {minutes > goal && (
        <div className="warning">{l('overGoalByMinConsiderRescheduling', minutes - goal)}</div>
      )}
    </div>
  )
}
function Calendar({ tasks }: { tasks: StudyTask[] }) {
  const { today, l, locale, edit, subjects } = useHub()
  const [date, setDate] = useState(today)
  const first = date.slice(0, 7) + '-01'
  const days = monthGrid(date)
  const { list } = taskSummary(tasks, date)
  return (
    <>
      <div className="row spread">
        <div className="row">
          <Icon label={l('previousMonth')} onClick={() => setDate(addDays(first, -1))}>
            <ChevronLeft />
          </Icon>
          <h2>{parseLocalDate(first).toLocaleDateString(locale, { year: 'numeric', month: 'long' })}</h2>
          <Icon label={l('nextMonth')} onClick={() => setDate(addDays(first, 32).slice(0, 7) + '-01')}>
            <ChevronRight />
          </Icon>
        </div>
        <button className="link" onClick={() => setDate(today)}>
          {l('today')}
        </button>
      </div>
      <div className="calendar">
        {l('moTuWeThFrSaSu')
          .split(' ')
          .map((d) => (
            <small key={d}>{d}</small>
          ))}
        {days.map((d) => {
          const stats = taskSummary(tasks, d)
          return (
            <button
              key={d}
              aria-label={d}
              aria-pressed={date === d}
              className={
                (d === today ? 'current ' : '') + (d.slice(0, 7) !== date.slice(0, 7) ? 'outside' : '')
              }
              onClick={() => setDate(d)}
            >
              {Number(d.slice(8))}
              <small>{stats.list.length ? stats.done + '/' + stats.list.length : ' '}</small>
            </button>
          )
        })}
      </div>
      <div className="row spread">
        <strong>{date}</strong>
        {date >= today && (
          <button
            className="link"
            onClick={() => edit(subjects.length ? { kind: 'task', date } : { kind: 'subject' })}
          >
            <Plus />
            {l('add')}
          </button>
        )}
      </div>
      {list.map((task) => (
        <TaskRow task={task} key={task.id} />
      ))}
      {!list.length && <Empty>{l('noTasksOnThisDay')}</Empty>}
    </>
  )
}
export default function Planner() {
  const { l, t, today, tasks, events, filter, go, subject, subjects, edit, run } = useHub()
  const defer = useDefer()
  const views = {
    today: l('today2'),
    future: l('upcoming'),
    calendar: l('calendar'),
    history: l('history'),
    backlog: l('backlog'),
  }
  const view = Object.hasOwn(views, filter.view ?? '') ? (filter.view as keyof typeof views) : 'today'
  const scoped = tasks.filter((task) => !subject || task.subject === subject)
  const { list } = taskSummary(scoped, today)
  const pending = list.filter((task) => task.status === 'pending')
  const overdue = scoped.filter((task) => task.targetDate < today && task.status === 'pending')
  const rows =
    view === 'today'
      ? list
      : view === 'backlog'
        ? scoped.filter((task) => task.status === 'backlog')
        : scoped
            .filter((task) => task.targetDate > today && ['pending', 'completed'].includes(task.status))
            .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
  const history = events.filter((e) => !subject || scoped.some((row) => row.id === e.taskId))
  const moved = history.filter(
    (e) =>
      e.fromDate === today &&
      e.undoneAt === undefined &&
      scoped.some((task) => task.id === e.taskId && task.targetDate > today),
  )
  return (
    <>
      <div className="toolbar">
        <SubjectFilter />
        <div className="push row">
          <Icon label={l('planPreferences')} onClick={() => edit({ kind: 'options' })}>
            <SlidersHorizontal />
          </Icon>
          <button
            className="primary"
            onClick={() =>
              edit(
                subjects.length
                  ? { kind: 'task', date: view === 'future' ? addDays(today, 1) : today }
                  : { kind: 'subject' },
              )
            }
          >
            <Plus />
            {subjects.length ? l('newTask') : l('newSubject')}
          </button>
        </div>
      </div>
      <Tabs active={view} items={views} select={(view) => go('planner', { view })} />
      <section className="panel">
        {view === 'today' && <Summary tasks={scoped} />}
        {view === 'calendar' ? (
          <Calendar tasks={scoped} />
        ) : view === 'history' ? (
          <>
            {!history.length && <Empty>{l('noRolloverHistory')}</Empty>}
            {history.map((e) => (
              <EventRow event={e} key={e.id} history />
            ))}
          </>
        ) : (
          <>
            {!rows.length && <Empty>{l('noTasksHere')}</Empty>}
            {rows.map((task) => (
              <TaskRow key={task.id} task={task} />
            ))}
            {view === 'today' && (
              <>
                {moved.map((e) => (
                  <EventRow key={e.id} event={e} />
                ))}
                {!!pending.length && (
                  <button
                    className="link batch"
                    onClick={() => run(() => defer(pending, addDays(today, 1)))}
                  >
                    {l('moveRemainingTasksToTomorrow')} ({pending.length})
                    <ArrowRight />
                  </button>
                )}
              </>
            )}
          </>
        )}
      </section>
      {view === 'today' && !!overdue.length && (
        <section className="panel">
          <h2>
            {l('overdue')} · {overdue.length}
          </h2>
          {overdue.map((task) => (
            <TaskRow task={task} key={task.id} />
          ))}
        </section>
      )}
      {view === 'today' && (
        <small>
          {t('today')} · {today}
        </small>
      )}
    </>
  )
}
