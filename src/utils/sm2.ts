import type { LocalDate, Rating, ReviewSchedule } from '../types'
import { addDays } from './date'

/** Four-button SM-2 variant. Again, Hard, Good, Easy map to quality 1, 3, 4, 5. */
export function reviewCard(card: ReviewSchedule, rating: Rating, today: LocalDate): ReviewSchedule {
  const quality = { 1: 1, 2: 3, 3: 4, 4: 5 }[rating]
  const miss = 5 - quality
  const adjustment = 0.1 - miss * (0.08 + miss * 0.02)
  const easeFactor = Math.max(1.3, Math.round((card.easeFactor + adjustment) * 100) / 100)
  const repetitions = rating === 1 ? 0 : card.repetitions + 1
  let intervalDays = 1
  if (repetitions === 1) {
    intervalDays = rating === 4 ? 4 : 1
  } else if (repetitions === 2) {
    intervalDays = rating === 2 ? 3 : rating === 3 ? 6 : 8
  } else if (repetitions > 2) {
    const factor = rating === 2 ? 1.2 : rating === 4 ? easeFactor * 1.3 : easeFactor
    intervalDays = Math.max(card.intervalDays + 1, Math.round(card.intervalDays * factor))
  }
  return { easeFactor, intervalDays, repetitions, nextReviewDate: addDays(today, intervalDays) }
}
