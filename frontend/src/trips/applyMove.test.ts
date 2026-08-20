import { describe, expect, it } from 'vitest'
import { applyMove } from './applyMove'
import type { TripDetail } from './useTrip'

function place(id: number, name: string, position: number) {
  return { id, name, position, gmaps_url: null, note: null }
}

function trip(): TripDetail {
  return {
    id: 1,
    title: '京都四日',
    start_date: '2026-11-03',
    created_at: '2026-08-20T00:00:00Z',
    days: [
      {
        id: 10,
        position: 1,
        note: null,
        places: [place(1, 'A', 1), place(2, 'B', 2), place(3, 'C', 3)],
      },
      { id: 20, position: 2, note: null, places: [] },
    ],
  }
}

const names = (t: TripDetail, dayIndex: number) => t.days[dayIndex].places.map((p) => p.name)
const positions = (t: TripDetail, dayIndex: number) =>
  t.days[dayIndex].places.map((p) => p.position)

describe('applyMove', () => {
  it('同天往後移', () => {
    const next = applyMove(trip(), { placeId: 1, dayId: 10, position: 3 })
    expect(names(next, 0)).toEqual(['B', 'C', 'A'])
    expect(positions(next, 0)).toEqual([1, 2, 3])
  })

  it('同天往前移', () => {
    const next = applyMove(trip(), { placeId: 3, dayId: 10, position: 1 })
    expect(names(next, 0)).toEqual(['C', 'A', 'B'])
    expect(positions(next, 0)).toEqual([1, 2, 3])
  })

  it('搬到空的一天，來源與目標都重新編號', () => {
    const next = applyMove(trip(), { placeId: 2, dayId: 20, position: 1 })
    expect(names(next, 0)).toEqual(['A', 'C'])
    expect(positions(next, 0)).toEqual([1, 2])
    expect(names(next, 1)).toEqual(['B'])
    expect(positions(next, 1)).toEqual([1])
  })

  it('position 超界會被夾住，不會爆掉', () => {
    expect(names(applyMove(trip(), { placeId: 1, dayId: 10, position: 999 }), 0)).toEqual([
      'B',
      'C',
      'A',
    ])
    expect(names(applyMove(trip(), { placeId: 3, dayId: 10, position: 0 }), 0)).toEqual([
      'C',
      'A',
      'B',
    ])
  })

  it('不存在的地點：原樹不變', () => {
    const original = trip()
    expect(applyMove(original, { placeId: 999, dayId: 10, position: 1 })).toBe(original)
  })

  it('不存在的目標天：原樹不變（否則地點會憑空消失）', () => {
    const original = trip()
    expect(applyMove(original, { placeId: 1, dayId: 999, position: 1 })).toBe(original)
  })

  it('不修改傳入的樹（樂觀更新的回滾依賴這點）', () => {
    const original = trip()
    applyMove(original, { placeId: 1, dayId: 20, position: 1 })
    expect(names(original, 0)).toEqual(['A', 'B', 'C'])
    expect(names(original, 1)).toEqual([])
  })
})
