import { useEffect, useRef, useState, type ReactNode } from 'react'
import { X, Plus, Inbox } from 'lucide-react'
import { useHub } from '../hooks/useHub'
import { UserError } from '../db/actions'

export function Icon({
  label,
  onClick,
  children,
  disabled = false,
}: {
  label: string
  onClick: () => void
  children: ReactNode
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      className="icon"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
  submit,
  action,
  danger = false,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  submit?: (fields: FormData) => Promise<unknown> | void
  action?: string
  danger?: boolean
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { l, t } = useHub()
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      className={wide ? 'wide' : ''}
      aria-label={title}
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (busy || !submit) return
          setBusy(true)
          try {
            await submit(new FormData(e.currentTarget))
            close()
          } catch (err) {
            setError(err instanceof UserError ? err.message : t('storageError'))
            setBusy(false)
          }
        }}
      >
        <div className="row spread">
          <h2>{title}</h2>
          <Icon label={l('close')} disabled={busy} onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
        {error && (
          <div role="alert" className="warning">
            {error}
          </div>
        )}
        {submit && (
          <footer className="row end">
            <button type="button" className="secondary" disabled={busy} onClick={close}>
              {l('cancel')}
            </button>
            <button disabled={busy} className={danger ? 'danger' : 'primary'}>
              {action ?? l('save')}
            </button>
          </footer>
        )}
      </form>
    </dialog>
  )
}
export const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim()
export function required(data: FormData, key: string, message: string) {
  const text = value(data, key)
  if (!text) throw new UserError(message)
  return text
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <Inbox />
      {children}
    </div>
  )
}
export function SubjectLabel({ id }: { id: string }) {
  const { subjects } = useHub()
  const item = subjects.find((s) => s.id === id)
  return item ? (
    <span className="subject">
      <i style={{ background: item.color }} />
      {item.name}
    </span>
  ) : null
}
export function SubjectField({
  initial,
  onChange,
}: {
  initial?: string
  onChange?: (key: string) => void
}) {
  const { subjects, subject, l } = useHub()
  return (
    <label>
      {l('subject')}
      <select
        name="subject"
        required
        defaultValue={initial || subject || subjects[0]?.id}
        onChange={(e) => onChange?.(e.target.value)}
      >
        {subjects.map((s) => (
          <option value={s.id} key={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  )
}
export function SubjectFilter() {
  const { page, go, subject, subjects, l, edit } = useHub()
  return (
    <div className="row">
      <select
        aria-label={l('filterSubject')}
        value={subject}
        onChange={(e) => go(page, { subject: e.target.value, folder: '', note: '', tag: '', file: '' })}
      >
        <option value="">{l('allSubjects')}</option>
        {subjects.map((s) => (
          <option value={s.id} key={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      <Icon label={l('newSubject')} onClick={() => edit({ kind: 'subject' })}>
        <Plus />
      </Icon>
    </div>
  )
}
export function Tabs<T extends string>({
  items,
  active,
  select,
}: {
  items: Partial<Record<T, string>>
  active: T
  select: (key: T) => void
}) {
  return (
    <div className="tabs">
      {(Object.keys(items) as T[]).map((key) => (
        <button type="button" aria-pressed={active === key} key={key} onClick={() => select(key)}>
          {items[key]}
        </button>
      ))}
    </div>
  )
}
