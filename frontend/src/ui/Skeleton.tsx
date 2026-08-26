function Line({ className }: { className: string }) {
  return <span className={`block animate-pulse rounded-xs bg-rule ${className}`} />
}

/**
 * 骨架的形狀必須跟真實內容一致——不然載入完成的瞬間版面會跳，
 * 那比一個轉圈圈更糟：轉圈圈至少沒有騙人說「內容長這樣」。
 */
export function TripListSkeleton() {
  return (
    <>
      <span className="sr-only" aria-live="polite">
        載入中
      </span>
      <div aria-hidden="true">
        {[0, 1, 2].map((row) => (
          <div key={row} className="border-b border-rule py-5">
            <Line className="h-7 w-2/3" />
            <Line className="mt-2 h-4 w-1/3" />
          </div>
        ))}
      </div>
    </>
  )
}

export function TripDetailSkeleton() {
  return (
    <>
      <span className="sr-only" aria-live="polite">
        載入中
      </span>
      <div aria-hidden="true">
        <Line className="mb-3 h-10 w-1/2" />
        <Line className="mb-12 h-4 w-1/3" />
        {[0, 1].map((day) => (
          <div key={day} className="mb-12">
            <Line className="mb-3 h-3 w-24" />
            {[0, 1].map((place) => (
              <div key={place} className="flex gap-3 border-b border-rule py-3">
                <Line className="h-4 w-6 shrink-0" />
                <Line className="h-4 flex-1" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
