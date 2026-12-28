import { describe, expect, it } from 'vitest'
import { reviewCard } from '../src/utils/sm2'

const today = '2024-02-28'
const card = { easeFactor: 2.5, repetitions: 3, intervalDays: 10, nextReviewDate: today }

describe('simplified SM-2', () => {
  it.each([
    [1, 1.96, 1, 0, '2024-02-29'],
    [2, 2.36, 12, 4, '2024-03-11'],
    [3, 2.5, 25, 4, '2024-03-24'],
    [4, 2.6, 34, 4, '2024-04-02'],
  ] as const)('computes the full schedule for rating %i', (rating, easeFactor, intervalDays, repetitions, nextReviewDate) => {
    expect(reviewCard(card, rating, today)).toEqual({ easeFactor, intervalDays, repetitions, nextReviewDate })
  })
  it('starts at 1 then 6 days for Good, resets on Again and floors ease at 1.3', () => {
    const first = reviewCard({ ...card, repetitions: 0, intervalDays: 0 }, 3, today)
    const second = reviewCard(first, 3, first.nextReviewDate)
    expect([first.intervalDays, second.intervalDays]).toEqual([1, 6])
    const failed = reviewCard({ ...second, easeFactor: 1.31 }, 1, second.nextReviewDate)
    expect(failed).toMatchObject({ repetitions: 0, intervalDays: 1, easeFactor: 1.3 })
  })
})
