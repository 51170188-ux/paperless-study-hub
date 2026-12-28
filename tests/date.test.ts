import { describe, expect, it } from 'vitest'
import { addDays, diffDays, formatLocalDate, getTodayLocal, parseLocalDate } from '../src/utils/date'

describe('local calendar', () => {
  it('uses the local day on both sides of midnight', () => {
    expect(getTodayLocal(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01')
    expect(formatLocalDate(new Date(2025, 11, 31, 23, 59))).toBe('2025-12-31')
  })
  it('round trips local components, including years below 100', () => {
    expect(formatLocalDate(parseLocalDate('0099-01-07'))).toBe('0099-01-07')
    expect(parseLocalDate('2024-02-29').getMonth()).toBe(1)
  })
  it.each([
    ['2024-02-28', 1, '2024-02-29'],
    ['2024-03-01', -1, '2024-02-29'],
    ['2100-02-28', 1, '2100-03-01'],
    ['2026-01-31', 1, '2026-02-01'],
    ['2026-12-31', 1, '2027-01-01'],
    ['2026-03-07', 2, '2026-03-09'],
    ['2026-11-02', -2, '2026-10-31'],
  ] as const)('adds calendar days to %s', (start, offset, end) => {
    expect(addDays(start, offset)).toBe(end)
    expect(diffDays(start, end)).toBe(offset)
  })
  it.each(['2023-02-29', '2024-13-01', '2024-1-01', '2024-04-31', 'not-a-date'])('rejects %s', value => {
    expect(() => parseLocalDate(value)).toThrow(RangeError)
  })
  it('rejects a fractional day', () => {
    expect(() => addDays('2024-02-28', 1.5)).toThrow(RangeError)
  })
})
