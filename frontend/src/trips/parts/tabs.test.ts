import { describe, expect, it } from 'vitest'
import { resolveTab, withTab } from './tabs'

const all = { unassigned: true, split: true }
const p = (s: string) => new URLSearchParams(s)

describe('resolveTab', () => {
  it('沒有參數就是第 1 天', () => {
    expect(resolveTab(p(''), 3, all)).toEqual({ kind: 'day', index: 0 })
  })

  it('day=2 是第 2 天（網址從 1 起算，index 從 0 起算）', () => {
    expect(resolveTab(p('day=2'), 3, all)).toEqual({ kind: 'day', index: 1 })
  })

  it('最後一天', () => {
    expect(resolveTab(p('day=3'), 3, all)).toEqual({ kind: 'day', index: 2 })
  })

  // 壞掉的網址一律回第 1 天：這些是別人貼錯、手動改壞、或那一天已經被刪掉的連結，
  // 顯示錯誤畫面對使用者沒有幫助
  it.each(['day=0', 'day=-1', 'day=1.5', 'day=abc', 'day=99', 'day=', 'day=2x', 'tab=nope', 'tab='])(
    '%s → 第 1 天',
    (query) => {
      expect(resolveTab(p(query), 3, all)).toEqual({ kind: 'day', index: 0 })
    },
  )

  it('tab=unassigned 與 tab=split', () => {
    expect(resolveTab(p('tab=unassigned'), 3, all)).toEqual({ kind: 'unassigned' })
    expect(resolveTab(p('tab=split'), 3, all)).toEqual({ kind: 'split' })
  })

  it('tab 與 day 同時出現時 tab 優先', () => {
    expect(resolveTab(p('day=2&tab=split'), 3, all)).toEqual({ kind: 'split' })
  })

  it('指定的 tab 不存在時退回第 1 天', () => {
    const available = { unassigned: false, split: true }
    expect(resolveTab(p('tab=unassigned'), 3, available)).toEqual({ kind: 'day', index: 0 })
  })

  it('不認得的 tab 不會蓋掉有效的 day', () => {
    expect(resolveTab(p('day=2&tab=nope'), 3, all)).toEqual({ kind: 'day', index: 1 })
  })

  it('沒有任何一天', () => {
    expect(resolveTab(p(''), 0, all)).toEqual({ kind: 'none' })
    expect(resolveTab(p('day=1'), 0, all)).toEqual({ kind: 'none' })
  })

  it('沒有任何一天，但指定了可用的 tab', () => {
    expect(resolveTab(p('tab=split'), 0, all)).toEqual({ kind: 'split' })
  })
})

describe('withTab', () => {
  it('換頁籤時保留其他參數（例如 view）', () => {
    expect(withTab(p('view=1&day=3'), { kind: 'split' }).toString()).toBe('view=1&tab=split')
  })

  it('第 1 天不寫 day——預設值不佔網址', () => {
    expect(withTab(p('view=1&tab=split'), { kind: 'day', index: 0 }).toString()).toBe('view=1')
  })

  it('第 3 天', () => {
    expect(withTab(p(''), { kind: 'day', index: 2 }).toString()).toBe('day=3')
  })

  it('未指定花費', () => {
    expect(withTab(p('day=2'), { kind: 'unassigned' }).toString()).toBe('tab=unassigned')
  })

  it('none 把 day 與 tab 都清掉', () => {
    expect(withTab(p('view=1&day=2'), { kind: 'none' }).toString()).toBe('view=1')
  })

  it('不修改傳入的參數', () => {
    const original = p('day=2')
    withTab(original, { kind: 'split' })
    expect(original.toString()).toBe('day=2')
  })

  it('解析與產生互為反函式', () => {
    for (const tab of [{ kind: 'day', index: 2 }, { kind: 'unassigned' }, { kind: 'split' }] as const) {
      expect(resolveTab(withTab(p('view=1'), tab), 3, all)).toEqual(tab)
    }
  })
})
