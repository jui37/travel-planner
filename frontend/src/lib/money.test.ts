import { describe, expect, it } from 'vitest'
import { formatCents, toCents } from './money'

describe('formatCents', () => {
  it('把分換算成元並加上分位符號', () => {
    expect(formatCents(1_240_000)).toBe('12,400')
  })

  it('有小數就顯示小數', () => {
    expect(formatCents(1250)).toBe('12.5')
  })

  it('零就是零', () => {
    expect(formatCents(0)).toBe('0')
  })
})

describe('toCents', () => {
  it('把元換算成分', () => {
    expect(toCents('12.34')).toBe(1234)
  })

  it('四捨五入到分，不留浮點數殘渣', () => {
    // 19.99 * 100 在 IEEE 754 下是 1998.9999999999998，不四捨五入就會變成 1998
    expect(toCents('19.99')).toBe(1999)
  })
})

describe('往返', () => {
  it('元 → 分 → 元 回到原值', () => {
    expect(formatCents(toCents('19.99'))).toBe('19.99')
    expect(formatCents(toCents('12400'))).toBe('12,400')
  })
})
