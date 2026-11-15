import { formatCents } from '../../lib/money'
import { isSafeHttpUrl } from '../../lib/url'
import { DayHeader } from '../parts/DayHeader'
import { PlaceBadge, PlaceCard } from '../parts/PlaceCard'
import { dayTotal, groupExpenses, tripTotal } from './grouping'
import type { TripViewData } from './viewModel'

/**
 * 檢視模式。擁有者與分享頁共用同一個元件。
 *
 * **這個檔案裡沒有任何 mutation hook，一個都沒有。** 唯讀不是靠一個 readOnly
 * 旗標擋住的——旗標會漏傳，「程式碼路徑不存在」不會。分享頁能安全重用它，
 * 靠的就是這個性質，改動時請維持。
 *
 * 外觀來自 trips/parts/ 的共用元件（DayHeader、PlaceCard），編輯模式用的是
 * 同一批——兩個模式的長相只有一份，不會各自漂移。那些元件同樣不碰資料。
 *
 * 版面規則：
 * - 每個地點是一張卡片，掛在「地點」的花費在卡片裡
 * - 掛在「整天」的花費排在當天所有地點之後，沒有卡片外框
 *   ——有沒有卡片，本身就是「屬於地點」還是「屬於一整天」的視覺差異
 */
export function TripView({ data, onEdit }: { data: TripViewData; onEdit?: () => void }) {
  const groups = groupExpenses(data.days, data.expenses)
  // 一毛錢都沒有時完全不顯示金額與分帳——顯示一排 0 是雜訊，不是資訊
  const hasMoney = data.expenses.length > 0
  const nameOf = (id: number) => data.members.find((m) => m.id === id)?.name ?? '（已刪除）'

  return (
    <>
      <header className="mb-12 border-b border-rule pb-4">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="font-display text-4xl tracking-tight">{data.title}</h1>
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="shrink-0 text-sm text-accent underline underline-offset-4"
            >
              編輯
            </button>
          )}
        </div>
        <p className="mt-2 text-sm text-ink-soft">
          {data.startDate ? `${data.startDate} 起` : '未定日期'} · 共 {data.days.length} 天
          {hasMoney && ` · 共花 ${formatCents(tripTotal(data.expenses))} 元`}
        </p>
      </header>

      {data.days.length === 0 && <p className="mb-8 text-ink-soft">這個行程還沒有安排任何一天。</p>}

      {data.days.map((day, index) => (
        <section key={day.id} className="mb-12">
          <DayHeader
            dayNumber={index + 1}
            startDate={data.startDate}
            placeCount={day.places.length}
            totalCents={dayTotal(day, groups)}
          >
            {day.note && <p className="mt-3 text-sm wrap-anywhere text-ink-soft">{day.note}</p>}
          </DayHeader>

          <ul>
            {day.places.map((place, placeIndex) => (
              <PlaceCard
                key={place.id}
                badge={<PlaceBadge>{String(placeIndex + 1).padStart(2, '0')}</PlaceBadge>}
                title={
                  <>
                    {/* wrap-anywhere 而不是 break-words：這個 <p> 是 flex 容器，文字是它的
                        flex 子項，最小寬度取決於「最長的不可斷片段」。break-words 製造的
                        斷點不算進那個最小寬度，所以一長串沒有空白的英文或網址照樣會把
                        卡片撐破；anywhere 的斷點才算。中文每個字都能斷，看不出差別 */}
                    <p className="flex min-h-11 items-center font-semibold wrap-anywhere">
                      {place.name}
                    </p>
                    {place.note && (
                      <p className="text-sm wrap-anywhere text-ink-soft">{place.note}</p>
                    )}
                    {isSafeHttpUrl(place.gmapsUrl) && (
                      <a
                        href={place.gmapsUrl ?? undefined}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-sm text-accent underline underline-offset-4"
                      >
                        在 Google Maps 開啟
                      </a>
                    )}
                  </>
                }
              >
                {(groups.byPlace.get(place.id) ?? []).map((expense) => (
                  <p
                    key={expense.id}
                    className="mt-1 flex items-baseline justify-between gap-4 text-sm text-ink-soft"
                  >
                    <span className="min-w-0 break-words">{expense.title}</span>
                    <span className="shrink-0 tabular-nums">{formatCents(expense.amountCents)}</span>
                  </p>
                ))}
              </PlaceCard>
            ))}

            {(groups.byDay.get(day.id) ?? []).map((expense) => (
              <li
                key={expense.id}
                className="flex items-baseline gap-3 border-b border-rule py-2 text-sm text-ink-soft"
              >
                {/* 序號欄留空——這一格的空白就是「這筆花費屬於一整天」的意思 */}
                <span className="w-6 shrink-0" />
                <span className="min-w-0 flex-1 break-words">{expense.title}</span>
                <span className="shrink-0 tabular-nums">{formatCents(expense.amountCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {groups.unassigned.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
            未指定
          </h2>
          <ul>
            {groups.unassigned.map((expense) => (
              <li
                key={expense.id}
                className="flex items-baseline gap-3 border-b border-rule py-2 text-sm text-ink-soft"
              >
                <span className="w-6 shrink-0" />
                <span className="min-w-0 flex-1 break-words">{expense.title}</span>
                <span className="shrink-0 tabular-nums">{formatCents(expense.amountCents)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.expenses.length > 0 && (
        <section className="mb-12">
          <h2 className="mb-3 border-b border-rule pb-2 text-xs tracking-[0.18em] text-accent uppercase">
            分帳
          </h2>

          {/* 三欄而不是只給淨額：看的人要能自己驗算「這個數字怎麼來的」。
              付 0 顯示「—」而不是「0」——沒付過錢跟付了零元不是同一件事 */}
          <p className="mb-1 flex items-baseline gap-3 text-xs tracking-widest text-ink-faint uppercase">
            <span className="flex-1" />
            <span className="w-20 shrink-0 text-right">付</span>
            <span className="w-20 shrink-0 text-right">分攤</span>
            <span className="w-24 shrink-0 text-right">淨額</span>
          </p>
          <ul className="mb-6">
            {data.balances.map((balance) => (
              <li
                key={balance.memberId}
                className="flex items-baseline gap-3 border-b border-rule py-2 text-sm"
              >
                <span className="min-w-0 flex-1 break-words">{balance.name}</span>
                <span className="w-20 shrink-0 text-right tabular-nums text-ink-soft">
                  {balance.paidCents === 0 ? '—' : formatCents(balance.paidCents)}
                </span>
                <span className="w-20 shrink-0 text-right tabular-nums text-ink-soft">
                  {formatCents(balance.owedCents)}
                </span>
                <span
                  className={`w-24 shrink-0 text-right tabular-nums ${
                    balance.netCents < 0 ? 'text-accent' : 'text-ink-soft'
                  }`}
                >
                  {balance.netCents === 0
                    ? '已結清'
                    : balance.netCents > 0
                      ? `應收 ${formatCents(balance.netCents)}`
                      : `應付 ${formatCents(-balance.netCents)}`}
                </span>
              </li>
            ))}
          </ul>

          {data.transfers.length > 0 && (
            <>
              <p className="mb-2 text-xs tracking-[0.18em] text-ink-faint uppercase">建議轉帳</p>
              <ul className="mb-3">
                {data.transfers.map((transfer, index) => (
                  <li
                    key={index}
                    className="flex items-baseline justify-between gap-4 py-1 text-sm"
                  >
                    <span className="min-w-0 break-words">
                      {nameOf(transfer.fromMemberId)} → {nameOf(transfer.toMemberId)}
                    </span>
                    <span className="shrink-0 tabular-nums text-ink-soft">
                      {formatCents(transfer.amountCents)}
                    </span>
                  </li>
                ))}
              </ul>
              {/* 誠實命名：貪婪法不保證最少轉帳（M9 spec §2）。
                  宣稱最少卻不是，比演算法不夠好更嚴重。 */}
              <p className="text-xs text-ink-soft">
                這是一組可行的結算方式，不保證是轉帳次數最少的組合。
              </p>
            </>
          )}
        </section>
      )}

    </>
  )
}
