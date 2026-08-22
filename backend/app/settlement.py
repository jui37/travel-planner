"""結算演算法。

全部是純函式：不碰資料庫、不碰 HTTP，**沒有任何浮點數**。
錢一律是整數最小幣值單位（分），所以不會有 0.1 + 0.2 != 0.3，
也不會有分不掉的一分錢憑空消失。

這是專案第一個真正的單元測試對象——前面的後端測試全部是整合測試
（走 TestClient + 真 Postgres）。
"""

from dataclasses import dataclass


def split_evenly(amount_cents: int, member_ids: list[int]) -> dict[int, int]:
    """把金額均分給參與者，餘數由 member_id 升冪逐一 +1 吸收。

    規則固定（而非隨機或輪流）的價值：同樣的支出永遠算出同樣結果，
    可重現、可測試、可向使用者解釋「為什麼他多付一分錢」。

    分出去的總和永遠等於 amount_cents。
    """
    base, remainder = divmod(amount_cents, len(member_ids))
    ordered = sorted(member_ids)
    return {mid: base + (1 if i < remainder else 0) for i, mid in enumerate(ordered)}


@dataclass(frozen=True)
class Transfer:
    """一筆建議轉帳：from 付給 to。"""

    from_member_id: int
    to_member_id: int
    amount_cents: int


def net_balances(paid: dict[int, int], owed: dict[int, int]) -> dict[int, int]:
    """每人淨額 ＝ 付出的 − 該分攤的。

    正數表示別人欠他，負數表示他欠別人。
    所有成員的淨額總和必定為 0——這既是不變條件，也是很好的 bug 偵測器。
    """
    members = set(paid) | set(owed)
    return {m: paid.get(m, 0) - owed.get(m, 0) for m in members}


def settle(balances: dict[int, int]) -> list[Transfer]:
    """產生一組讓所有人歸零的轉帳。

    做法：把債權人與債務人各自依金額由大到小排序，然後依序配對抵銷。
    每一步至少讓一方歸零，所以最多產生 n-1 筆轉帳。

    ⚠️ **這不是「最少轉帳次數」。** 最少轉帳是 NP-hard（等價於集合分割）。
    這是「一組可行的結算方式」，在 6 人以下的實際情境通常剛好也是最佳解。
    文件、UI 文案都不可以宣稱它最少——演算法的正確性宣稱，跟演算法本身一樣重要。

    平手時以 member_id 決定順序，確保同樣輸入永遠產生同樣輸出。
    少了這條，測試會變成間歇性失敗。
    """
    creditors = sorted(
        ((m, b) for m, b in balances.items() if b > 0), key=lambda x: (-x[1], x[0])
    )
    debtors = sorted(
        ((m, -b) for m, b in balances.items() if b < 0), key=lambda x: (-x[1], x[0])
    )

    transfers: list[Transfer] = []
    i = j = 0
    while i < len(creditors) and j < len(debtors):
        creditor_id, credit = creditors[i]
        debtor_id, debt = debtors[j]
        amount = min(credit, debt)
        transfers.append(
            Transfer(from_member_id=debtor_id, to_member_id=creditor_id, amount_cents=amount)
        )
        creditors[i] = (creditor_id, credit - amount)
        debtors[j] = (debtor_id, debt - amount)
        if creditors[i][1] == 0:
            i += 1
        if debtors[j][1] == 0:
            j += 1
    return transfers
