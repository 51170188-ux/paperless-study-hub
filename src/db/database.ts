import Dexie, { type Table } from 'dexie'
import type {
  Attachment, Flashcard, Folder, Note, ReviewLog, RolloverEvent, StudyApp, StudyTask, Subject,
} from '../types'

export class StudyDatabase extends Dexie {
  subjects!: Table<Subject, string>
  folders!: Table<Folder, string>
  notes!: Table<Note, string>
  attachments!: Table<Attachment, string>
  flashcards!: Table<Flashcard, string>
  reviewLogs!: Table<ReviewLog, string>
  tasks!: Table<StudyTask, string>
  rolloverEvents!: Table<RolloverEvent, string>
  studyApps!: Table<StudyApp, string>

  constructor(name = 'paperless-study-hub') {
    super(name)
    this.version(1).stores({
      subjects: 'id, name, createdAt',
      folders: 'id, subject, parentId, [subject+parentId], name',
      notes: 'id, subject, folderId, [subject+folderId], title, *tags, updatedAt',
      attachments: 'id, subject, folderId, noteId, name, *tags, mimeType, createdAt',
      flashcards: 'id, subject, type, linkedNoteId, *tags, nextReviewDate, [subject+nextReviewDate]',
      reviewLogs: 'id, cardId, subject, reviewDate, [cardId+reviewDate], [subject+reviewDate], createdAt',
      tasks: 'id, subject, targetDate, originalDate, status, [status+targetDate], priority, dueTime, ' +
        'linkedNoteId, linkedAppId, linkedCardSubject, parentTaskId, rolloverCount, completedAt, createdAt',
      rolloverEvents: 'id, taskId, fromDate, toDate, checkedOn, [taskId+checkedOn], reason, createdAt, undoneAt',
      studyApps: 'id, category, sortOrder, [category+sortOrder], name',
    })
  }
}

export const db = new StudyDatabase()
