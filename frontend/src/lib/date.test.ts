import { describe, expect, it } from 'vitest'
import { addDays, dayLabel } from './date'

describe('addDays', () => {
  it('在負時區也不會倒退一天', () => {
    // 這支測試跑在 TZ=America/Los_Angeles（見 package.json 的 test script）。
    // new Date("2026-11-03") 會被解析成 UTC 午夜，用本地時區印出來就變成 11/02。
    expect(addDays('2026-11-03', 0)).toBe('2026-11-03')
  })

  it('跨月', () => {
    expect(addDays('2026-11-28', 5)).toBe('2026-12-03')
  })

  it('跨年', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })
})

describe('dayLabel', () => {
  it('沒有起始日就只有天數', () => {
    expect(dayLabel(null, 3)).toBe('Day 3')
  })

  it('第一天就是起始日當天', () => {
    expect(dayLabel('2026-11-03', 1)).toBe('Day 1 · 11/03（二）')
  })

  it('第二天往後推一天', () => {
    expect(dayLabel('2026-11-03', 2)).toBe('Day 2 · 11/04（三）')
  })

  it('跨年也算得對', () => {
    expect(dayLabel('2026-12-30', 3)).toBe('Day 3 · 01/01（五）')
  })
})
