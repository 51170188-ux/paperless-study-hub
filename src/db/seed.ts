import type { Flashcard, Note, StudyApp, StudyTask } from '../types'
import { addDays, getTodayLocal, parseLocalDate } from '../utils/date'
import { db, type StudyDatabase } from './database'

export function seedDatabase(database: StudyDatabase = db, now = new Date()) {
  return database.transaction('rw', database.tables, async () => {
    // Check every store under the write lock. A database containing only a PDF is not empty.
    const counts = await Promise.all(database.tables.map(table => table.count()))
    if (counts.some(Boolean)) return false

    const today = getTodayLocal(now)
    const yesterday = addDays(today, -1)
    const original = addDays(today, -2)
    const demo = { isDemo: true, createdAt: parseLocalDate(original).getTime() }
    const updatedAt = now.getTime()
    const math = 'demo-math'
    const english = 'demo-english'
    await database.subjects.bulkAdd([
      { ...demo, id: math, name: '数学', color: '#29705d' },
      { ...demo, id: english, name: '英语', color: '#ad612d' },
    ])
    await database.folders.bulkAdd([
      { ...demo, id: 'demo-analysis', name: '微积分', subject: math },
      { ...demo, id: 'demo-writing', name: '学术写作', subject: english },
    ])
    const notes: Note[] = [
      {
        ...demo, updatedAt, id: 'demo-derivative', subject: math, folderId: 'demo-analysis',
        title: '用割线理解导数', tags: ['极限', '导数'],
        content: [
          '# 用割线理解导数', '取 f(x) = x²，在 x = 3 处考察一条割线。',
          '两点的平均变化率为 `((3+h)² − 9) / h = 6 + h`，其中 h ≠ 0。',
          '| h | 割线斜率 |\n| ---: | ---: |\n| 0.1 | 6.1 |\n| −0.01 | 5.99 |',
          '当 h 从两侧趋于 0，斜率都趋于 **6**。这就是该点的切线斜率。',
          '- [ ] 仿照上面的步骤，求 x = 5 时的导数。',
        ].join('\n\n'),
      },
      {
        ...demo, updatedAt, id: 'demo-evidence', subject: english, folderId: 'demo-writing',
        title: '英文写作中的证据与推断', tags: ['论证', '例句'],
        content: [
          '# 从观察写到推断', '**观察**　The second group recalled more words after a week.',
          '**推断**　The results suggest that spacing may improve recall.',
          '用 *suggest* 或 *may* 表达证据尚不充分的推断。注意主语 results 为复数。',
          '- [ ] 用自己的话改写第二句，并指出哪部分是推断。',
        ].join('\n\n'),
      },
    ]
    await database.notes.bulkAdd(notes)
    const schedule = { ...demo, updatedAt, easeFactor: 2.5, intervalDays: 0, repetitions: 0, nextReviewDate: today }
    const calculus = { ...schedule, subject: math, linkedNoteId: 'demo-derivative', tags: ['导数'] }
    const writing = { ...schedule, subject: english, linkedNoteId: 'demo-evidence', tags: ['论证'] }
    const cards: Flashcard[] = [
      { ...calculus, id: 'demo-c1', type: 'basic', front: '导数的几何含义是什么？', back: '函数图像在该点的切线斜率。' },
      { ...calculus, id: 'demo-c2', type: 'basic', front: 'f(x) = x²，在 x = 5 处的导数是多少？', back: '10。差商 10 + h 在 h 趋于 0 时趋于 10。' },
      { ...writing, id: 'demo-c3', type: 'cloze', text: 'The results {{c1::suggest}} that spacing may improve recall.', extra: '提示推断，主语为复数。' },
      { ...writing, id: 'demo-c4', type: 'basic', front: '如何把 “X improves recall” 改为更谨慎的表述？', back: 'X may improve recall.' },
    ]
    await database.flashcards.bulkAdd(cards)
    const appDefaults = { ...demo, openMode: 'new-tab', checkIn: true } as const
    const apps: StudyApp[] = [
      { ...appDefaults, id: 'demo-dictionary', name: '剑桥词典', category: 'reading', emoji: '📖',
        url: 'https://dictionary.cambridge.org/', dailyMinutes: 10, sortOrder: 0 },
      { ...appDefaults, id: 'demo-timer', name: 'Pomofocus', category: 'tools', emoji: '🍅',
        url: 'https://pomofocus.io/', dailyMinutes: 25, sortOrder: 1 },
      { ...appDefaults, id: 'demo-course', name: '可汗学院', category: 'video', emoji: '🎓',
        url: 'https://www.khanacademy.org/', dailyMinutes: 20, sortOrder: 2 },
    ]
    await database.studyApps.bulkAdd(apps)
    const defaults = {
      ...demo, status: 'pending', targetDate: today, originalDate: today, priority: 'medium', rolloverCount: 0,
    } as const
    const tasks: StudyTask[] = [
      { ...defaults, id: 'demo-t1', subject: math, title: '整理割线斜率表', status: 'completed',
        completedAt: parseLocalDate(yesterday).getTime() + 10 * 3600_000, targetDate: yesterday,
        originalDate: yesterday, linkedNoteId: 'demo-derivative', estimatedMinutes: 15 },
      { ...defaults, id: 'demo-t2', subject: english, title: '改写两句英文推断', originalDate: original,
        rolloverCount: 2, priority: 'high', estimatedMinutes: 10, linkedNoteId: 'demo-evidence' },
      { ...defaults, id: 'demo-t3', subject: math, title: '复习导数卡片', linkedCardSubject: math, estimatedMinutes: 5 },
      { ...defaults, id: 'demo-t4', subject: english, title: '查阅 suggest 的搭配', linkedAppId: 'demo-dictionary',
        dueTime: '19:00', estimatedMinutes: 10 },
      { ...defaults, id: 'demo-t5', subject: math, title: '完成导数定义练习', linkedAppId: 'demo-timer',
        linkedNoteId: 'demo-derivative', estimatedMinutes: 25, priority: 'low' },
    ]
    await database.tasks.bulkAdd(tasks)
    await database.rolloverEvents.add({
      ...demo, id: 'demo-r1', taskId: 'demo-t2', taskTitle: tasks[1]!.title,
      fromDate: yesterday, toDate: today, checkedOn: today, reason: 'auto', createdAt: updatedAt,
    })
    return true
  })
}
