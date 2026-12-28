/** Calendar dates are local YYYY-MM-DD. Timestamps are Unix milliseconds. */
export type LocalDate = string
export type Timestamp = number
export type Id = string
export type Locale = 'zh-CN' | 'en-US'
export type Theme = 'paper' | 'dark'
export type Page = 'home' | 'workspace' | 'cards' | 'planner' | 'apps' | 'settings'

interface Entity {
  id: Id
  createdAt: Timestamp
  isDemo?: boolean
}

export interface Subject extends Entity {
  name: string
  color: string
}

export interface Folder extends Entity {
  name: string
  subject: Id
  parentId?: Id
}

export interface Note extends Entity {
  title: string
  subject: Id
  folderId?: Id
  content: string
  tags: string[]
  updatedAt: Timestamp
}

export interface Attachment extends Entity {
  name: string
  subject: Id
  folderId?: Id
  noteId?: Id
  tags: string[]
  mimeType: 'application/pdf' | `image/${string}`
  size: number
  blob: Blob
}

export interface ReviewSchedule {
  easeFactor: number
  intervalDays: number
  repetitions: number
  nextReviewDate: LocalDate
}

interface CardBase extends Entity, ReviewSchedule {
  subject: Id
  linkedNoteId?: Id
  tags: string[]
  updatedAt: Timestamp
}

export type Flashcard = CardBase & (
  | { type: 'basic'; front: string; back: string }
  | { type: 'cloze'; text: string; extra?: string }
)

export type Rating = 1 | 2 | 3 | 4
export interface ReviewLog extends Entity {
  cardId: Id
  subject: Id
  reviewDate: LocalDate
  rating: Rating
  before: ReviewSchedule
  after: ReviewSchedule
}

export interface StudyTask extends Entity {
  title: string
  subject: Id
  targetDate: LocalDate
  originalDate: LocalDate
  dueTime?: string
  estimatedMinutes?: number
  status: 'pending' | 'completed' | 'backlog' | 'archived'
  rolloverCount: number
  priority: 'low' | 'medium' | 'high'
  linkedAppId?: Id
  linkedNoteId?: Id
  linkedCardSubject?: Id
  parentTaskId?: Id
  note?: string
  completedAt?: Timestamp
}

export interface RolloverEvent extends Entity {
  taskId: Id
  taskTitle: string
  fromDate: LocalDate
  toDate: LocalDate
  reason: 'manual' | 'auto'
  checkedOn: LocalDate
  undoneAt?: Timestamp
}

export interface StudyApp extends Entity {
  name: string
  url: string
  category: 'reading' | 'video' | 'practice' | 'memory' | 'tools'
  emoji?: string
  color?: string
  openMode: 'new-tab' | 'split'
  dailyMinutes: number
  checkIn: boolean
  sortOrder: number
}

export interface AppSettings {
  theme: Theme
  language: Locale
  dailyGoalMinutes: number
  reminders: {
    notificationsEnabled?: boolean
    dailyTime: string | null
    dueTimeEnabled: boolean
    eveningTime: string | null
    focusIntervalMinutes: number | null
    soundEnabled: boolean
  }
  rolloverMode: RolloverEvent['reason']
  lastRolloverCheckDate?: LocalDate
  lastBackupAt?: Timestamp
  initializedAt?: Timestamp
  backupDismissedOn?: LocalDate
  lastPage: Page
  lastFolderId?: Id
  filters: Partial<Record<Page, Record<string, string>>>
}

export interface BackupPayload {
  version: 1
  exportedAt: Timestamp
  settings: AppSettings
  subjects: Subject[]
  folders: Folder[]
  notes: Note[]
  flashcards: Flashcard[]
  reviewLogs: ReviewLog[]
  tasks: StudyTask[]
  rolloverEvents: RolloverEvent[]
  studyApps: StudyApp[]
  /** ZIP stores binaries separately. Lightweight JSON omits attachments. */
  attachments?: Array<Omit<Attachment, 'blob'> & { path: string }>
}
