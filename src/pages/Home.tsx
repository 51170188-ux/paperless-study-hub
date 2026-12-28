import { useState } from 'react'
import { readSettings, saveSettings } from '../db/settings'
import { addDays, diffDays, parseLocalDate } from '../utils/date'
import {
  ShieldAlert,
  X,
  Check,
  ArrowRight,
  BookOpen,
  CalendarCheck2,
  ChevronRight,
  Clock3,
  FileText,
  Flame,
  Layers3,
  Plus,
} from 'lucide-react'
import { useHub } from '../hooks/useHub'
import { taskSummary, studyStats } from '../utils/study'
import { formatLocalDate } from '../utils/date'
import { needsIntervention } from '../utils/rollover'
import { Empty, Icon, SubjectLabel } from '../components/UI'
import { TaskRow } from './Planner'
import { Activity } from './Cards'

export default function Home() {
  const { l, edit, today, tasks, logs, cards, notes, go, subjects, goal, locale } = useHub()
  const { list, done, minutes, percent } = taskSummary(tasks, today)
  const due = cards.filter((card) => card.nextReviewDate <= today).length
  const risk = list.filter(needsIntervention)
  const { streak, active } = studyStats(logs, tasks, today)
  const start = addDays(today, -((parseLocalDate(today).getDay() + 6) % 7))
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i))
  const settings = readSettings()
  const [dismissed, setDismissed] = useState(settings.backupDismissedOn)
  const last = settings.lastBackupAt ?? settings.initializedAt ?? Date.now()
  const needsBackup = diffDays(formatLocalDate(new Date(last)), today) >= 7 && dismissed !== today
  const otherRisks = tasks.filter((task) => task.targetDate !== today && needsIntervention(task))
  const hour = new Date().getHours()
  const greeting = hour < 12 ? l('goodMorning') : hour < 18 ? l('goodAfternoon') : l('goodEvening')
  const review = () => go('cards', { mode: 'review', subject: '', tag: '' })
  const planner = () => go('planner', { subject: '', view: 'today' })
  return (
    <>
      {needsBackup && (
        <div className="row wrap banner">
          <ShieldAlert />
          <span className="grow">{l('noBackupInSevenDaysSaveA')}</span>
          <button className="link" onClick={() => go('settings', { section: 'backup' })}>
            {l('backUp')}
          </button>
          <Icon
            label={l('dismissForToday')}
            onClick={() => {
              setDismissed(today)
              saveSettings({ backupDismissedOn: today })
            }}
          >
            <X />
          </Icon>
        </div>
      )}
      <section className="hero">
        <h2>
          {greeting}
          {l('languageAbbr')}
        </h2>
        <p>{l('tasksLeftAndCardsDueToday', list.length - done, due)}</p>
        <button className="primary" onClick={due ? review : planner}>
          {due ? (
            <>
              <Layers3 />
              {l('startReview')}
            </>
          ) : (
            l('viewPlan')
          )}
          <ArrowRight />
        </button>
      </section>
      <section className="metrics panel">
        <button onClick={planner}>
          <span className="tile">
            <CalendarCheck2 />
          </span>
          <span>
            {l('completed')}
            <b>
              {done}
              <em> / {list.length}</em>
            </b>
          </span>
        </button>
        <button onClick={() => edit({ kind: 'options' })}>
          <span className="tile gold">
            <Clock3 />
          </span>
          <span>
            {l('estimated')}
            <b>
              {minutes}
              <em> {l('min')}</em>
            </b>
          </span>
        </button>
        <button onClick={review}>
          <span className="tile blue">
            <Layers3 />
          </span>
          <span>
            {l('dueToday2')}
            <b>
              {due}
              <em> {l('cards')}</em>
            </b>
          </span>
        </button>
        <div>
          <span className="tile coral">
            <Flame />
          </span>
          <span>
            {l('streak')}
            <b>
              {streak}
              <em> {l('days')}</em>
            </b>
          </span>
        </div>
      </section>
      <div className="columns">
        <section className="panel">
          <div className="row spread">
            <h2>{l('todaySTasks')}</h2>
            <div className="row">
              <button className="link" onClick={planner}>
                {l('viewAll')}
                <ChevronRight />
              </button>
              <Icon
                label={l('newTask')}
                onClick={() => edit(subjects.length ? { kind: 'task' } : { kind: 'subject' })}
              >
                <Plus />
              </Icon>
            </div>
          </div>
          <div className="row progress">
            <progress max="100" value={percent} aria-label={l('progress')} />
            <small>{percent}%</small>
          </div>
          {minutes > goal && <div className="warning">{l('overDailyGoalByMin', minutes - goal)}</div>}
          {[
            ...risk,
            ...list.filter((task) => !needsIntervention(task)).slice(0, Math.max(0, 6 - risk.length)),
          ].map((task) => (
            <TaskRow key={task.id} task={task} compact />
          ))}
          {!list.length && <Empty>{l('noTasksToday')}</Empty>}
          {!!otherRisks.length && (
            <>
              <h3 className="warning">
                {l('repeatedDeferralsOnOtherDates')} · {otherRisks.length}
              </h3>
              {otherRisks.map((task) => (
                <TaskRow task={task} key={task.id} compact />
              ))}
            </>
          )}
        </section>
        <div className="stack">
          <section className="panel">
            <div className="row spread">
              <h2>{l('thisWeek')}</h2>
              <small>{days.filter((d) => active.has(d)).length} / 7</small>
            </div>
            <div className="week">
              {days.map((day) => (
                <div key={day} className={day === today ? 'current' : ''}>
                  <small>{parseLocalDate(day).toLocaleDateString(locale, { weekday: 'narrow' })}</small>
                  <span className={active.has(day) ? 'checked' : ''} title={day}>
                    {active.has(day) ? <Check /> : Number(day.slice(-2))}
                  </span>
                </div>
              ))}
            </div>
          </section>
          <section className="panel recent">
            <div className="row spread">
              <h2>{l('recentNotes')}</h2>
              <Icon label={l('openWorkspace')} onClick={() => go('workspace')}>
                <BookOpen />
              </Icon>
            </div>
            {notes.slice(0, 3).map((n) => (
              <button
                className="row"
                key={n.id}
                onClick={() =>
                  go('workspace', {
                    subject: n.subject,
                    folder: n.folderId ?? '',
                    note: n.id,
                    mode: 'note',
                    query: '',
                  })
                }
              >
                <FileText />
                <span className="grow truncate">
                  {n.title}
                  <small className="row">
                    <SubjectLabel id={n.subject} /> · {formatLocalDate(new Date(n.updatedAt)).slice(5)}
                  </small>
                </span>
                <ChevronRight />
              </button>
            ))}
            {!notes.length && <Empty>{l('noNotesYet')}</Empty>}
          </section>
          <Activity />
        </div>
      </div>
    </>
  )
}
